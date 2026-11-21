import test from 'node:test';
import assert from 'node:assert/strict';
import type { Principal } from '../../core-ts/src/index.ts';
import { AppError, InfrastructureError } from '../../core-ts/src/index.ts';
import { createApp } from '../src/app.ts';

// Test-only principal resolver (lives in test/, never imported by src/ — real Access/session resolver is WP-03).
const P: Record<string, Principal> = {
  anon: { kind: 'ANONYMOUS' },
  access: { kind: 'ACCESS_IDENTITY', subject: 'owner-subject' },
  admin: { kind: 'HUMAN_ADMIN', adminId: 'a1', sessionId: 's1' },
  token: { kind: 'SERVICE_TOKEN', serviceTokenId: 't1' }
};
const logs: string[] = [];
const app = createApp({
  logSink: { write: (l: string) => logs.push(l) },
  principalResolver: { resolve: async (req: Request) => P[req.headers.get('x-test-principal') ?? 'anon'] ?? P.anon! },
  handlers: {
    listPublicProjects: () => { throw new Error("SELECT * FROM leads WHERE phone='0912345678'"); },
    categories: () => { throw new InfrastructureError('DB_FOREIGN_KEY', { cause: new Error('D1_ERROR: FOREIGN KEY constraint failed: INSERT INTO audit_entries -- 0912345678') }); },
    homepage: () => { throw new AppError('DATABASE_BUSY'); }
  }
});

const ID = '11111111-1111-4111-8111-111111111111';
const CSRF = 'c'.repeat(40);
const json = (o: unknown) => JSON.stringify(o);
async function call(method: string, url: string, opt: { who?: string; headers?: Record<string, string>; body?: string } = {}) {
  const headers: Record<string, string> = { 'x-test-principal': opt.who ?? 'anon', ...(opt.headers ?? {}) };
  if (opt.body !== undefined && !Object.keys(headers).some(h => h.toLowerCase() === 'content-type')) headers['content-type'] = 'application/json';
  const res = await app.request(url, { method, headers, ...(opt.body !== undefined ? { body: opt.body } : {}) });
  const text = await res.text();
  return { status: res.status, res, text, body: text ? JSON.parse(text) : null };
}

const lead = { name: 'Khách', phone: '0912345678' };

test('submitLead: extra property => 422 VALIDATION_FAILED with JSON-pointer fieldErrors (additionalProperties:false)', async () => {
  const r = await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': ID }, body: json({ ...lead, extra: 1 }) });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'VALIDATION_FAILED');
  assert.ok(r.body.error.fieldErrors.some((f: { path: string }) => f.path === '/'));
  assert.ok(!r.text.includes('extra'), 'unknown property names must not be echoed');
  assert.ok(!r.text.includes('0912345678'), 'validation error must not echo PII');
});

