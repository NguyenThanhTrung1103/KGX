// Targeted Security Remediation Regression Suite: BS-01 to BS-07.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import workerDefault from '../src/worker.ts';
import { createApp } from '../src/app.ts';
import { createPublicHandlers } from '../src/handlers/public.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';
import { createSeoHandlers, createSsrHandlers } from '../src/ssr/public-pages.ts';
import {
  assertSafeRemoteUrl,
  createAccessJwksVerifier,
  createD1RateLimiter,
  createImportService,
  createLeadService,
  createPublicReadService,
  runT3RetentionGc,
  type JwkSet,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const WRANGLER_STAGING_TOML = fs.readFileSync(new URL('../../../wrangler.staging.example.toml', import.meta.url), 'utf8');

const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: ['BSDB1', 'BSDB2', 'BSDB3'] });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const line of sql.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('--')) continue;
    cur += (cur ? '\n' : '') + line;
    if (t.endsWith(';')) { out.push(cur.replace(/;\s*$/, '')); cur = ''; }
  }
  return out;
}

function b64u(bytes: Uint8Array | string): string {
  const buf = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return Buffer.from(buf).toString('base64url');
}

async function genRsa(kid: string) {
  const kp = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  return { kp, jwk: { ...jwk, kid, alg: 'RS256', use: 'sig' } };
}

async function signJwt(kp: CryptoKeyPair, kid: string, payload: Record<string, unknown>) {
  const h = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const p = b64u(JSON.stringify(payload));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  return `${h}.${p}.${b64u(sig)}`;
}

function memoryR2(): R2BucketPort & { store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  return {
    store,
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      return b ? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } : null;
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); },
    async list() { return { objects: [...store.keys()].map(key => ({ key })), truncated: false }; }
  };
}

test('TASK 1 (BS-01): JWKS negative kid cache, single-flight concurrency, rotation, exhaustion, timeout/stale, multi-isolate', async () => {
  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const issuer = 'https://team.cloudflareaccess.com';
  const audience = 'aud-bs01';
  const sub = 'owner@kgx.vn';

  const k1 = await genRsa('k1');
  const k2 = await genRsa('k2');
  let activeKeys: JwkSet = { keys: [k1.jwk] };
  let fetchCount = 0;
  let failNext = false;

  const verifier = createAccessJwksVerifier({
    issuer,
    audience,
    jwksUrl: 'https://team.cloudflareaccess.com/cdn-cgi/access/certs',
    subjectAllowlist: [sub],
    clock,
    fetchJwks: async () => {
      fetchCount++;
      if (failNext) return new Response('err', { status: 500 });
      return new Response(JSON.stringify(activeKeys), { status: 200 });
    }
  });

  const baseClaims = { iss: issuer, aud: audience, sub, exp: Math.floor(now / 1000) + 300 };

  // 1. Known valid kid
  const jwt1 = await signJwt(k1.kp, 'k1', baseClaims);
  assert.equal((await verifier.verify(jwt1))?.subject, sub);
  assert.equal(fetchCount, 1);

  // 2. Concurrent requests with same unknown kid coalesce into 1 fetch & negative cache blocks replay
  const forgedJwt = await signJwt(k1.kp, 'evil-unknown-1', baseClaims);
  const conc = await Promise.all(Array.from({ length: 5 }, () => verifier.verify(forgedJwt)));
  assert.ok(conc.every(r => r === null));
  assert.equal(fetchCount, 2, '5 concurrent unknown-kid requests must coalesce into 1 JWKS fetch');

  // Replay same unknown kid within 60s -> negative cache blocks without fetching (refresh budget preserved!)
  assert.equal(await verifier.verify(forgedJwt), null);
  assert.equal(fetchCount, 2, 'Replayed unknown kid must hit negative cache and not burn refresh slot');

  // 3. Key rotation to k2 after 61s still succeeds
  now += 61_000;
  activeKeys = { keys: [k1.jwk, k2.jwk] };
  const jwt2 = await signJwt(k2.kp, 'k2', { ...baseClaims, exp: Math.floor(now / 1000) + 300 });
  assert.equal((await verifier.verify(jwt2))?.subject, sub);
  assert.equal(fetchCount, 3);

  // 4. JWKS failure preserves stale cached key within TTL
  failNext = true;
  assert.equal((await verifier.verify(jwt1))?.subject, sub, 'Known k1 in cache must still verify when JWKS fails');
  failNext = false;

  // 5. Refresh budget exhaustion (max 2/min) blocks 3rd distinct unknown kid in same minute
  const unkA = await signJwt(k1.kp, 'unk-a', { ...baseClaims, exp: Math.floor(now / 1000) + 300 });
  const unkB = await signJwt(k1.kp, 'unk-b', { ...baseClaims, exp: Math.floor(now / 1000) + 300 });
  assert.equal(await verifier.verify(unkA), null); // fetch 4 (2nd in this minute)
  assert.equal(await verifier.verify(unkB), null); // blocked by 2/min ceiling!
  assert.equal(fetchCount, 4);

  // 6. Multi-isolate simulation: independent verifier isolate has isolated state
  const isolate2 = createAccessJwksVerifier({
    issuer,
    audience,
    jwksUrl: 'https://team.cloudflareaccess.com/cdn-cgi/access/certs',
    subjectAllowlist: [sub],
    clock,
    fetchJwks: async () => new Response(JSON.stringify(activeKeys), { status: 200 })
  });
  assert.equal((await isolate2.verify(jwt2))?.subject, sub);
});

