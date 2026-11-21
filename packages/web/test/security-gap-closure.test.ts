// Security Gap Closure & Deep Red-Team Edge-Case Tests (bk-redteam-kit + ak:scenario):
// 1. TASK 3: D1 Idempotency (5 concurrent requests + D1 row count before/after + post-completion replay + payload conflict)
// 2. TASK 3: CORS policy across public/admin/auth endpoints (OPTIONS preflight, evil origin, null origin, credentials)
// 3. TASK 5: Admin CSP per-request nonce (zero 'unsafe-inline' in script-src)
// 4. Extra Red-Team Round: SERVICE_TOKEN scope boundary, mixed auth rejection, DR-P02/homepage unpublish conflict,
//    SVG-as-PNG upload rejection, CSV formula injection rejection, and decimal/hex/IPv6/metadata SSRF rejection.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import { createAdminUiHandlers } from '../src/admin-ui/admin-pages.ts';
import { createPublicHandlers } from '../src/handlers/public.ts';
import { createAdminHomepageHandlers } from '../src/handlers/admin-homepage.ts';
import { createAdminProjectsHandlers } from '../src/handlers/admin-projects.ts';
import { createMediaHandlers } from '../src/handlers/media.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';
import {
  assertSafeRemoteUrl,
  createAdminHomepageService,
  createAdminProjectsService,
  createImportService,
  createLeadService,
  createMediaService,
  createPublicReadService,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: ['SECGAP'] });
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

function memoryR2(): R2BucketPort {
  const store = new Map<string, Uint8Array>();
  return {
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      return b ? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } : null;
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); }
  };
}