test('submitLead: malformed JSON => 400 MALFORMED_JSON', async () => {
  const r = await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': ID }, body: '{"name":' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'MALFORMED_JSON');
});

test('submitLead: missing/invalid Idempotency-Key => 422; wrong content-type => 415', async () => {
  assert.equal((await call('POST', '/api/v1/public/leads', { body: json(lead) })).status, 422);
  assert.equal((await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': 'nope' }, body: json(lead) })).status, 422);
  const r = await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': ID, 'content-type': 'text/plain' }, body: json(lead) });
  assert.equal(r.status, 415);
  assert.equal(r.body.error.code, 'UNSUPPORTED_MEDIA_TYPE');
});

test('submitLead: valid request passes the contract guard (handler not implemented yet => 501)', async () => {
  const r = await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': ID }, body: json(lead) });
  assert.equal(r.status, 501);
  assert.equal(r.body.error.code, 'NOT_IMPLEMENTED');
});

test('admin operations are fail-closed for ANONYMOUS => 401 AUTH_REQUIRED', async () => {
  assert.equal((await call('GET', '/api/v1/admin/leads')).body.error.code, 'AUTH_REQUIRED');
  assert.equal((await call('GET', '/api/v1/admin/leads')).status, 401);
  assert.equal((await call('GET', `/admin/projects/${ID}/preview`)).status, 401);
});

test('RT-03: SERVICE_TOKEN may call validate/confirm/retry WITHOUT X-CSRF-Token', async () => {
  for (const [p, b] of [['validate', { expectedRevision: 0 }], ['confirm', { expectedRevision: 0 }]] as const) {
    const r = await call('POST', `/api/v1/admin/imports/${ID}/${p}`, { who: 'token', body: json(b) });
    assert.equal(r.status, 501, `${p}: ${r.text}`);
  }
  const retry = await call('POST', `/api/v1/admin/imports/${ID}/retry`, { who: 'token', body: json({}) });
  assert.notEqual(retry.status, 403);
});

test('RT-03: HUMAN_ADMIN (kgx_sid) write without/short X-CSRF-Token => 403 CSRF_INVALID', async () => {
  const noCsrf = await call('POST', `/api/v1/admin/imports/${ID}/validate`, { who: 'admin', body: json({ expectedRevision: 0 }) });
  assert.equal(noCsrf.status, 403);
  assert.equal(noCsrf.body.error.code, 'CSRF_INVALID');
  const short = await call('POST', `/api/v1/admin/imports/${ID}/validate`, { who: 'admin', headers: { 'X-CSRF-Token': 'short' }, body: json({ expectedRevision: 0 }) });
  assert.equal(short.status, 403);
  const ok = await call('POST', `/api/v1/admin/imports/${ID}/validate`, { who: 'admin', headers: { 'X-CSRF-Token': CSRF }, body: json({ expectedRevision: 0 }) });
  assert.equal(ok.status, 501);
});

test('RT-03: createBulkImport requires X-CSRF-Token for HUMAN_ADMIN even though OpenAPI omits Csrf; not for SERVICE_TOKEN', async () => {
  const admin = await call('POST', '/api/v1/admin/imports/bulk', { who: 'admin', headers: { 'Idempotency-Key': ID }, body: json({}) });
  assert.equal(admin.status, 403);
  assert.equal(admin.body.error.code, 'CSRF_INVALID');
  const token = await call('POST', '/api/v1/admin/imports/bulk', { who: 'token', headers: { 'Idempotency-Key': ID }, body: json({}) });
  assert.equal(token.status, 422, 'service token reaches body validation (no CSRF block)');
});

test('login (pre-auth ACCESS_IDENTITY) requires X-CSRF-Token', async () => {
  assert.equal((await call('POST', '/api/v1/auth/login', { who: 'access', body: json({}) })).status, 403);
  assert.equal((await call('POST', '/api/v1/auth/login', { who: 'access', headers: { 'X-CSRF-Token': CSRF }, body: json({}) })).status, 501);
});

test('SERVICE_TOKEN outside the 8 import operations => 401 AUTH_REQUIRED (incl. uploadImport, createProject)', async () => {
  assert.equal((await call('POST', '/api/v1/admin/projects', { who: 'token', headers: { 'Idempotency-Key': ID }, body: json({}) })).status, 401);
  assert.equal((await call('POST', '/api/v1/admin/imports', { who: 'token', headers: { 'content-type': 'multipart/form-data; boundary=x' }, body: '--x--' })).status, 401);
  assert.equal((await call('GET', '/api/v1/admin/leads', { who: 'token' })).status, 401);
});

test('static route /imports/template wins over /imports/{id}', async () => {
  const r = await call('GET', '/api/v1/admin/imports/template', { who: 'token' });
  assert.equal(r.status, 501);
});

test('invalid path param => 404 NOT_FOUND (no enumeration); invalid query => 422', async () => {
  assert.equal((await call('GET', '/api/v1/admin/leads/not-a-uuid', { who: 'admin' })).status, 404);
  assert.equal((await call('GET', `/media/${ID}/w9999`)).status, 404);
  assert.equal((await call('GET', '/api/v1/public/projects?limit=1000')).status, 422);
  assert.equal((await call('GET', '/api/v1/public/projects?unknown=1')).status, 422);
});

test('unexpected handler error => 500 INTERNAL_ERROR, no SQL/PII in response or logs; no-store + requestId', async () => {
  logs.length = 0;
  const r = await call('GET', '/api/v1/public/projects');
  assert.equal(r.status, 500);
  assert.equal(r.body.error.code, 'INTERNAL_ERROR');
  assert.match(r.body.error.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(r.res.headers.get('cache-control'), 'no-store');
  for (const t of [r.text, logs.join('\n')]) assert.doesNotMatch(t, /SELECT|0912345678|leads WHERE/);
  assert.ok(logs.some(l => JSON.parse(l).code === 'INTERNAL_ERROR'));
});

// ---------------- D-3: JSON request body size cap (413 PAYLOAD_TOO_LARGE, TDD §C.3) ----------------
import { JSON_BODY_LIMIT_BYTES } from '../src/middleware/contract-guard.ts';

test('D-3: JSON body above the cap => 413 PAYLOAD_TOO_LARGE (Content-Length present)', async () => {
  const big = JSON.stringify({ name: 'K', phone: '0912345678', message: 'x'.repeat(JSON_BODY_LIMIT_BYTES) });
  const r = await call('POST', '/api/v1/public/leads', { headers: { 'Idempotency-Key': ID }, body: big });
  assert.equal(r.status, 413);
  assert.equal(r.body.error.code, 'PAYLOAD_TOO_LARGE');
});

test('D-3: streamed JSON body without Content-Length is counted and cut at the cap => 413', async () => {
  const chunk = new TextEncoder().encode('x'.repeat(1 << 20));
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (sent > JSON_BODY_LIMIT_BYTES + chunk.length) return ctrl.close();
      sent += chunk.length;
      ctrl.enqueue(chunk);
    }
  });
  const res = await app.request('/api/v1/public/leads', {
    method: 'POST', body: stream, duplex: 'half',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': ID, 'x-test-principal': 'anon' }
  } as RequestInit);
  assert.equal(res.status, 413);
  assert.ok(sent <= JSON_BODY_LIMIT_BYTES + 2 * chunk.length, 'reader stops shortly after the cap');
});

test('D-3: lying Content-Length smaller than actual body is still enforced by byte counting', async () => {
  const big = 'x'.repeat(JSON_BODY_LIMIT_BYTES + 10);
  const req = new Request('http://local/api/v1/public/leads', {
    method: 'POST', body: big,
    headers: { 'content-type': 'application/json', 'Idempotency-Key': ID, 'content-length': '10' }
  });
  const res = await app.fetch(req);
  assert.ok([400, 413].includes(res.status), `got ${res.status}`);
  assert.notEqual(res.status, 501);
});

test('DB infrastructure error => 500 INTERNAL_ERROR to client, only diagnostic code DB_FOREIGN_KEY in logs (no SQL/table/PII)', async () => {
  logs.length = 0;
  const r = await call('GET', '/api/v1/public/categories');
  assert.equal(r.status, 500);
  assert.equal(r.body.error.code, 'INTERNAL_ERROR');
  for (const t of [r.text, logs.join('\n')]) assert.doesNotMatch(t, /INSERT|audit_entries|FOREIGN KEY constraint|0912345678|D1_ERROR/);
  assert.ok(logs.some(l => JSON.parse(l).code === 'DB_FOREIGN_KEY'));
});

test('transient DB pressure => 503 DATABASE_BUSY (contract code)', async () => {
  const r = await call('GET', '/api/v1/public/homepage');
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, 'DATABASE_BUSY');
});
