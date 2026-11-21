// WP-03 Security Hardening RED/GREEN: RT-03 principal-split Origin + sessions.csrf_hash enforcement,
// session rotation & 12h absolute cap, Service Token 8-op restriction, and D1-backed P12 rate limiting.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  createAccessJwksVerifier,
  createAuthService,
  createD1RateLimiter,
  createPrincipalResolver,
  createSessionCsrfOriginGuard,
  type AuthConfig,
  type JwkSet,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createAuthHandlers } from '../src/handlers/auth.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const ISSUER = 'https://kgx-team.cloudflareaccess.com';
const AUDIENCE = 'kgx-admin-aud-hardening';
const ORIGIN = 'https://admin.khonggianxanh79.io.vn';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_SUB = 'idp-sub-owner-hardening';
const ADMIN_EMAIL = 'owner@kgx.vn';
const CSRF_SECRET = 'hardening-csrf-hmac-secret-32-bytes-min';
const RL_SECRET = 'hardening-ratelimit-hmac-secret-32-bytes';
const SVC_CLIENT_ID = 'svc-import-client-001';
const SVC_CLIENT_SECRET = 'svc-import-secret-001';

const DB_NAMES = Array.from({ length: 10 }, (_, i) => `WP03H${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());
let dbIdx = 0;

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

async function freshDb(): Promise<SqlDatabase> {
  const db = (await mf.getD1Database(DB_NAMES[dbIdx++]!)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  await db.prepare(
    'INSERT INTO admin_users(id, normalized_email, identity_issuer, identity_subject, active, created_at, updated_at) VALUES(?,?,?,?,1,0,0)'
  ).bind(ADMIN_ID, ADMIN_EMAIL, ISSUER, ADMIN_SUB).run();
  return db;
}

function b64u(bytes: Uint8Array | string): string {
  const buf = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return Buffer.from(buf).toString('base64url');
}

async function generateRsaKeyPair(kid = 'h-k1') {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { privateKey: pair.privateKey, jwk: { ...pubJwk, kid, alg: 'RS256', use: 'sig' } };
}

async function signJwt(privateKey: CryptoKey, payload: Record<string, unknown>, kid = 'h-k1'): Promise<string> {
  const signingInput = `${b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }))}.${b64u(JSON.stringify(payload))}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, new TextEncoder().encode(signingInput))
  );
  return `${signingInput}.${b64u(sig)}`;
}

function extractCookie(res: Response, name: string): string | null {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') ?? ''];
  for (const c of all) {
    const m = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(c);
    if (m) return m[1]!;
  }
  return null;
}

async function setupHardening() {
  const db = await freshDb();
  const key = await generateRsaKeyPair();
  let nowMs = 1_700_100_000_000;
  const clock = { now: () => nowMs };
  const setNow = (ms: number) => { nowMs = ms; };

  const jwks: JwkSet = { keys: [key.jwk] };
  const verifier = createAccessJwksVerifier({
    issuer: ISSUER,
    audience: AUDIENCE,
    jwksUrl: `${ISSUER}/cdn-cgi/access/certs`,
    subjectAllowlist: [ADMIN_SUB],
    serviceTokenSubjects: [SVC_CLIENT_ID],
    clock,
    fetchJwks: async () => new Response(JSON.stringify(jwks), { status: 200 })
  });

  const config: AuthConfig = {
    issuer: ISSUER,
    trustedOrigin: ORIGIN,
    csrfSecret: CSRF_SECRET,
    serviceTokens: [{ id: 'svc-1', clientId: SVC_CLIENT_ID, clientSecret: SVC_CLIENT_SECRET }]
  };

  const authService = createAuthService({ db, clock, ids: { uuid: () => crypto.randomUUID() }, config });
  const principalResolver = createPrincipalResolver({ db, clock, verifier, config });
  const writeGuard = createSessionCsrfOriginGuard({ db, clock, trustedOrigin: ORIGIN });
  const rateLimiter = createD1RateLimiter({ db, clock, secret: RL_SECRET, trustForwardedFor: true });

  const app = createApp({
    logSink: { write: () => {} },
    clock,
    principalResolver,
    writeGuard,
    rateLimiter,
    handlers: {
      ...createAuthHandlers(authService),
      // Probe handlers to assert guard passed vs rejected before handler execution
      createBulkImport: c => c.json({ ok: true, kind: c.get('principal').kind }, 201),
      validateImport: c => c.json({ ok: true, kind: c.get('principal').kind }, 200),
      categories: c => c.json({ items: [] }, 200),
      submitLead: c => c.json({ ok: true }, 201),
      publicMediaMetadata: c => c.json({ ok: true }, 200)
    }
  });

  const makeJwt = (sub = ADMIN_SUB) => {
    const iat = Math.floor(clock.now() / 1000);
    return signJwt(key.privateKey, { iss: ISSUER, aud: [AUDIENCE], sub, iat, nbf: iat, exp: iat + 300 });
  };

  async function loginHuman(existingSid?: string) {
    const jwt = await makeJwt(ADMIN_SUB);
    const csrfRes = await app.request('/api/v1/auth/csrf', {
      headers: { 'Cf-Access-Jwt-Assertion': jwt, ...(existingSid ? { Cookie: `kgx_sid=${existingSid}` } : {}) }
    });
    const { csrfToken } = await csrfRes.json() as { csrfToken: string };
    const preAuth = extractCookie(csrfRes, 'kgx_preauth_csrf')!;
    const cookieHeader = existingSid ? `kgx_sid=${existingSid}; kgx_preauth_csrf=${preAuth}` : `kgx_preauth_csrf=${preAuth}`;
    const loginRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Cf-Access-Jwt-Assertion': jwt,
        'Content-Type': 'application/json',
        Origin: ORIGIN,
        'X-CSRF-Token': csrfToken,
        Cookie: cookieHeader
      },
      body: '{}'
    });
    assert.equal(loginRes.status, 200);
    const admin = await loginRes.json() as { id: string; email: string; csrfToken: string };
    const sid = extractCookie(loginRes, 'kgx_sid')!;
    return { jwt, sid, csrfToken: admin.csrfToken };
  }

  return { db, app, clock, setNow, makeJwt, loginHuman };
}