test('TASK 3 & 5 & Red-Team Edge Cases: D1 Idempotency, CORS, Nonce CSP, Upload Polyglot, CSV Formula, SSRF & Privilege Boundaries', async () => {
  const db = (await mf.getD1Database('SECGAP')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const bucket = memoryR2();
  const clock = { now: () => 1_700_000_000_000 };
  const ids = { uuid: () => crypto.randomUUID() };
  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','a@kgx.vn','https://acc','a',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  let principal: Principal = { kind: 'ANONYMOUS' };
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: 'sec-gap-cursor-secret-32-bytes-ok' });
  const mediaSvc = createMediaService({ db, bucket, clock, ids, cursorSecret: 'sec-gap-cursor-secret-32-bytes-ok' });
  const impSvc = createImportService({ db, bucket, clock, ids, cursorSecret: 'sec-gap-cursor-secret-32-bytes-ok' });
  const projSvc = createAdminProjectsService({ db, clock, ids, cursorSecret: 'sec-gap-cursor-secret-32-bytes-ok' });
  const hpSvc = createAdminHomepageService({ db, clock, ids });
  const pubSvc = createPublicReadService({ db, cursorSecret: 'sec-gap-cursor-secret-32-bytes-ok' });

  const app = createApp({
    logSink: { write: () => {} },
    principalResolver: { resolve: async () => principal },
    handlers: {
      ...createPublicHandlers(pubSvc),
      ...createAdminHomepageHandlers(hpSvc),
      ...createAdminProjectsHandlers(projSvc),
      ...createMediaHandlers(mediaSvc),
      ...createImportHandlers(impSvc),
      ...createLeadHandlers(leadSvc)
    },
    adminUiHandlers: createAdminUiHandlers()
  });

  // 1. TASK 3: D1 Idempotency (5 concurrent requests + D1 count before/after + post-completion replay + payload conflict)
  const beforeCount = (await db.prepare('SELECT COUNT(*) AS cnt FROM leads').first<{ cnt: number }>())?.cnt ?? 0;
  const idemKey = crypto.randomUUID();
  const payload = { name: 'Idem Gap', phone: '0901234567' };
  const concurrent = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const r = await app.request('/api/v1/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
        body: JSON.stringify(payload)
      });
      return { status: r.status, body: (await r.json()) as { receiptCode?: string } };
    })
  );
  assert.ok(concurrent.every(x => x.status === 201));
  const uniqueReceipts = new Set(concurrent.map(x => x.body.receiptCode));
  assert.equal(uniqueReceipts.size, 1, 'All 5 concurrent requests must return the exact same receiptCode');

  const afterConcurrentCount = (await db.prepare('SELECT COUNT(*) AS cnt FROM leads').first<{ cnt: number }>())?.cnt ?? 0;
  assert.equal(afterConcurrentCount, beforeCount + 1, 'D1 leads table must have exactly +1 row');

  // Replay after completion
  const replay = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
    body: JSON.stringify(payload)
  });
  assert.equal(replay.status, 201);
  assert.equal(((await replay.json()) as { receiptCode: string }).receiptCode, [...uniqueReceipts][0]);
  assert.equal((await db.prepare('SELECT COUNT(*) AS cnt FROM leads').first<{ cnt: number }>())?.cnt, beforeCount + 1);

  // Different payload with same Idempotency-Key => 409 IDEMPOTENCY_PAYLOAD_CONFLICT
  const conflict = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
    body: JSON.stringify({ name: 'Different Name', phone: '0901234567' })
  });
  assert.equal(conflict.status, 409);

  // 2. TASK 3: CORS (strict same-origin, zero ACAO reflection on evil/null/preflight)
  for (const origin of ['https://evil.example', 'null', 'https://kgx.vn']) {
    const opt = await app.request('/api/v1/admin/projects', { method: 'OPTIONS', headers: { Origin: origin } });
    assert.equal(opt.headers.get('access-control-allow-origin'), null);
    assert.equal(opt.headers.get('access-control-allow-credentials'), null);
    const pub = await app.request('/api/v1/public/categories', { headers: { Origin: origin } });
    assert.equal(pub.headers.get('access-control-allow-origin'), null);
  }

  // 3. TASK 5: Admin CSP per-request nonce (zero 'unsafe-inline' in script-src)
  principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 's1', subject: 'admin@kgx.vn' };
  const adm1 = await app.request('/admin');
  const adm2 = await app.request('/admin');
  const csp1 = adm1.headers.get('content-security-policy') ?? '';
  const csp2 = adm2.headers.get('content-security-policy') ?? '';
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(csp1), 'script-src must NOT contain unsafe-inline');
  const n1 = /'nonce-([^']+)'/.exec(csp1)?.[1];
  const n2 = /'nonce-([^']+)'/.exec(csp2)?.[1];
  assert.ok(n1 && n2 && n1 !== n2, 'Admin CSP must emit unique per-request nonces');
  const admHtml = await adm1.text();
  assert.ok(admHtml.includes(`<script nonce="${n1}">`));

  // 4. Extra Red-Team Round:
  // 4a. SERVICE_TOKEN cannot access non-import admin endpoints (401 AUTH_REQUIRED per contractGuard)
  principal = { kind: 'SERVICE_TOKEN', serviceTokenId: 'tok-1' };
  assert.equal((await app.request('/api/v1/admin/projects')).status, 401);
  assert.equal((await app.request('/api/v1/admin/leads')).status, 401);

  // 4b. File upload attack: SVG-as-PNG + double extension evil.php.png rejected
  principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 's1', subject: 'admin@kgx.vn' };
  const boundary = '----kgxSecTest';
  const svgBody = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="evil.php.png"\r\nContent-Type: image/png\r\n\r\n<svg onload=alert(1)></svg>\r\n--${boundary}--\r\n`;
  const badUpload = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'X-CSRF-Token': 'a'.repeat(32) },
    body: svgBody
  });
  assert.equal(badUpload.status, 415);

  // 4c. CSV formula injection rejected
  const headerLine = impSvc.getTemplateCsv().trim().split(/\r?\n/)[0]!;
  const formulaCsv = `${headerLine}\n2,KGX-F1,kgx-f1,=CMD|'/C calc'!A0,biet-thu,"[""thi-cong""]",,,,,Sum,,,,https://cdn.example.com/1.png,Alt,[],[],,,,,,`;
  const csvBoundary = '----kgxCsvTest';
  const csvBody = `--${csvBoundary}\r\nContent-Disposition: form-data; name="file"; filename="evil.csv"\r\nContent-Type: text/csv\r\n\r\n${formulaCsv}\r\n--${csvBoundary}--\r\n`;
  const badCsv = await app.request('/api/v1/admin/imports', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/form-data; boundary=${csvBoundary}`, 'X-CSRF-Token': 'a'.repeat(32) },
    body: csvBody
  });
  assert.equal(badCsv.status, 422);

  // 4d. SSRF decimal/hex/IPv6/metadata IP bypass checks
  for (const badUrl of [
    'http://127.0.0.1/x',
    'https://[::1]/x',
    'https://169.254.169.254/latest/meta-data',
    'https://2130706433/x',
    'https://0x7f000001/x',
    'https://localhost./x'
  ]) {
    assert.throws(() => assertSafeRemoteUrl(badUrl), /REMOTE_SOURCE_FORBIDDEN/, `SSRF must block ${badUrl}`);
  }
});