test('TASK 2 & 4 & 5 (BS-02, BS-03, BS-04): D1 quota measurement, trusted IP fail-closed, and T3 bounded retention GC', async () => {
  const db = (await mf.getD1Database('BSDB1')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','a@kgx.vn','https://acc','a',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };
  const pubSvc = createPublicReadService({ db, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' });
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' });

  // BS-04: Default trustForwardedFor=false must reject spoofed XFF or missing CF-Connecting-IP
  const strictLimiter = createD1RateLimiter({ db, clock, secret: 'bs-rl-secret-32-bytes-ok-123456' });
  const appStrict = createApp({
    logSink: { write: () => {} },
    clock,
    rateLimiter: strictLimiter,
    handlers: { ...createPublicHandlers(pubSvc), ...createLeadHandlers(leadSvc) },
    ssrHandlers: createSsrHandlers(pubSvc),
    seoHandlers: createSeoHandlers(pubSvc)
  });

  // Missing CF-Connecting-IP + spoofed XFF -> 503 fail-closed (no default 'local-client' bucket)
  const spoofedRes = await appStrict.request('/api/v1/public/projects', {
    headers: { 'X-Forwarded-For': '1.2.3.4' }
  });
  assert.equal(spoofedRes.status, 503);

  // Measurement for BS-02: Instrument D1 rows_read / rows_written
  let totalReads = 0;
  let totalWrites = 0;
  const origPrepare = db.prepare.bind(db);
  const rawMap = new WeakMap<object, unknown>();
  const meteredDb: SqlDatabase = {
    prepare(sql: string) {
      const stmt = origPrepare(sql);
      const wrap = <T>(fn: (col?: string) => Promise<T>) => async (col?: string) => {
        const res = await fn(col) as { meta?: { rows_read?: number; rows_written?: number } } | null;
        if (res && typeof res === 'object' && 'meta' in res && res.meta) {
          totalReads += res.meta.rows_read ?? 0;
          totalWrites += res.meta.rows_written ?? 0;
        }
        return res as T;
      };
      const wrapped = {
        bind(...values: unknown[]) {
          const bound = stmt.bind(...values);
          const wBound = {
            bind: () => wBound,
            first: wrap(bound.first.bind(bound)) as typeof bound.first,
            all: wrap(bound.all.bind(bound)) as typeof bound.all,
            run: wrap(bound.run.bind(bound)) as typeof bound.run
          };
          rawMap.set(wBound, bound);
          return wBound;
        },
        first: wrap(stmt.first.bind(stmt)) as typeof stmt.first,
        all: wrap(stmt.all.bind(stmt)) as typeof stmt.all,
        run: wrap(stmt.run.bind(stmt)) as typeof stmt.run
      };
      rawMap.set(wrapped, stmt);
      return wrapped;
    },
    async batch(stmts) {
      const res = await db.batch(stmts.map(s => (rawMap.get(s as object) ?? s) as typeof stmts[number]));
      for (const r of res) {
        const m = (r as { meta?: { rows_read?: number; rows_written?: number } })?.meta;
        if (m) {
          totalReads += m.rows_read ?? 0;
          totalWrites += m.rows_written ?? 0;
        }
      }
      return res;
    }
  };

  const meteredApp = createApp({
    logSink: { write: () => {} },
    clock,
    rateLimiter: createD1RateLimiter({ db: meteredDb, clock, secret: 'bs-rl-secret-32-bytes-ok-123456' }),
    handlers: {
      ...createPublicHandlers(createPublicReadService({ db: meteredDb, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' })),
      ...createLeadHandlers(createLeadService({ db: meteredDb, clock, ids, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' }))
    },
    ssrHandlers: createSsrHandlers(createPublicReadService({ db: meteredDb, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' })),
    seoHandlers: createSeoHandlers(createPublicReadService({ db: meteredDb, cursorSecret: 'bs-cursor-secret-32-bytes-ok-1234' }))
  });

  totalReads = 0; totalWrites = 0;
  const ssrRes = await meteredApp.request('/', { headers: { 'CF-Connecting-IP': '198.51.100.10' } });
  assert.equal(ssrRes.status, 200);
  const ssrCsp = ssrRes.headers.get('content-security-policy') ?? '';
  assert.ok(ssrCsp.includes("object-src 'none'") && ssrCsp.includes("base-uri 'self'"), 'BS-07: SSR CSP hardened');
  const getHomeMetrics = { reads: totalReads, writes: totalWrites };

  totalReads = 0; totalWrites = 0;
  const apiRes = await meteredApp.request('/api/v1/public/projects', { headers: { 'CF-Connecting-IP': '198.51.100.10' } });
  assert.equal(apiRes.status, 200);
  const getApiMetrics = { reads: totalReads, writes: totalWrites };

  totalReads = 0; totalWrites = 0;
  const leadRes = await meteredApp.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), 'CF-Connecting-IP': '198.51.100.10' },
    body: JSON.stringify({ name: 'Metric Lead', phone: '0901234567' })
  });
  assert.equal(leadRes.status, 201);
  const postLeadMetrics = { reads: totalReads, writes: totalWrites };

  const rlRowsAfterGet = (await db.prepare('SELECT COUNT(*) AS cnt FROM rate_limit_windows').first<{ cnt: number }>())?.cnt ?? 0;
  console.log('BS02_D1_METRICS', JSON.stringify({ getHomeMetrics, getApiMetrics, postLeadMetrics, rlRowsAfterGet }));
  assert.ok(rlRowsAfterGet >= 4, 'Public GET + POST lead write rate_limit_windows rows in D1');

  // BS-03: T3 Retention GC purges expired rate_limit_windows & expired/revoked sessions while keeping active sessions
  await db.batch([
    db.prepare("INSERT INTO sessions(id,admin_id,token_hash,csrf_hash,idle_expires_at,absolute_expires_at,revoked_at,created_at) VALUES('ses-active',?,'h1','c1',?,?,NULL,?)")
      .bind(adminId, now + 48 * 3600_000, now + 48 * 3600_000, now),
    db.prepare("INSERT INTO sessions(id,admin_id,token_hash,csrf_hash,idle_expires_at,absolute_expires_at,revoked_at,created_at) VALUES('ses-expired',?,'h2','c2',?,?,NULL,?)")
      .bind(adminId, now - 10_000, now - 5_000, now - 50_000),
    db.prepare("INSERT INTO sessions(id,admin_id,token_hash,csrf_hash,idle_expires_at,absolute_expires_at,revoked_at,created_at) VALUES('ses-revoked-old',?,'h3','c3',?,?,?,?)")
      .bind(adminId, now + 100_000, now + 100_000, now - 31 * 86_400_000, now - 32 * 86_400_000)
  ]);

  now += 25 * 3600_000; // advance 25h so rate_limit_windows expire
  const gc1 = await runT3RetentionGc({ db, clock });
  assert.ok(gc1.purgedRateLimitWindows >= 2);
  assert.equal(gc1.purgedSessions, 2);

  const activeRow = await db.prepare("SELECT id FROM sessions WHERE id='ses-active'").first<{ id: string }>();
  assert.equal(activeRow?.id, 'ses-active', 'Active session must NEVER be deleted by T3');

  // Idempotent rerun
  const gc2 = await runT3RetentionGc({ db, clock });
  assert.equal(gc2.purgedRateLimitWindows, 0);
  assert.equal(gc2.purgedSessions, 0);
});

test('TASK 3 (BS-05): R2 Backup Isolation & wrangler.staging.example.toml bindings check', async () => {
  const db = (await mf.getD1Database('BSDB2')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

  const mediaBucket = memoryR2();
  const recoveryBucket = memoryR2();
  const opsBucket = memoryR2();

  // Missing RECOVERY_BUCKET on T4 must fail-closed (must NOT write to MEDIA_BUCKET)
  await workerDefault.scheduled({ cron: '30 3 * * *' }, { DB: db, MEDIA_BUCKET: mediaBucket });
  assert.equal(mediaBucket.store.size, 0, 'T4 must NOT fall back to MEDIA_BUCKET');

  // Missing OPS_INBOX_BUCKET on T2 must fail-closed cleanly
  await workerDefault.scheduled({ cron: '*/2 * * * *' }, { DB: db, MEDIA_BUCKET: mediaBucket });

  // With dedicated RECOVERY_BUCKET and OPS_INBOX_BUCKET, T4 writes exclusively to RECOVERY_BUCKET
  await workerDefault.scheduled({ cron: '30 3 * * *' }, { DB: db, MEDIA_BUCKET: mediaBucket, RECOVERY_BUCKET: recoveryBucket, OPS_INBOX_BUCKET: opsBucket });
  assert.equal(mediaBucket.store.size, 0);
  assert.equal(recoveryBucket.store.size, 1);

  // Config validation on wrangler.staging.example.toml
  assert.ok(WRANGLER_STAGING_TOML.includes('workers_dev = false'));
  assert.ok(WRANGLER_STAGING_TOML.includes('binding = "MEDIA_BUCKET"'));
  assert.ok(WRANGLER_STAGING_TOML.includes('binding = "OPS_INBOX_BUCKET"'));
  assert.ok(WRANGLER_STAGING_TOML.includes('binding = "RECOVERY_BUCKET"'));
  assert.ok(WRANGLER_STAGING_TOML.includes('OWNER_ED25519_PUBLIC_KEY'));
});

test('TASK 6 (BS-07): Concurrent validate/confirm, expired PREVIEW_TTL_MS, revision conflict, method override & charset boundary', async () => {
  const db = (await mf.getD1Database('BSDB3')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const adminId = '00000000-0000-4000-8000-000000000002';
  const catId = '10000000-0000-4000-8000-000000000002';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','b@kgx.vn','https://acc','b',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };
  const bucket = memoryR2();
  const impSvc = createImportService({ db, bucket, clock, ids, cursorSecret: 'bs-imp-secret-32-bytes-ok-123456' });
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: 'bs-imp-secret-32-bytes-ok-123456' });

  const principal: Principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 's1', subject: 'b@kgx.vn' };
  const app = createApp({
    logSink: { write: () => {} },
    clock,
    principalResolver: { resolve: async () => principal },
    handlers: { ...createImportHandlers(impSvc), ...createLeadHandlers(leadSvc) }
  });

  // 1. Method override header ignored + charset boundary on submitLead
  const charsetRes = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-16',
      'X-HTTP-Method-Override': 'DELETE',
      'Idempotency-Key': crypto.randomUUID()
    },
    body: JSON.stringify({ name: 'Charset Test', phone: '0901234567' })
  });
  // Still parsed as POST (not DELETE) and validated by JSON schema -> 201 (or 400 if UTF-16 bytes)
  assert.notEqual(charsetRes.status, 405);

  // 2. Concurrent validateImport / confirmImport & revision conflict
  const batch = await impSvc.createBulkImport({
    principal,
    idempotencyKey: crypto.randomUUID(),
    requestId: crypto.randomUUID(),
    rows: [{
      projectCode: 'KGX-BS07-1',
      slug: 'kgx-bs07-1',
      title: 'BS07 Project 1',
      category: 'biet-thu',
      services: ['thi-cong'],
      location: null, areaM2: null, completionYear: null, conditionLabel: null,
      summary: 'Summary', bodyText: 'Body', climateConcept: null, materialsText: null,
      coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Cover',
      galleryRefs: ['https://cdn.example.com/g1.png'], galleryAlts: ['G1'],
      beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null,
      seoTitle: null, seoDescription: null
    }]
  });

  const [v1, v2] = await Promise.allSettled([
    impSvc.validateImport({ id: batch.id, expectedRevision: 0, principal, requestId: crypto.randomUUID() }),
    impSvc.validateImport({ id: batch.id, expectedRevision: 0, principal, requestId: crypto.randomUUID() })
  ]);
  const wins = [v1, v2].filter(r => r.status === 'fulfilled');
  const conflicts = [v1, v2].filter(r => r.status === 'rejected');
  assert.equal(wins.length, 1);
  assert.equal(conflicts.length, 1);

  // 3. Expired PREVIEW_TTL_MS (> 24h) rejects confirmImport
  now += 25 * 3600_000;
  await assert.rejects(
    () => impSvc.confirmImport({ id: batch.id, expectedRevision: 1, principal, requestId: crypto.randomUUID() }),
    /IMPORT_PREVIEW_EXPIRED/
  );

  // 4. UAT Pentest regressions: createBulkImport formula-injection parity & slug regex + error CSP
  await assert.rejects(
    () => impSvc.createBulkImport({
      principal,
      idempotencyKey: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
      rows: [{
        projectCode: 'KGX-FORM-1',
        slug: 'kgx-form-1',
        title: '=CMD|\' /C calc\'!A0',
        category: 'biet-thu',
        services: ['thi-cong'],
        location: null, areaM2: null, completionYear: null, conditionLabel: null,
        summary: 'Summary', bodyText: null, climateConcept: null, materialsText: null,
        coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Cover',
        galleryRefs: ['https://cdn.example.com/g1.png'], galleryAlts: ['G1'],
        beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null,
        seoTitle: null, seoDescription: null
      }]
    }),
    /CSV_SCHEMA_INVALID/
  );

  await assert.rejects(
    () => impSvc.createBulkImport({
      principal,
      idempotencyKey: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
      rows: [{
        projectCode: 'KGX-SLUG-1',
        slug: '../Bad_Slug!',
        title: 'Valid Title',
        category: 'biet-thu',
        services: ['thi-cong'],
        location: null, areaM2: null, completionYear: null, conditionLabel: null,
        summary: 'Summary', bodyText: null, climateConcept: null, materialsText: null,
        coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Cover',
        galleryRefs: ['https://cdn.example.com/g1.png'], galleryAlts: ['G1'],
        beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null,
        seoTitle: null, seoDescription: null
      }]
    }),
    /CSV_SCHEMA_INVALID/
  );

  const badSlugCsv = new TextEncoder().encode(
    `${impSvc.getTemplateCsv().split('\n')[0]}\n2,KGX-CSV-BAD,Invalid_Slug,Title,biet-thu,"[""thi-cong""]",,,,,Summary,,,,https://cdn.example.com/c.png,Cover,"[""https://cdn.example.com/g.png""]","[""G1""]",,,,,,\n`
  );
  await assert.rejects(
    () => impSvc.uploadImport({ csvBytes: badSlugCsv, principal, requestId: crypto.randomUUID() }),
    /CSV_SCHEMA_INVALID/
  );

  const notFoundRes = await app.request('/non-existent-route-404');
  assert.equal(notFoundRes.status, 404);
  assert.equal(notFoundRes.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'");

  // 5. Scenario #1-#4 & #6 regressions: whitespace/newline formula bypass, blank projectCode, non-443 SSRF port, 429/200 CSP
  for (const payload of [' =CMD|calc!A0', '\n=1+1', '\t+2+2']) {
    await assert.rejects(
      () => impSvc.createBulkImport({
        principal,
        idempotencyKey: crypto.randomUUID(),
        requestId: crypto.randomUUID(),
        rows: [{
          projectCode: 'KGX-WS-1',
          slug: 'kgx-ws-1',
          title: payload,
          category: 'biet-thu',
          services: ['thi-cong'],
          location: null, areaM2: null, completionYear: null, conditionLabel: null,
          summary: 'Summary', bodyText: null, climateConcept: null, materialsText: null,
          coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Cover',
          galleryRefs: ['https://cdn.example.com/g1.png'], galleryAlts: ['G1'],
          beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null,
          seoTitle: null, seoDescription: null
        }]
      }),
      /CSV_SCHEMA_INVALID/
    );
  }

  await assert.rejects(
    () => impSvc.createBulkImport({
      principal,
      idempotencyKey: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
      rows: [{
        projectCode: '   ',
        slug: 'kgx-blank-code',
        title: 'Valid Title',
        category: 'biet-thu',
        services: ['thi-cong'],
        location: null, areaM2: null, completionYear: null, conditionLabel: null,
        summary: 'Summary', bodyText: null, climateConcept: null, materialsText: null,
        coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Cover',
        galleryRefs: ['https://cdn.example.com/g1.png'], galleryAlts: ['G1'],
        beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null,
        seoTitle: null, seoDescription: null
      }]
    }),
    /CSV_SCHEMA_INVALID/
  );

  const wsGalleryCsv = new TextEncoder().encode(
    `${impSvc.getTemplateCsv().split('\n')[0]}\n2,KGX-CSV-WS,kgx-csv-ws,Title,biet-thu,"[""thi-cong""]",,,,,Summary,,,,https://cdn.example.com/c.png,Cover,"[""https://cdn.example.com/g.png""]","["" =1+1""]",,,,,,\n`
  );
  await assert.rejects(
    () => impSvc.uploadImport({ csvBytes: wsGalleryCsv, principal, requestId: crypto.randomUUID() }),
    /CSV_SCHEMA_INVALID/
  );

  assert.throws(() => assertSafeRemoteUrl('https://cdn.example.com:8443/a.jpg'), /REMOTE_SOURCE_FORBIDDEN/);
  assert.equal(assertSafeRemoteUrl('https://cdn.example.com:443/a.jpg').hostname, 'cdn.example.com');

  const okJsonRes = await app.request('/api/v1/admin/imports');
  assert.equal(okJsonRes.status, 200);
  assert.equal(okJsonRes.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'");

  const limitedApp = createApp({
    logSink: { write: () => {} },
    clock,
    rateLimiter: { check: async () => ({ allowed: false, retryAfterSec: 10 }) }
  });
  const limitedRes = await limitedApp.request('/api/v1/public/leads', { method: 'POST' });
  assert.equal(limitedRes.status, 429);
  assert.equal(limitedRes.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'");
});
