// Full 23-column CSV v1 importer, atomic IMPORT asset_work_pins lifecycle, and controlled SSRF/redirect URL guard (INT-DI2 / KGX-DI01 / KGX-IN03).
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';
import { inspectImageHeader } from './multipart.mjs';

const L = readinessProfile.limits;
const DECODER = new TextDecoder('utf-8', { fatal: true });
const ENCODER = new TextEncoder();

export const CSV_V1_HEADERS = Object.freeze([
  'template_version',
  'project_code',
  'slug',
  'title',
  'category',
  'location',
  'area_m2',
  'completion_year',
  'condition_label',
  'summary',
  'body_text',
  'climate_concept',
  'materials_text',
  'cover_ref',
  'cover_alt',
  'gallery_refs',
  'gallery_alts',
  'before_ref',
  'before_alt',
  'after_ref',
  'after_alt',
  'seo_title',
  'seo_description'
]);

const CSV_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB
const CSV_MAX_ROWS = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIA_REF_RE = /^media:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function redactUrlForLog(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return `${u.protocol}//${u.hostname}${u.pathname}`;
  } catch {
    return '[REDACTED_INVALID_URL]';
  }
}

function parseIpv4Octets(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isPrivateOrReservedIpv4Octets(v4) {
  const [a, b] = v4;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

function parseIpv6Words(raw) {
  const ip = raw.toLowerCase();
  if (!ip.includes(':') || ip.includes('%') || /[^0-9a-f:.]/.test(ip)) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;

  const parseSide = side => {
    if (!side) return [];
    const tokens = side.split(':');
    const words = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4Octets(tok);
        if (!v4) return null;
        words.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        words.push(parseInt(tok, 16));
      }
    }
    return words;
  };

  const left = parseSide(halves[0]);
  if (!left) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  // Disallow dotted-quad IPv4 before '::'.
  if (halves[0].includes('.')) return null;
  const right = parseSide(halves[1]);
  if (!right) return null;
  const fillCount = 8 - (left.length + right.length);
  if (fillCount < 1) return null;
  return [...left, ...new Array(fillCount).fill(0), ...right];
}

