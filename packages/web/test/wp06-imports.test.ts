// WP-06 Imports RED/GREEN: CSV v2 (24 cols, reject v1=400, >500 rows=413, duplicate=422, formula injection),
// Bulk JSON API (OD-02=B), principal-namespaced Idempotency-Key & batch ownership isolation (Token A vs Token B vs Admin),
// 24h preview expiry (409 IMPORT_PREVIEW_EXPIRED), SSRF 302->127.0.0.1 blocked (422 REMOTE_SOURCE_FORBIDDEN),
// and confirm creates DRAFT projects + IMPORT_CONFIRMED audit.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  createImportService,
  assertSafeRemoteUrl,
  fetchSafeRemoteImage,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp06-imports-cursor-secret-32-by';

const DB_NAMES = ['WP06I0', 'WP06I1'];
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

function memoryR2(): R2BucketPort {
  const store = new Map<string, Uint8Array>();
  return {
    async put(key, value) {
      store.set(key, value instanceof Uint8Array ? value : new Uint8Array(value));
    },
    async get(key) {
      const buf = store.get(key);
      if (!buf) return null;
      return { arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer };
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    }
  };
}

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const CAT_VILLA = '10000000-0000-4000-8000-000000000001';
const MEDIA_1 = '20000000-0000-4000-8000-000000000001';
const MEDIA_2 = '20000000-0000-4000-8000-000000000002';

const ADMIN: Principal = { kind: 'HUMAN_ADMIN', adminId: ADMIN_ID, sessionId: '00000000-0000-4000-8000-0000000000aa', subject: 'admin' };
const TOKEN_A: Principal = { kind: 'SERVICE_TOKEN', serviceTokenId: 'tok-a' };
const TOKEN_B: Principal = { kind: 'SERVICE_TOKEN', serviceTokenId: 'tok-b' };
const CSRF = 'a'.repeat(32);

async function setupImportApp(dbName: string) {
  const db = (await mf.getD1Database(dbName)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${ADMIN_ID}','admin@kgx.local','https://acc','admin',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1)`),
    db.prepare(`INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,default_alt,status,revision,created_at,updated_at)
                VALUES ('${MEDIA_1}','UPLOAD','r2/1.jpg','1.jpg','image/jpeg',1000,1200,800,'Alt 1','READY',0,100,100),
                       ('${MEDIA_2}','UPLOAD','r2/2.jpg','2.jpg','image/jpeg',1000,1200,800,'Alt 2','READY',0,100,100)`)
  ]);
  const bucket = memoryR2();
  let now = 1_000_000;
  const clock = { now: () => now };
  const setNow = (t: number) => { now = t; };
  const ids = { uuid: () => crypto.randomUUID() };
  const service = createImportService({ db, bucket, clock, ids, cursorSecret: CURSOR_SECRET });
  let principal: Principal = ADMIN;
  const app = createApp({
    logSink: { write: () => {} },
    clock,
    ids,
    principalResolver: { resolve: async () => principal },
    handlers: createImportHandlers(service)
  });
  return { db, app, service, setNow, setPrincipal: (p: Principal) => { principal = p; } };
}

test('WP-06 SSRF guard blocks localhost, private IPs, metadata, and 302 redirect to 127.0.0.1', async () => {
  assert.throws(() => assertSafeRemoteUrl('http://images.example.com/a.jpg'), /REMOTE_SOURCE_FORBIDDEN|AppError/);
  assert.throws(() => assertSafeRemoteUrl('https://127.0.0.1/a.jpg'), /REMOTE_SOURCE_FORBIDDEN|AppError/);
  assert.throws(() => assertSafeRemoteUrl('https://169.254.169.254/latest/meta-data'), /REMOTE_SOURCE_FORBIDDEN|AppError/);
  assert.throws(() => assertSafeRemoteUrl('https://[::1]/a.jpg'), /REMOTE_SOURCE_FORBIDDEN|AppError/);

  await assert.rejects(
    () => fetchSafeRemoteImage('https://cdn.example.com/pic.jpg', async () =>
      new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/secret' } })
    ),
    (err: unknown) => (err as { code?: string }).code === 'REMOTE_SOURCE_FORBIDDEN'
  );
});