test('RT-03: HUMAN_ADMIN write (createBulkImport) enforces Origin + sessions.csrf_hash; SERVICE_TOKEN bypasses CSRF/Origin on 8 import ops', async () => {
  const { app, loginHuman, makeJwt } = await setupHardening();
  const { jwt, sid, csrfToken } = await loginHuman();

  const bulkBody = JSON.stringify({
    templateVersion: 2,
    rows: [{
      projectCode: 'P-100',
      slug: 'nha-pho-100',
      title: 'Nhà phố 100',
      category: 'nha-pho',
      services: ['thiet-ke-kien-truc'],
      summary: 'Tóm tắt công trình',
      coverRef: '33333333-3333-4333-8333-333333333333',
      coverAlt: 'Ảnh bìa nhà phố 100',
      galleryRefs: ['33333333-3333-4333-8333-333333333333'],
      galleryAlts: ['Ảnh thư viện nhà phố 100']
    }]
  });
  const idem = '44444444-4444-4444-8444-444444444444';

  // HUMAN_ADMIN missing Origin -> 403 ORIGIN_FORBIDDEN
  const noOrigin = await app.request('/api/v1/admin/imports/bulk', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      'Idempotency-Key': idem,
      'X-CSRF-Token': csrfToken,
      Cookie: `kgx_sid=${sid}`
    },
    body: bulkBody
  });
  assert.equal(noOrigin.status, 403);
  assert.equal((await noOrigin.json() as { error: { code: string } }).error.code, 'ORIGIN_FORBIDDEN');

  // HUMAN_ADMIN wrong X-CSRF-Token (valid syntax 43 chars, wrong hash) -> 403 CSRF_INVALID
  const wrongCsrf = await app.request('/api/v1/admin/imports/bulk', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      'Idempotency-Key': idem,
      Origin: ORIGIN,
      'X-CSRF-Token': 'z'.repeat(43),
      Cookie: `kgx_sid=${sid}`
    },
    body: bulkBody
  });
  assert.equal(wrongCsrf.status, 403);
  assert.equal((await wrongCsrf.json() as { error: { code: string } }).error.code, 'CSRF_INVALID');

  // HUMAN_ADMIN valid Origin + valid X-CSRF-Token -> passes guard to handler (201)
  const okHuman = await app.request('/api/v1/admin/imports/bulk', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      'Idempotency-Key': idem,
      Origin: ORIGIN,
      'X-CSRF-Token': csrfToken,
      Cookie: `kgx_sid=${sid}`
    },
    body: bulkBody
  });
  assert.equal(okHuman.status, 201);

  // SERVICE_TOKEN calling validateImport without Origin or X-CSRF-Token -> passes guard (200)
  const svcJwt = await makeJwt(SVC_CLIENT_ID);
  const okSvc = await app.request('/api/v1/admin/imports/55555555-5555-4555-8555-555555555555/validate', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': svcJwt,
      'CF-Access-Client-Id': SVC_CLIENT_ID,
      'CF-Access-Client-Secret': SVC_CLIENT_SECRET,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ expectedRevision: 0 })
  });
  assert.equal(okSvc.status, 200);
});