export function isBlockedHostOrIp(rawHost) {
  if (typeof rawHost !== 'string' || !rawHost.trim()) return true;
  const h = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;

  const v4 = parseIpv4Octets(h);
  if (v4) return isPrivateOrReservedIpv4Octets(v4);

  if (h.includes(':')) {
    const words = parseIpv6Words(h);
    if (!words) return true;
    const isAllZeroPrefix96 = words.slice(0, 6).every(w => w === 0);
    // ::/128, ::1/128, ::/96 IPv4-compatible
    if (isAllZeroPrefix96) return true;
    // IPv4-mapped IPv6 (::ffff:0:0/96) or IPv4-translated (::ffff:0:0:0/96)
    const isV4Mapped = words.slice(0, 5).every(w => w === 0) && words[5] === 0xffff;
    const isV4Translated = words.slice(0, 4).every(w => w === 0) && words[4] === 0xffff && words[5] === 0;
    const isNat64WellKnown = words[0] === 0x0064 && words[1] === 0xff9b && words.slice(2, 6).every(w => w === 0);
    if (isV4Mapped || isV4Translated || isNat64WellKnown) {
      const mappedV4 = [(words[6] >> 8) & 0xff, words[6] & 0xff, (words[7] >> 8) & 0xff, words[7] & 0xff];
      return isPrivateOrReservedIpv4Octets(mappedV4);
    }
    const w0 = words[0];
    if ((w0 & 0xfe00) === 0xfc00) return true; // fc00::/7 Unique Local
    if ((w0 & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-Local
    if ((w0 & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
    if (w0 === 0x2001 && words[1] === 0x0db8) return true; // 2001:db8::/32 Documentation
    if (w0 === 0x0100 && words.slice(1, 4).every(w => w === 0)) return true; // 100::/64 Discard-Only
  }
  return false;
}

function validateRemoteUrlHop(rawUrl, allowedHosts) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new DomainError(422, 'REMOTE_SOURCE_FORBIDDEN', { safeUrl: '[REDACTED_INVALID_URL]' });
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) {
    throw new DomainError(422, 'REMOTE_SOURCE_FORBIDDEN', { safeUrl: redactUrlForLog(rawUrl) });
  }
  const host = u.hostname.toLowerCase().replace(/\.+$/, '');
  const allowedNormalized = allowedHosts.map(h => h.toLowerCase().replace(/\.+$/, ''));
  if (!host || !allowedNormalized.includes(host) || isBlockedHostOrIp(host)) {
    throw new DomainError(422, 'REMOTE_SOURCE_FORBIDDEN', { safeUrl: redactUrlForLog(rawUrl) });
  }
  return u;
}

export async function fetchControlledRemoteImage(rawUrl, {
  fetchImpl,
  allowedHosts = [],
  resolveHostIps = null,
  maxRedirects = 3,
  timeoutMs = 20_000,
  maxBytes = L.fileBytes,
  clock = { now: () => Date.now() }
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new DomainError(503, 'REMOTE_FETCH_UNAVAILABLE');
  }
  const startedAt = clock.now();
  let currentUrl = validateRemoteUrlHop(rawUrl, allowedHosts);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (resolveHostIps) {
      const ips = await resolveHostIps(currentUrl.hostname);
      if (!Array.isArray(ips) || !ips.length || ips.some(ip => isBlockedHostOrIp(ip))) {
        throw new DomainError(422, 'REMOTE_SOURCE_FORBIDDEN', { safeUrl: redactUrlForLog(currentUrl.href) });
      }
    }
    const remainingMs = timeoutMs - (clock.now() - startedAt);
    if (remainingMs <= 0) throw new DomainError(503, 'DEPENDENCY_TIMEOUT');

    const controller = new AbortController();
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new DomainError(503, 'DEPENDENCY_TIMEOUT'));
      }, remainingMs);
    });

    let res;
    try {
      res = await Promise.race([
        fetchImpl(currentUrl.toString(), { method: 'GET', redirect: 'manual', signal: controller.signal }),
        timeoutPromise
      ]);
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof DomainError) throw e;
      throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
    } finally {
      clearTimeout(timer);
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      if (hop >= maxRedirects) {
        throw new DomainError(422, 'REDIRECT_LIMIT_EXCEEDED', { safeUrl: redactUrlForLog(currentUrl.href) });
      }
      const loc = res.headers.get('location');
      if (!loc) throw new DomainError(422, 'REMOTE_SOURCE_FORBIDDEN', { safeUrl: redactUrlForLog(currentUrl.href) });
      const resolved = new URL(loc, currentUrl).toString();
      currentUrl = validateRemoteUrlHop(resolved, allowedHosts);
      continue;
    }

    if (!res.ok) {
      throw new DomainError(502, 'REMOTE_FETCH_FAILED', { safeUrl: redactUrlForLog(currentUrl.href) });
    }
    if (!res.body) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');

    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const elapsed = clock.now() - startedAt;
        if (elapsed > timeoutMs) {
          await reader.cancel();
          throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
        }
        const readLeft = Math.max(1, timeoutMs - elapsed);
        let rTimer;
        const rTimeout = new Promise((_, reject) => {
          rTimer = setTimeout(() => {
            reader.cancel().catch(() => {});
            reject(new DomainError(503, 'DEPENDENCY_TIMEOUT'));
          }, readLeft);
        });
        let chunk;
        try {
          chunk = await Promise.race([reader.read(), rTimeout]);
        } finally {
          clearTimeout(rTimer);
        }
        if (chunk.done) break;
        if (chunk.value?.byteLength) {
          total += chunk.value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
          }
          chunks.push(chunk.value);
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }

    if (total === 0) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
    const info = inspectImageHeader(bytes, { maxPixels: L.pixels, maxAxis: L.axis });
    return { finalUrl: currentUrl.toString(), bytes, info };
  }
  throw new DomainError(422, 'REDIRECT_LIMIT_EXCEEDED');
}