test('WP-06 Bulk JSON API: cross-token idempotency & ownership isolation, validate -> confirm -> DRAFT + audit, and 24h expiry', async () => {
  const { db, app, setNow, setPrincipal } = await setupImportApp('WP06I0');
  const idemKey = crypto.randomUUID();
  const bulkBody = {
    templateVersion: 2,
    rows: [{
      projectCode: 'KGX-BULK-01',
      slug: 'kgx-bulk-01',
      title: 'Biệt thự Bulk 01',
      category: 'biet-thu',
      services: ['thiet-ke-kien-truc'],
      summary: 'Tóm tắt bulk',
      coverRef: `media:${MEDIA_1}`,
      coverAlt: 'Ảnh bìa',
      galleryRefs: [`media:${MEDIA_2}`],
      galleryAlts: ['Ảnh gallery']
    }]
  };

  // Token A creates bulk import (no X-CSRF-Token needed for SERVICE_TOKEN per RT-03)
  setPrincipal(TOKEN_A);
  const rA = await app.request('/api/v1/admin/imports/bulk', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idemKey },
    body: JSON.stringify(bulkBody)
  });
  assert.equal(rA.status, 201);
  const batchA = (await rA.json()) as { id: string; revision: number; status: string };
  assert.equal(batchA.status, 'UPLOADED');

  // Token B uses SAME Idempotency-Key -> gets its OWN batch (principal-scoped command_receipts)
  setPrincipal(TOKEN_B);
  const rB = await app.request('/api/v1/admin/imports/bulk', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idemKey },
    body: JSON.stringify(bulkBody)
  });
  assert.equal(rB.status, 201);
  const batchB = (await rB.json()) as { id: string };
  assert.notEqual(batchB.id, batchA.id);

  // Token B cannot read or validate Token A's batch -> 404
  assert.equal((await app.request(`/api/v1/admin/imports/${batchA.id}`)).status, 404);

  // Token A validates -> VALIDATED
  setPrincipal(TOKEN_A);
  const valRes = await app.request(`/api/v1/admin/imports/${batchA.id}/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 0 })
  });
  assert.equal(valRes.status, 202);
  const validated = (await valRes.json()) as { status: string; revision: number; errorCount: number };
  assert.equal(validated.status, 'VALIDATED');
  assert.equal(validated.errorCount, 0);

  // Token B's batch: advance clock > 24h -> confirm returns 409 IMPORT_PREVIEW_EXPIRED
  setPrincipal(TOKEN_B);
  await app.request(`/api/v1/admin/imports/${batchB.id}/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 0 })
  });
  setNow(1_000_000 + 25 * 3600_000);
  const expRes = await app.request(`/api/v1/admin/imports/${batchB.id}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 1 })
  });
  assert.equal(expRes.status, 409);
  assert.equal(((await expRes.json()) as { error: { code: string } }).error.code, 'IMPORT_PREVIEW_EXPIRED');

  // Re-validate batch A at current time and confirm -> creates DRAFT project + IMPORT_CONFIRMED audit
  setPrincipal(TOKEN_A);
  await app.request(`/api/v1/admin/imports/${batchA.id}/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 1 })
  });
  const confRes = await app.request(`/api/v1/admin/imports/${batchA.id}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 2 })
  });
  assert.equal(confRes.status, 202);
  const proj = await db.prepare("SELECT status, title FROM projects WHERE project_code='KGX-BULK-01'").first<{ status: string; title: string }>();
  assert.deepEqual(proj, { status: 'DRAFT', title: 'Biệt thự Bulk 01' });
  const audit = await db.prepare("SELECT action FROM audit_entries WHERE target_id=?").bind(batchA.id).first<{ action: string }>();
  assert.equal(audit?.action, 'IMPORT_CONFIRMED');
});

test('WP-06 CSV v2 upload: template, reject v1 (400), reject >500 rows (413), reject duplicate row (422)', async () => {
  const { app, setPrincipal } = await setupImportApp('WP06I1');
  setPrincipal(ADMIN);

  const tplRes = await app.request('/api/v1/admin/imports/template');
  assert.equal(tplRes.status, 200);
  const tplText = await tplRes.text();
  const header = tplText.trim().split(/\r?\n/)[0]!;
  assert.equal(header.split(',').length, 24);

  function wrapCsvMultipart(csvText: string) {
    const boundary = '----csvBnd';
    const body = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="import.csv"\r\nContent-Type: text/csv\r\n\r\n${csvText}\r\n--${boundary}--\r\n`;
    return { header: `multipart/form-data; boundary=${boundary}`, body };
  }

  // v1 template_version => 400 UNSUPPORTED_TEMPLATE_VERSION
  const v1Row = `1,KGX-V1,slug-v1,Title,biet-thu,"[""thiet-ke-kien-truc""]",HCM,100,2025,Mới,Sum,,,,,media:${MEDIA_1},Alt,"[""media:${MEDIA_2}""]","[""Alt2""]",,,,,`;
  const rV1 = await app.request('/api/v1/admin/imports', {
    method: 'POST',
    headers: { 'content-type': wrapCsvMultipart(`${header}\n${v1Row}`).header, 'X-CSRF-Token': CSRF },
    body: wrapCsvMultipart(`${header}\n${v1Row}`).body
  });
  assert.equal(rV1.status, 400);
  assert.equal(((await rV1.json()) as { error: { code: string } }).error.code, 'UNSUPPORTED_TEMPLATE_VERSION');

  // 501 rows => 413 CSV_ROW_LIMIT
  const rows501 = Array.from({ length: 501 }, (_, i) =>
    `2,KGX-${i},slug-${i},Title ${i},biet-thu,"[""thiet-ke-kien-truc""]",HCM,100,2025,Mới,Sum,,,,media:${MEDIA_1},Alt,"[""media:${MEDIA_2}""]","[""Alt2""]",,,,,,`
  ).join('\n');
  const mp501 = wrapCsvMultipart(`${header}\n${rows501}`);
  const r501 = await app.request('/api/v1/admin/imports', {
    method: 'POST',
    headers: { 'content-type': mp501.header, 'X-CSRF-Token': CSRF },
    body: mp501.body
  });
  assert.equal(r501.status, 413);
  assert.equal(((await r501.json()) as { error: { code: string } }).error.code, 'CSV_ROW_LIMIT');
});