test('WP-03 session rotation revokes previous session atomically and enforces 12h absolute cap', async () => {
  const { db, app, loginHuman, setNow, makeJwt } = await setupHardening();
  const first = await loginHuman();
  const second = await loginHuman(first.sid);
  assert.notEqual(second.sid, first.sid);

  // Previous session MUST be revoked immediately upon rotation
  const oldMe = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': second.jwt, Cookie: `kgx_sid=${first.sid}` }
  });
  assert.equal(oldMe.status, 401);

  const newMe = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': second.jwt, Cookie: `kgx_sid=${second.sid}` }
  });
  assert.equal(newMe.status, 200);

  // Audit records ADMIN_SESSION_REVOKED for the rotated-out session
  const revAudit = await db.prepare("SELECT action FROM audit_entries WHERE action='ADMIN_SESSION_REVOKED'").first<{ action: string }>();
  assert.equal(revAudit?.action, 'ADMIN_SESSION_REVOKED');

  // Advance clock past 12h absolute cap -> rejected even with fresh JWT
  setNow(1_700_100_000_000 + 12 * 3600_000 + 1);
  const freshJwt = await makeJwt(ADMIN_SUB);
  const absExpired = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': freshJwt, Cookie: `kgx_sid=${second.sid}` }
  });
  assert.equal(absExpired.status, 401);
});

test('P12 D1 rate limiting: enforces 3/10m lead, 10/10s content burst, excludes /media/*, never stores raw IP', async () => {
  const { db, app } = await setupHardening();
  const clientIp = '203.0.113.77';

  // 1. Public content burst: 10 allowed in 10s, 11th -> 429 RATE_LIMITED + Retry-After
  for (let i = 0; i < 10; i++) {
    const r = await app.request('/api/v1/public/categories', { headers: { 'CF-Connecting-IP': clientIp } });
    assert.equal(r.status, 200, `content request #${i + 1} should pass`);
  }
  const burstBlocked = await app.request('/api/v1/public/categories', { headers: { 'CF-Connecting-IP': clientIp } });
  assert.equal(burstBlocked.status, 429);
  assert.equal((await burstBlocked.json() as { error: { code: string } }).error.code, 'RATE_LIMITED');
  assert.ok(Number(burstBlocked.headers.get('Retry-After')) >= 1);

  // 2. Public lead: 3 allowed in 10m, 4th -> 429 RATE_LIMITED (independent from content bucket)
  const leadPayload = JSON.stringify({
    name: 'Nguyen Van A',
    phone: '0912345678',
    message: 'Can tu van thiet ke nha pho'
  });
  for (let i = 0; i < 3; i++) {
    const r = await app.request('/api/v1/public/leads', {
      method: 'POST',
      headers: {
        'CF-Connecting-IP': clientIp,
        'Content-Type': 'application/json',
        'Idempotency-Key': `66666666-6666-4666-8666-66666666666${i}`
      },
      body: leadPayload
    });
    assert.equal(r.status, 201, `lead #${i + 1} should pass`);
  }
  const leadBlocked = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: {
      'CF-Connecting-IP': clientIp,
      'Content-Type': 'application/json',
      'Idempotency-Key': '66666666-6666-4666-8666-666666666669'
    },
    body: leadPayload
  });
  assert.equal(leadBlocked.status, 429);

  // 3. /media/* MUST NOT be counted in D1 P12 buckets (TDD §E.9 / §E.11)
  for (let i = 0; i < 12; i++) {
    const r = await app.request('/media/77777777-7777-4777-8777-777777777777', {
      headers: { 'CF-Connecting-IP': clientIp }
    });
    assert.equal(r.status, 200);
  }

  // 4. Privacy: raw IP MUST NEVER appear in rate_limit_windows
  const rows = (await db.prepare('SELECT bucket_key FROM rate_limit_windows').all<{ bucket_key: string }>()).results;
  assert.ok(rows.length > 0);
  for (const row of rows) {
    assert.ok(!row.bucket_key.includes(clientIp), 'raw IP must not be stored in D1');
  }
});