export function parseCsvV1Text(rawText) {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;

  for (let i = 0; i < cleanText.length; i++) {
    const c = cleanText[i];
    if (quoted) {
      if (c === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (closed && c !== ',' && c !== '\r' && c !== '\n') {
      throw new DomainError(422, 'CSV_SCHEMA_INVALID');
    }
    if (c === '"') {
      if (field.length || closed) throw new DomainError(422, 'CSV_SCHEMA_INVALID');
      quoted = true;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      closed = false;
      continue;
    }
    if (c === '\r' || c === '\n') {
      if (c === '\r' && cleanText[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      closed = false;
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
      continue;
    }
    field += c;
  }
  if (quoted) throw new DomainError(422, 'CSV_SCHEMA_INVALID');
  if (field.length || row.length) {
    row.push(field);
    if (row.some(v => v !== '')) rows.push(row);
  }
  if (rows.length < 2) throw new DomainError(422, 'CSV_SCHEMA_INVALID');
  const header = rows[0];
  if (header.length !== CSV_V1_HEADERS.length || header.some((col, idx) => col !== CSV_V1_HEADERS[idx])) {
    throw new DomainError(422, 'CSV_SCHEMA_INVALID');
  }
  const dataRows = rows.slice(1);
  if (dataRows.length > CSV_MAX_ROWS) {
    throw new DomainError(413, 'CSV_ROW_LIMIT');
  }
  return dataRows;
}

async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

export async function uploadAndValidateCsvImport(db, csvInput, {
  batchId = crypto.randomUUID(),
  adminId,
  allowedHosts = [],
  clock = { now: () => Date.now() }
} = {}) {
  const now = clock.now();
  let bytes;
  if (typeof csvInput === 'string') {
    bytes = ENCODER.encode(csvInput);
  } else if (csvInput instanceof Uint8Array) {
    bytes = csvInput;
  } else {
    throw new DomainError(422, 'VALIDATION_FAILED');
  }
  if (bytes.byteLength > CSV_MAX_BYTES) {
    throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
  }
  let text;
  try {
    text = DECODER.decode(bytes);
  } catch {
    throw new DomainError(422, 'CSV_SCHEMA_INVALID');
  }

  const dataRows = parseCsvV1Text(text);
  const sourceHash = await sha256Hex(bytes);
  const expiresAt = now + 86_400_000;

  const seenCodes = new Set();
  const seenSlugs = new Set();
  const validatedRows = [];
  const pinMap = new Map();
  let errorCount = 0;

  for (let idx = 0; idx < dataRows.length; idx++) {
    const cols = dataRows[idx];
    const rowNumber = idx + 1;
    const rowErrors = [];

    if (cols.length !== CSV_V1_HEADERS.length) {
      rowErrors.push({ field: 'row', code: 'COLUMN_COUNT_MISMATCH' });
    }

    const rec = Object.fromEntries(CSV_V1_HEADERS.map((k, i) => [k, (cols[i] ?? '').trim()]));
    if (rec.template_version !== '1') rowErrors.push({ field: 'template_version', code: 'INVALID_TEMPLATE_VERSION' });
    if (!rec.project_code || !/^[A-Za-z0-9_-]{3,80}$/.test(rec.project_code)) {
      rowErrors.push({ field: 'project_code', code: 'INVALID_PROJECT_CODE' });
    } else if (seenCodes.has(rec.project_code)) {
      rowErrors.push({ field: 'project_code', code: 'DUPLICATE_IN_CSV' });
    }
    seenCodes.add(rec.project_code);

    if (!rec.slug || !/^[a-z0-9-]{2,100}$/.test(rec.slug)) {
      rowErrors.push({ field: 'slug', code: 'INVALID_SLUG' });
    } else if (seenSlugs.has(rec.slug)) {
      rowErrors.push({ field: 'slug', code: 'DUPLICATE_IN_CSV' });
    }
    seenSlugs.add(rec.slug);

    if (!rec.title || [...rec.title].length > 200) rowErrors.push({ field: 'title', code: 'INVALID_TITLE' });
    const category = await db.get('SELECT id FROM project_categories WHERE code=?', [rec.category]);
    if (!category) rowErrors.push({ field: 'category', code: 'UNKNOWN_CATEGORY' });

    const existingProject = await db.get('SELECT id FROM projects WHERE project_code=? OR slug=?', [rec.project_code, rec.slug]);
    if (existingProject) rowErrors.push({ field: 'project_code', code: 'IMPORT_ROW_CONFLICT' });

    let areaM2 = null;
    if (rec.area_m2 !== '') {
      areaM2 = Number(rec.area_m2);
      if (!Number.isFinite(areaM2) || areaM2 <= 0) rowErrors.push({ field: 'area_m2', code: 'INVALID_AREA' });
    }

    let completionYear = null;
    if (rec.completion_year !== '') {
      completionYear = Number(rec.completion_year);
      if (!Number.isInteger(completionYear) || completionYear < 1900 || completionYear > 2100) {
        rowErrors.push({ field: 'completion_year', code: 'INVALID_YEAR' });
      }
    }

    let galleryRefs = [];
    let galleryAlts = [];
    if (rec.gallery_refs) {
      try {
        galleryRefs = JSON.parse(rec.gallery_refs);
        if (!Array.isArray(galleryRefs)) throw Error();
      } catch {
        rowErrors.push({ field: 'gallery_refs', code: 'INVALID_JSON_ARRAY' });
      }
    }
    if (rec.gallery_alts) {
      try {
        galleryAlts = JSON.parse(rec.gallery_alts);
        if (!Array.isArray(galleryAlts)) throw Error();
      } catch {
        rowErrors.push({ field: 'gallery_alts', code: 'INVALID_JSON_ARRAY' });
      }
    }

    const totalPlacements = (rec.cover_ref ? 1 : 0) + galleryRefs.length + (rec.before_ref ? 1 : 0) + (rec.after_ref ? 1 : 0);
    if (totalPlacements > L.placements) {
      rowErrors.push({ field: 'gallery_refs', code: 'PLACEMENT_LIMIT_EXCEEDED' });
    }

    const refsToCheck = [];
    if (rec.cover_ref) refsToCheck.push({ usage: 'COVER', sortOrder: 0, ref: rec.cover_ref, alt: rec.cover_alt || rec.title });
    galleryRefs.forEach((ref, i) => refsToCheck.push({ usage: 'GALLERY', sortOrder: i, ref: String(ref), alt: String(galleryAlts[i] ?? rec.title) }));
    if (rec.before_ref) refsToCheck.push({ usage: 'BEFORE', sortOrder: 0, ref: rec.before_ref, alt: rec.before_alt || rec.title });
    if (rec.after_ref) refsToCheck.push({ usage: 'AFTER', sortOrder: 0, ref: rec.after_ref, alt: rec.after_alt || rec.title });

    const resolvedRefs = [];
    for (const item of refsToCheck) {
      const m = MEDIA_REF_RE.exec(item.ref);
      if (m) {
        const mediaId = m[1].toLowerCase();
        const gen = await db.get(
          "SELECT g.asset_id, g.generation, m.status FROM asset_generations g JOIN media_assets m ON m.id=g.asset_id WHERE g.asset_id=? AND g.lifecycle='ACTIVE' AND m.status='READY'",
          [mediaId]
        );
        if (!gen) {
          rowErrors.push({ field: item.usage.toLowerCase(), code: 'MEDIA_REFERENCE_INVALID' });
        } else {
          const pinKey = `${mediaId}:${gen.generation}:${batchId}:${rowNumber}`;
          pinMap.set(pinKey, { mediaId, generation: gen.generation, ownerId: `${batchId}:${rowNumber}` });
          resolvedRefs.push({ ...item, kind: 'MEDIA', mediaId, generation: gen.generation });
        }
      } else {
        try {
          const safe = validateRemoteUrlHop(item.ref, allowedHosts);
          resolvedRefs.push({ ...item, kind: 'REMOTE', url: safe.toString() });
        } catch (e) {
          rowErrors.push({ field: item.usage.toLowerCase(), code: e.code || 'REMOTE_SOURCE_FORBIDDEN', url: redactUrlForLog(item.ref) });
        }
      }
    }

    if (rowErrors.length > 0) errorCount++;
    validatedRows.push({
      id: crypto.randomUUID(),
      rowNumber,
      rowErrors,
      normalized: {
        projectCode: rec.project_code,
        slug: rec.slug,
        title: rec.title,
        categoryId: category?.id ?? null,
        location: rec.location || null,
        areaM2,
        completionYear,
        conditionLabel: rec.condition_label || null,
        summary: rec.summary,
        bodyDocument: { schemaVersion: 1, blocks: rec.body_text ? [{ type: 'paragraph', text: rec.body_text }] : [] },
        climateConcept: rec.climate_concept || null,
        materialsDocument: rec.materials_text ? { text: rec.materials_text } : null,
        seoTitle: rec.seo_title || null,
        seoDescription: rec.seo_description || null,
        refs: resolvedRefs
      }
    });
  }

  const batchStatus = errorCount === 0 ? 'VALIDATED' : 'INVALID';
  const opAssert = crypto.randomUUID();
  try {
    await db.batch([
      [
        "INSERT INTO import_batches(id,admin_id,source_file_private_key,source_hash,schema_version,status,total_rows,error_count,revision,validated_at,expires_at,created_at) VALUES (?,?,?,?,1,?,?,?,0,?,?,?)",
        [batchId, adminId, `imports/${batchId}/source.csv`, sourceHash, batchStatus, dataRows.length, errorCount, now, expiresAt, now]
      ],
      ...validatedRows.map(r => [
        "INSERT INTO import_rows(id,batch_id,row_number,normalized_document,validation_errors,state,created_project_id) VALUES (?,?,?,?,?,'PENDING',NULL)",
        [r.id, batchId, r.rowNumber, JSON.stringify(r.normalized), JSON.stringify(r.rowErrors)]
      ]),
      // Atomic IMPORT work pins created right at validation time so GC cannot sweep referenced assets before confirm!
      ...(batchStatus === 'VALIDATED'
        ? Array.from(pinMap.values()).map(p => [
            "INSERT INTO asset_work_pins(asset_id,generation,owner_type,owner_id,deadline) VALUES (?,?,'IMPORT',?,?) ON CONFLICT DO NOTHING",
            [p.mediaId, p.generation, p.ownerId, expiresAt]
          ])
        : []),
      [
        "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) VALUES (?,'IMPORT_VALIDATE',1)",
        [opAssert]
      ],
      ['DELETE FROM transaction_assertions WHERE operation_id=?', [opAssert]]
    ]);
  } catch (e) {
    if (/MEDIA_REFERENCE_INVALID|CHECK constraint/i.test(String(e))) {
      throw new DomainError(422, 'MEDIA_REFERENCE_INVALID');
    }
    throw e;
  }

  return {
    id: batchId,
    status: batchStatus,
    revision: 0,
    totalRows: dataRows.length,
    errorCount,
    pinCount: batchStatus === 'VALIDATED' ? pinMap.size : 0
  };
}

export async function confirmCsvImportBatch(db, {
  batchId,
  expectedRevision,
  remoteStageFn = null,
  clock = { now: () => Date.now() }
}) {
  const op = crypto.randomUUID();
  const batch = await db.get('SELECT * FROM import_batches WHERE id=?', [batchId]);
  if (!batch) throw new DomainError(404, 'NOT_FOUND');
  if (batch.status !== 'VALIDATED') throw new DomainError(409, 'IMPORT_NOT_VALIDATED');
  if (batch.revision !== expectedRevision) throw new DomainError(409, 'REVISION_CONFLICT');

  await db.batch([
    [
      "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'CONFIRM_BATCH',CASE WHEN EXISTS(SELECT 1 FROM import_batches WHERE id=? AND status='VALIDATED' AND revision=?) THEN 1 ELSE 0 END",
      [op, batchId, expectedRevision]
    ],
    [
      "UPDATE import_batches SET status='PROCESSING',revision=revision+1 WHERE id=?",
      [batchId]
    ],
    ['DELETE FROM transaction_assertions WHERE operation_id=?', [op]]
  ]);

  const rows = await db.all('SELECT * FROM import_rows WHERE batch_id=? ORDER BY row_number ASC', [batchId]);
  let successCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    const doc = JSON.parse(row.normalized_document);
    const ownerId = `${batchId}:${row.row_number}`;
    const stagedRefs = [];
    let rowError = null;

    // Stage any REMOTE URLs OUTSIDE the DB transaction.
    for (const ref of doc.refs) {
      if (ref.kind === 'MEDIA') {
        stagedRefs.push({ ...ref });
        continue;
      }
      if (!remoteStageFn) {
        rowError = 'REMOTE_STAGE_NOT_CONFIGURED';
        break;
      }
      try {
        const staged = await remoteStageFn(ref.url, { batchId, rowNumber: row.row_number });
        stagedRefs.push({ ...ref, mediaId: staged.mediaId, generation: staged.generation });
      } catch (e) {
        rowError = e.code || 'REMOTE_SOURCE_FORBIDDEN';
        break;
      }
    }

    if (rowError) {
      failedCount++;
      await db.batch([
        [
          "UPDATE import_rows SET state='FAILED',validation_errors=? WHERE id=?",
          [JSON.stringify([{ code: rowError }]), row.id]
        ],
        [
          "DELETE FROM asset_work_pins WHERE owner_type='IMPORT' AND owner_id=?",
          [ownerId]
        ]
      ]);
      continue;
    }

    const projectId = crypto.randomUUID();
    const now = clock.now();
    const rowOp = crypto.randomUUID();
    try {
      await db.batch([
        [
          "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'IMPORT_ROW_ASSETS',CASE WHEN " +
            (stagedRefs.length > 0
              ? `(SELECT COUNT(DISTINCT asset_id) FROM asset_generations WHERE lifecycle='ACTIVE' AND asset_id IN (${stagedRefs.map(() => '?').join(',')}))=${new Set(stagedRefs.map(r => r.mediaId)).size}`
              : '1=1') +
            ' THEN 1 ELSE 0 END',
          [rowOp, ...stagedRefs.map(r => r.mediaId)]
        ],
        [
          "INSERT INTO projects(id,project_code,slug,title,category_id,location,area_m2,completion_year,condition_label,summary,body_document,climate_concept,materials_document,seo_title,seo_description,status,published_at,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'DRAFT',NULL,0,?,?)",
          [
            projectId,
            doc.projectCode,
            doc.slug,
            doc.title,
            doc.categoryId,
            doc.location,
            doc.areaM2,
            doc.completionYear,
            doc.conditionLabel,
            doc.summary,
            JSON.stringify(doc.bodyDocument),
            doc.climateConcept,
            doc.materialsDocument ? JSON.stringify(doc.materialsDocument) : null,
            doc.seoTitle,
            doc.seoDescription,
            now,
            now
          ]
        ],
        ...stagedRefs.map(r => [
          'INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt) VALUES (?,?,?,?,?,?)',
          [crypto.randomUUID(), projectId, r.mediaId, r.usage, r.sortOrder, r.alt]
        ]),
        [
          "UPDATE import_rows SET state='SUCCEEDED',created_project_id=? WHERE id=?",
          [projectId, row.id]
        ],
        // Cleanly release row IMPORT pin inside the same commit as project_media creation.
        [
          "DELETE FROM asset_work_pins WHERE owner_type='IMPORT' AND owner_id=?",
          [ownerId]
        ],
        ['DELETE FROM transaction_assertions WHERE operation_id=?', [rowOp]]
      ]);
      successCount++;
    } catch (e) {
      failedCount++;
      await db.batch([
        [
          "UPDATE import_rows SET state='FAILED',validation_errors=? WHERE id=?",
          [JSON.stringify([{ code: /MEDIA_REFERENCE_INVALID|UNIQUE/i.test(String(e)) ? 'IMPORT_ROW_CONFLICT' : 'ROW_COMMIT_FAILED' }]), row.id]
        ],
        [
          "DELETE FROM asset_work_pins WHERE owner_type='IMPORT' AND owner_id=?",
          [ownerId]
        ]
      ]);
    }
  }

  const finalStatus = failedCount === 0 ? 'COMPLETED' : successCount === 0 ? 'FAILED' : 'COMPLETED';
  await db.batch([[
    'UPDATE import_batches SET status=?,error_count=?,revision=revision+1 WHERE id=?',
    [finalStatus, failedCount, batchId]
  ]]);

  return { id: batchId, status: finalStatus, successCount, failedCount };
}
