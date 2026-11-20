// Production-grade Access JWT + Server Session + CSRF/Origin HTTP composition,
// Estimator fail-closed registry, and Private Media Variant Gateway (INT-AU3 / KGX-UT02..04 / AU01..05 / BL01).
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';
import { validUUID, boundedText } from '../transport.mjs';
import { ingestMultipartMedia } from './media-pipeline.mjs';
import { uploadAndValidateCsvImport, confirmCsvImportBatch } from './csv-import.mjs';
import { assertRestoreClear } from './ledger-recovery.mjs';
import { assertHandlerCompatible } from './backfill.mjs';

const L = readinessProfile.limits;
const ENCODER = new TextEncoder();
const PUBLIC_PROFILES = new Set(['w480', 'w960', 'w1600', 'w2400']);

async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', ENCODER.encode(text)));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

function randomHexToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
}

function parseCookies(headerValue) {
  const out = {};
  if (typeof headerValue !== 'string' || !headerValue) return out;
  for (const part of headerValue.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function cookieHeader(name, value, { maxAgeSeconds = null, isHttps = false } = {}) {
  const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (isHttps) attrs.push('Secure');
  if (maxAgeSeconds !== null) attrs.push(`Max-Age=${maxAgeSeconds}`);
  return attrs.join('; ');
}

function appendSetCookie(c, headerStr) {
  c.header('Set-Cookie', headerStr, { append: true });
}

export function assertSafeProductionAuthConfig(config = {}) {
  if (config.productionMode) {
    if (config.allowTestBypass || config.injectFakeIdentity) {
      throw new DomainError(503, 'UNSAFE_AUTH_COMPOSITION');
    }
    if (!config.accessVerifier || typeof config.issuer !== 'string' || !config.issuer.startsWith('https://')) {
      throw new DomainError(503, 'UNSAFE_AUTH_COMPOSITION');
    }
    if (!Array.isArray(config.allowedHosts) || config.allowedHosts.length === 0) {
      throw new DomainError(503, 'UNSAFE_AUTH_COMPOSITION');
    }
  }
}

export function mountProductionComposition(app, runtime, config = {}) {
  assertSafeProductionAuthConfig(config);
  const {
    accessVerifier = null,
    mediaStore = null,
    allowedHosts = [],
    allowedUrlImportHosts = [],
    approvedEstimatorRegistry = {},
    clock = { now: () => Date.now() },
    handlerVersion = 2,
    remoteStageFn = null
  } = config;
  const db = runtime.service.db;

  const allowedHostSet = new Set(allowedHosts.map(h => h.toLowerCase()));

  const checkAllowedHostAndOrigin = (c, { requireSameOrigin = false } = {}) => {
    const url = new URL(c.req.url);
    const reqHostHeader = (c.req.header('host') || url.host).toLowerCase();
    const hostOnly = reqHostHeader.split(':')[0];
    if (allowedHostSet.size > 0 && !allowedHostSet.has(reqHostHeader) && !allowedHostSet.has(hostOnly)) {
      throw new DomainError(403, 'ORIGIN_FORBIDDEN');
    }
    if (requireSameOrigin) {
      const origin = c.req.header('origin');
      if (!origin || origin !== url.origin) {
        throw new DomainError(403, 'ORIGIN_FORBIDDEN');
      }
    }
    return url;
  };

  const authenticateAccessAdmin = async c => {
    await runtime.assertReady();
    if (!accessVerifier) throw new DomainError(503, 'AUTH_VERIFIER_UNCONFIGURED');
    const token = c.req.header('cf-access-jwt-assertion');
    if (typeof token !== 'string' || !token.trim()) {
      throw new DomainError(401, 'AUTH_REQUIRED');
    }
    const verified = await accessVerifier.verifyDetailed(token.trim());
    // Must map to pre-provisioned active admin user; never auto-provision on login!
    const admin = await db.get(
      'SELECT * FROM admin_users WHERE identity_issuer=? AND identity_subject=? AND active=1',
      [verified.issuer, verified.subject]
    );
    if (!admin) {
      throw new DomainError(403, 'ACCESS_FORBIDDEN');
    }
    return { verified, admin };
  };

  const authenticateAdminSession = async (c, { mutation = false } = {}) => {
    const url = checkAllowedHostAndOrigin(c, { requireSameOrigin: mutation });
    const { verified, admin } = await authenticateAccessAdmin(c);
    const cookies = parseCookies(c.req.header('cookie'));
    const rawSession = cookies.kgx_session;
    if (!rawSession || rawSession.length < 16) {
      throw new DomainError(401, 'AUTH_REQUIRED');
    }
    const tokenHash = await sha256Hex(rawSession);
    const now = clock.now();
    const session = await db.get(
      'SELECT * FROM sessions WHERE token_hash=? AND admin_id=? AND revoked_at IS NULL AND idle_expires_at>? AND absolute_expires_at>?',
      [tokenHash, admin.id, now, now]
    );
    if (!session) {
      throw new DomainError(401, 'AUTH_REQUIRED');
    }
    if (mutation) {
      const csrfHeader = c.req.header('x-csrf-token');
      if (typeof csrfHeader !== 'string' || !csrfHeader || (await sha256Hex(csrfHeader)) !== session.csrf_hash) {
        throw new DomainError(403, 'CSRF_INVALID');
      }
    }
    const nextIdle = Math.min(session.absolute_expires_at, now + 30 * 60 * 1000);
    await db.batch([[
      'UPDATE sessions SET idle_expires_at=? WHERE id=? AND revoked_at IS NULL',
      [nextIdle, session.id]
    ]]);
    return { url, verified, admin, session };
  };

  const ensureOperationalClear = async () => {
    await runtime.assertFullReady();
    await assertRestoreClear(db);
  };

  // --- Rate-limiter & restore barrier middleware on public endpoints when configured ---
  if (runtime.rateLimiter) {
    app.use('/api/v1/public/*', async (c, next) => {
      if (c.req.method === 'POST' && new URL(c.req.url).pathname === '/api/v1/public/leads') {
        await runtime.rateLimiter.checkPublicLead(c.req.raw, { idempotencyKey: c.req.header('idempotency-key') ?? null });
      } else {
        await runtime.rateLimiter.checkPublicRead(c.req.raw);
      }
      await next();
    });
    app.use('/media/*', async (c, next) => {
      await runtime.rateLimiter.checkPublicRead(c.req.raw);
      await next();
    });
  }

  // Block public lead POST & estimator writes while restore barrier is active.
  app.use('/api/v1/public/leads', async (c, next) => {
    try {
      await assertRestoreClear(db);
    } catch (e) {
      if (e instanceof DomainError) throw e;
      if (!/no such table/i.test(String(e))) throw e;
    }
    await next();
  });

  // --- Auth endpoints (Access JWT + explicit CSRF bootstrap + Session rotation + Logout) ---
  app.get('/api/v1/auth/csrf', async c => {
    const url = checkAllowedHostAndOrigin(c, { requireSameOrigin: false });
    await ensureOperationalClear();
    await authenticateAccessAdmin(c);
    const csrfToken = randomHexToken(32);
    const csrfDigest = await sha256Hex(csrfToken);
    appendSetCookie(c, cookieHeader('kgx_pre_csrf', csrfDigest, { maxAgeSeconds: 600, isHttps: url.protocol === 'https:' }));
    return c.json({ csrfToken });
  });

  app.post('/api/v1/auth/login', async c => {
    const url = checkAllowedHostAndOrigin(c, { requireSameOrigin: true });
    await ensureOperationalClear();
    const { admin } = await authenticateAccessAdmin(c);

    const cookies = parseCookies(c.req.header('cookie'));
    const csrfHeader = c.req.header('x-csrf-token');
    if (
      !cookies.kgx_pre_csrf ||
      typeof csrfHeader !== 'string' ||
      !csrfHeader ||
      (await sha256Hex(csrfHeader)) !== cookies.kgx_pre_csrf
    ) {
      throw new DomainError(403, 'CSRF_INVALID');
    }

    // Strict empty JSON object check (Login schema: additionalProperties=false, no credentials accepted).
    const bodyText = await boundedText(c.req.raw, 256);
    let parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      throw new DomainError(400, 'MALFORMED_JSON');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length > 0) {
      throw new DomainError(422, 'VALIDATION_FAILED');
    }

    const now = clock.now();
    // Revoke any existing session cookie cleanly on login rotation.
    if (cookies.kgx_session) {
      await db.batch([['UPDATE sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL', [now, await sha256Hex(cookies.kgx_session)]]]);
    }

    const rawSessionToken = randomHexToken(32);
    const sessionCsrfToken = randomHexToken(32);
    const sessionId = crypto.randomUUID();
    const tokenHash = await sha256Hex(rawSessionToken);
    const csrfHash = await sha256Hex(sessionCsrfToken);
    const idleExpiresAt = now + 30 * 60 * 1000;
    const absExpiresAt = now + 12 * 60 * 60 * 1000;

    await db.batch([[
      'INSERT INTO sessions(id,admin_id,token_hash,csrf_hash,idle_expires_at,absolute_expires_at,revoked_at,created_at) VALUES (?,?,?,?,?,?,NULL,?)',
      [sessionId, admin.id, tokenHash, csrfHash, idleExpiresAt, absExpiresAt, now]
    ]]);

    appendSetCookie(c, cookieHeader('kgx_session', rawSessionToken, { maxAgeSeconds: 12 * 3600, isHttps: url.protocol === 'https:' }));
    appendSetCookie(c, cookieHeader('kgx_pre_csrf', '', { maxAgeSeconds: 0, isHttps: url.protocol === 'https:' }));
    return c.json({ id: admin.id, email: admin.normalized_email, csrfToken: sessionCsrfToken });
  });

  app.get('/api/v1/auth/me', async c => {
    await ensureOperationalClear();
    const { admin } = await authenticateAdminSession(c, { mutation: false });
    return c.json({ id: admin.id, email: admin.normalized_email, csrfToken: 'BOUND_TO_SESSION' });
  });

  app.post('/api/v1/auth/logout', async c => {
    await ensureOperationalClear();
    const { url, session } = await authenticateAdminSession(c, { mutation: true });
    await db.batch([[
      'UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL',
      [clock.now(), session.id]
    ]]);
    appendSetCookie(c, cookieHeader('kgx_session', '', { maxAgeSeconds: 0, isHttps: url.protocol === 'https:' }));
    appendSetCookie(c, cookieHeader('kgx_pre_csrf', '', { maxAgeSeconds: 0, isHttps: url.protocol === 'https:' }));
    c.header('X-Access-Logout-URL', '/cdn-cgi/access/logout');
    return c.json({ accepted: true, id: session.id });
  });

  // --- Public Estimator & Catalogue (KGX-BL01 fail-closed when registry empty) ---
  app.get('/api/v1/public/estimator', async c => {
    const settings = await db.get('SELECT * FROM estimator_settings WHERE id=1', []);
    const formula = settings?.formula_key ? approvedEstimatorRegistry[settings.formula_key] : null;
    if (
      !settings ||
      settings.enabled !== 1 ||
      !formula ||
      settings.approved_revision !== settings.revision ||
      settings.approved_at == null
    ) {
      return c.json({
        enabled: false,
        revision: null,
        formulaKey: null,
        inputSchema: null,
        disclaimer: 'Báo giá tự động hiện đang tắt; vui lòng liên hệ trực tiếp để được tư vấn.'
      });
    }
    return c.json({
      enabled: true,
      revision: settings.revision,
      formulaKey: settings.formula_key,
      inputSchema: formula.inputSchema,
      disclaimer: formula.disclaimer || 'Ước tính mang tính chất tham khảo.'
    });
  });

  app.post('/api/v1/public/estimates', async c => {
    const text = await boundedText(c.req.raw, 8192);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new DomainError(400, 'MALFORMED_JSON');
    }
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      !Number.isSafeInteger(body.revision) ||
      body.revision < 0 ||
      !body.inputs ||
      typeof body.inputs !== 'object' ||
      Array.isArray(body.inputs) ||
      Object.keys(body).some(k => !['revision', 'inputs'].includes(k))
    ) {
      throw new DomainError(422, 'VALIDATION_FAILED');
    }
    const settings = await db.get('SELECT * FROM estimator_settings WHERE id=1', []);
    const formula = settings?.formula_key ? approvedEstimatorRegistry[settings.formula_key] : null;
    if (
      !settings ||
      settings.enabled !== 1 ||
      !formula ||
      settings.approved_revision !== settings.revision ||
      body.revision !== settings.revision
    ) {
      throw new DomainError(409, 'ESTIMATOR_DISABLED');
    }
    return c.json(formula.calculate(body.inputs, JSON.parse(settings.config_document)));
  });

  // --- Admin Endpoints (all require JWT + active DB Session + Origin + CSRF on mutation) ---
  app.post('/api/v1/admin/media', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const ingested = await ingestMultipartMedia(db, c.req.raw, {
      mediaStore,
      clock
    });
    const row = await db.get('SELECT * FROM media_assets WHERE id=?', [ingested.mediaId]);
    return c.json({
      id: row.id,
      status: row.status,
      revision: row.revision,
      defaultAlt: row.default_alt,
      originalFilename: row.original_filename,
      detectedType: row.detected_type,
      width: row.width,
      height: row.height,
      errorCode: row.safe_error,
      previewUrl: null,
      createdAt: new Date(row.created_at).toISOString()
    }, 201);
  });

  app.get('/api/v1/admin/media/:id', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: false });
    const id = c.req.param('id');
    if (!validUUID(id)) throw new DomainError(404, 'NOT_FOUND');
    const row = await db.get('SELECT * FROM media_assets WHERE id=?', [id]);
    if (!row) throw new DomainError(404, 'NOT_FOUND');
    return c.json({
      id: row.id,
      status: row.status,
      revision: row.revision,
      defaultAlt: row.default_alt,
      originalFilename: row.original_filename,
      detectedType: row.detected_type,
      width: row.width,
      height: row.height,
      errorCode: row.safe_error,
      previewUrl: row.status === 'READY' ? `/media/${row.id}/w960` : null,
      createdAt: new Date(row.created_at).toISOString()
    });
  });

  app.put('/api/v1/admin/projects/:id', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    await assertHandlerCompatible(db, { handlerVersion, gcEnabled: false });
    const projectId = c.req.param('id');
    if (!validUUID(projectId)) throw new DomainError(422, 'VALIDATION_FAILED');
    const text = await boundedText(c.req.raw, 65536);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new DomainError(400, 'MALFORMED_JSON');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) {
      throw new DomainError(422, 'VALIDATION_FAILED');
    }
    const placements = Array.isArray(body.placements) ? body.placements : [];
    if (placements.length > L.placements) {
      throw new DomainError(422, 'VALIDATION_FAILED');
    }
    const uniqueMediaIds = [...new Set(placements.map(p => p.mediaId))];
    for (const mid of uniqueMediaIds) {
      if (!validUUID(mid)) throw new DomainError(422, 'MEDIA_REFERENCE_INVALID');
    }
    const op = crypto.randomUUID();
    const now = clock.now();
    try {
      await db.batch([
        [
          "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'PROJECT_PUT_REV',CASE WHEN EXISTS(SELECT 1 FROM projects WHERE id=? AND revision=?) " +
            (uniqueMediaIds.length > 0
              ? `AND (SELECT COUNT(DISTINCT m.id) FROM media_assets m JOIN asset_generations g ON g.asset_id=m.id WHERE m.status='READY' AND g.lifecycle='ACTIVE' AND m.id IN (${uniqueMediaIds.map(() => '?').join(',')}))=${uniqueMediaIds.length}`
              : '') +
            ' THEN 1 ELSE 0 END',
          [op, projectId, body.expectedRevision, ...uniqueMediaIds]
        ],
        ['DELETE FROM project_media WHERE project_id=?', [projectId]],
        ...placements.map(p => [
          'INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt) VALUES (?,?,?,?,?,?)',
          [crypto.randomUUID(), projectId, p.mediaId, p.usage || 'GALLERY', p.sortOrder ?? 0, p.alt || '']
        ]),
        [
          'UPDATE projects SET title=coalesce(?,title),summary=coalesce(?,summary),revision=revision+1,updated_at=? WHERE id=?',
          [body.title ?? null, body.summary ?? null, now, projectId]
        ],
        ['DELETE FROM transaction_assertions WHERE operation_id=?', [op]]
      ]);
    } catch (e) {
      const proj = await db.get('SELECT revision FROM projects WHERE id=?', [projectId]);
      if (!proj) throw new DomainError(404, 'NOT_FOUND');
      if (proj.revision !== body.expectedRevision) throw new DomainError(409, 'REVISION_CONFLICT');
      if (/MEDIA_REFERENCE_INVALID|CHECK constraint/i.test(String(e))) throw new DomainError(422, 'MEDIA_REFERENCE_INVALID');
      throw e;
    }
    return c.json({ id: projectId, revision: body.expectedRevision + 1 });
  });

  app.post('/api/v1/admin/projects/:id/publish', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const projectId = c.req.param('id');
    const text = await boundedText(c.req.raw, 4096);
    let body;
    try { body = JSON.parse(text); } catch { throw new DomainError(400, 'MALFORMED_JSON'); }
    if (!Number.isSafeInteger(body?.expectedRevision)) throw new DomainError(422, 'VALIDATION_FAILED');
    await runtime.service.plan('REVISION_CONFLICT', 'EXISTS(SELECT 1 FROM projects WHERE id=? AND revision=?)', [projectId, body.expectedRevision], [
      ["UPDATE projects SET status='PUBLISHED',published_at=coalesce(published_at,?),revision=revision+1,updated_at=? WHERE id=?", [clock.now(), clock.now(), projectId]]
    ]);
    return c.json({ id: projectId, status: 'PUBLISHED', revision: body.expectedRevision + 1 });
  });

  app.post('/api/v1/admin/projects/:id/unpublish', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const projectId = c.req.param('id');
    const text = await boundedText(c.req.raw, 4096);
    let body;
    try { body = JSON.parse(text); } catch { throw new DomainError(400, 'MALFORMED_JSON'); }
    if (!Number.isSafeInteger(body?.expectedRevision)) throw new DomainError(422, 'VALIDATION_FAILED');
    await runtime.service.unpublish(projectId, body.expectedRevision);
    return c.json({ id: projectId, status: 'DRAFT', revision: body.expectedRevision + 1 });
  });

  app.put('/api/v1/admin/homepage/:sectionKey', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const sectionKey = c.req.param('sectionKey');
    const text = await boundedText(c.req.raw, 32768);
    let body;
    try { body = JSON.parse(text); } catch { throw new DomainError(400, 'MALFORMED_JSON'); }
    if (!Number.isSafeInteger(body?.expectedRevision) || !body?.contentDocument) throw new DomainError(422, 'VALIDATION_FAILED');
    const mediaRefs = Array.isArray(body.mediaRefs) ? body.mediaRefs : [];
    const seenSlots = new Set();
    for (const r of mediaRefs) {
      if (!r || !validUUID(r.mediaId) || typeof r.slotPath !== 'string' || !r.slotPath.trim() || r.slotPath.length > 120 || seenSlots.has(r.slotPath)) {
        throw new DomainError(422, 'MEDIA_REFERENCE_INVALID');
      }
      seenSlots.add(r.slotPath);
    }
    const uniqueMediaIds = [...new Set(mediaRefs.map(r => r.mediaId))];
    const op = crypto.randomUUID();
    await db.batch([
      [
        "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'HOMEPAGE_REV',CASE WHEN EXISTS(SELECT 1 FROM homepage_sections WHERE section_key=? AND revision=?) " +
          (uniqueMediaIds.length > 0
            ? `AND (SELECT COUNT(DISTINCT m.id) FROM media_assets m JOIN asset_generations g ON g.asset_id=m.id WHERE m.status='READY' AND g.lifecycle='ACTIVE' AND m.id IN (${uniqueMediaIds.map(() => '?').join(',')}))=${uniqueMediaIds.length}`
            : '') +
          ' THEN 1 ELSE 0 END',
        [op, sectionKey, body.expectedRevision, ...uniqueMediaIds]
      ],
      ['DELETE FROM homepage_media_refs WHERE section_key=?', [sectionKey]],
      ...mediaRefs.map(r => ['INSERT INTO homepage_media_refs(section_key,media_id,slot_path) VALUES (?,?,?)', [sectionKey, r.mediaId, r.slotPath]]),
      ...uniqueMediaIds.flatMap(mid => [
        ["DELETE FROM gc_candidates WHERE asset_id=? AND phase='MARKED'", [mid]],
        ["UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=? AND lifecycle='ACTIVE'", [mid]]
      ]),
      ['UPDATE homepage_sections SET content_document=?,revision=revision+1,updated_at=? WHERE section_key=?', [JSON.stringify(body.contentDocument), clock.now(), sectionKey]],
      ['DELETE FROM transaction_assertions WHERE operation_id=?', [op]]
    ]).catch(async e => {
      const sec = await db.get('SELECT revision FROM homepage_sections WHERE section_key=?', [sectionKey]);
      if (!sec) throw new DomainError(404, 'NOT_FOUND');
      if (sec.revision !== body.expectedRevision) throw new DomainError(409, 'REVISION_CONFLICT');
      if (/MEDIA_REFERENCE_INVALID|CHECK constraint/i.test(String(e))) throw new DomainError(422, 'MEDIA_REFERENCE_INVALID');
      throw e;
    });
    return c.json({ sectionKey, revision: body.expectedRevision + 1 });
  });

  app.post('/api/v1/admin/imports', async c => {
    await ensureOperationalClear();
    const { admin } = await authenticateAdminSession(c, { mutation: true });
    const csvText = await boundedText(c.req.raw, 5 * 1024 * 1024);
    const batch = await uploadAndValidateCsvImport(db, csvText, {
      adminId: admin.id,
      allowedHosts: allowedUrlImportHosts,
      clock
    });
    return c.json(batch, 202);
  });

  app.post('/api/v1/admin/imports/:id/confirm', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const text = await boundedText(c.req.raw, 4096);
    let body;
    try { body = JSON.parse(text); } catch { throw new DomainError(400, 'MALFORMED_JSON'); }
    if (!Number.isSafeInteger(body?.expectedRevision)) throw new DomainError(422, 'VALIDATION_FAILED');
    const result = await confirmCsvImportBatch(db, {
      batchId: c.req.param('id'),
      expectedRevision: body.expectedRevision,
      remoteStageFn,
      clock
    });
    return c.json(result);
  });

  app.patch('/api/v1/admin/leads/:id/status', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const id = c.req.param('id');
    if (!validUUID(id)) throw new DomainError(422, 'VALIDATION_FAILED');
    const text = await boundedText(c.req.raw, 1024);
    let body;
    try { body = JSON.parse(text); } catch { throw new DomainError(400, 'MALFORMED_JSON'); }
    if (!Number.isSafeInteger(body?.expectedRevision) || !['NEW', 'PROCESSED'].includes(body?.status)) {
      throw new DomainError(422, 'VALIDATION_FAILED');
    }
    const visible = await db.get('SELECT id FROM leads WHERE id=? AND NOT EXISTS(SELECT 1 FROM lead_suppressions WHERE lead_id=leads.id)', [id]);
    if (!visible) throw new DomainError(404, 'NOT_FOUND');
    const now = clock.now();
    await runtime.service.plan('REVISION_CONFLICT', 'EXISTS(SELECT 1 FROM leads WHERE id=? AND revision=?) AND NOT EXISTS(SELECT 1 FROM lead_suppressions WHERE lead_id=?)', [id, body.expectedRevision, id], [[
      "UPDATE leads SET status=?,processed_at=CASE WHEN ?='PROCESSED' THEN coalesce(processed_at,?) ELSE NULL END,revision=revision+1 WHERE id=?",
      [body.status, body.status, now, id]
    ]]);
    return c.json({ id, status: body.status, revision: body.expectedRevision + 1 });
  });

  app.delete('/api/v1/admin/leads/:id', async c => {
    await ensureOperationalClear();
    await authenticateAdminSession(c, { mutation: true });
    const id = c.req.param('id');
    if (!validUUID(id)) throw new DomainError(422, 'VALIDATION_FAILED');
    const target = await db.get(
      'SELECT 1 AS ok FROM leads WHERE id=? UNION ALL SELECT 1 AS ok FROM lead_deletion_requests WHERE lead_id=? LIMIT 1',
      [id, id]
    );
    if (!target) throw new DomainError(404, 'NOT_FOUND');
    await runtime.service.tombstone(id);
    return c.json({ id, status: 'TOMBSTONED', ledger: 'PENDING' }, 202);
  });

  app.get('/api/v1/public/categories', async c => {
    const items = await db.all('SELECT id,code,label,sort_order FROM project_categories ORDER BY sort_order ASC', []);
    return c.json({ items });
  });

  // --- Public & Private Media Variant Gateway (/media/:id and /media/:id/:profile) ---
  async function findPublicMediaOrThrow(id) {
    if (!validUUID(id)) throw new DomainError(404, 'NOT_FOUND');
    const media = await db.get(
      `SELECT m.id, m.default_alt, m.width, m.height
       FROM media_assets m
       JOIN asset_generations g ON g.asset_id = m.id
       WHERE m.id = ?
         AND m.status = 'READY'
         AND g.lifecycle = 'ACTIVE'
         AND (
           EXISTS(SELECT 1 FROM project_media pm JOIN projects p ON p.id=pm.project_id WHERE pm.media_id=m.id AND p.status='PUBLISHED')
           OR EXISTS(SELECT 1 FROM homepage_media_refs hm WHERE hm.media_id=m.id)
         )
       LIMIT 1`,
      [id]
    );
    if (!media) throw new DomainError(404, 'NOT_FOUND');
    return media;
  }

  app.get('/media/:id', async c => {
    const id = c.req.param('id');
    const media = await findPublicMediaOrThrow(id);
    const variants = await db.all(
      'SELECT profile, width, height FROM media_variants WHERE media_id=? ORDER BY width ASC',
      [media.id]
    );
    return c.json({
      id: media.id,
      alt: media.default_alt,
      width: media.width,
      height: media.height,
      variants: variants.map(v => ({
        profile: v.profile,
        url: `/media/${media.id}/${v.profile}`,
        width: v.width,
        height: v.height
      }))
    });
  });

  app.get('/media/:id/:profile', async c => {
    const id = c.req.param('id');
    const profile = c.req.param('profile');
    if (!validUUID(id) || !PUBLIC_PROFILES.has(profile) || !mediaStore) {
      throw new DomainError(404, 'NOT_FOUND');
    }
    await findPublicMediaOrThrow(id);
    const variant = await db.get(
      'SELECT storage_key FROM media_variants WHERE media_id=? AND profile=?',
      [id, profile]
    );
    if (!variant) throw new DomainError(404, 'NOT_FOUND');
    const bytes = await mediaStore.get(variant.storage_key);
    if (!(bytes instanceof Uint8Array)) throw new DomainError(404, 'NOT_FOUND');
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  });
}
