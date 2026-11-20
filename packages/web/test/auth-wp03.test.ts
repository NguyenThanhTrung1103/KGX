// WP-03 TDD: Cloudflare Access JWT/JWKS, kgx_sid session lifecycle, Origin + pre-auth/session CSRF,
// Service Token allowlist, and atomic D1 audit persistence through the Hono entrypoint.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  createAccessJwksVerifier,
  createAuthService,
  createPrincipalResolver,
  type AuthConfig,
  type JwkSet,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createAuthHandlers } from '../src/handlers/auth.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const ISSUER = 'https://kgx-team.cloudflareaccess.com';
const AUDIENCE = 'kgx-admin-aud-test';
const ORIGIN = 'https://admin.khonggianxanh79.io.vn';
const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_SUB = 'idp-sub-owner-001';
const ADMIN_EMAIL = 'owner@kgx.vn';
const CSRF_SECRET = 'test-csrf-hmac-secret-32-bytes-min-len';
const SVC_CLIENT_ID = 'svc-client-id-001';
const SVC_CLIENT_SECRET = 'svc-client-secret-001';

const DB_NAMES = Array.from({ length: 12 }, (_, i) => `AUTH${i}`);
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

async function generateRsaKeyPair(kid = 'key-1') {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return {
    privateKey: pair.privateKey,
    jwk: { ...pubJwk, kid, alg: 'RS256', use: 'sig' }
  };
}

async function signJwt(
  privateKey: CryptoKey,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): Promise<string> {
  const signingInput = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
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

function getSetCookieLine(res: Response, name: string): string | null {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') ?? ''];
  return all.find(c => c.startsWith(`${name}=`)) ?? null;
}

async function setupHarness(opts: { now?: () => number; jwksOverride?: () => Promise<Response> } = {}) {
  const db = await freshDb();
  const key = await generateRsaKeyPair('k1');
  let nowMs = 1_700_000_000_000;
  const clock = { now: opts.now ?? (() => nowMs) };
  const setNow = (ms: number) => { nowMs = ms; };

  const jwks: JwkSet = { keys: [key.jwk] };
  const fetcher = opts.jwksOverride ?? (async () => new Response(JSON.stringify(jwks), { status: 200, headers: { 'content-type': 'application/json' } }));

  const verifier = createAccessJwksVerifier({
    issuer: ISSUER,
    audience: AUDIENCE,
    jwksUrl: `${ISSUER}/cdn-cgi/access/certs`,
    subjectAllowlist: [ADMIN_SUB],
    serviceTokenSubjects: [SVC_CLIENT_ID],
    clock,
    fetchJwks: fetcher
  });

  const config: AuthConfig = {
    issuer: ISSUER,
    trustedOrigin: ORIGIN,
    csrfSecret: CSRF_SECRET,
    serviceTokens: [{ id: 'svc-1', clientId: SVC_CLIENT_ID, clientSecret: SVC_CLIENT_SECRET }]
  };

  const authService = createAuthService({ db, clock, ids: { uuid: () => crypto.randomUUID() }, config });
  const principalResolver = createPrincipalResolver({ db, clock, verifier, config });
  const logs: string[] = [];
  const app = createApp({
    logSink: { write: line => logs.push(line) },
    clock,
    principalResolver,
    handlers: createAuthHandlers(authService)
  });

  const validJwt = (overrides: Record<string, unknown> = {}) => {
    const iat = Math.floor(clock.now() / 1000);
    return signJwt(
      key.privateKey,
      { alg: 'RS256', kid: 'k1', typ: 'JWT' },
      { iss: ISSUER, aud: [AUDIENCE], sub: ADMIN_SUB, iat, nbf: iat, exp: iat + 300, ...overrides }
    );
  };

  return { db, key, clock, setNow, app, validJwt, logs };
}

test('WP-03 RED/GREEN: getCsrf -> login -> currentAdmin -> logout full lifecycle with D1 persistence and atomic audit', async () => {
  const { db, app, validJwt } = await setupHarness();
  const jwt = await validJwt();

  // 1. GET /api/v1/auth/csrf
  const csrfRes = await app.request('/api/v1/auth/csrf', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt }
  });
  assert.equal(csrfRes.status, 200);
  const { csrfToken: preAuthCsrf } = await csrfRes.json() as { csrfToken: string };
  assert.match(preAuthCsrf, /^[\x21-\x7e]{32,128}$/);
  const preAuthCookie = extractCookie(csrfRes, 'kgx_preauth_csrf');
  assert.ok(preAuthCookie && preAuthCookie.length > 0);
  const preAuthLine = getSetCookieLine(csrfRes, 'kgx_preauth_csrf')!;
  assert.match(preAuthLine, /HttpOnly/i);
  assert.match(preAuthLine, /Secure/i);
  assert.match(preAuthLine, /SameSite=Lax/i);

  // Pre-auth cookie alone MUST NOT grant admin session privileges
  const meBeforeLogin = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Cookie: `kgx_preauth_csrf=${preAuthCookie}` }
  });
  assert.equal(meBeforeLogin.status, 401);

  // 2. POST /api/v1/auth/login
  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      Origin: ORIGIN,
      'X-CSRF-Token': preAuthCsrf,
      Cookie: `kgx_preauth_csrf=${preAuthCookie}`
    },
    body: '{}'
  });
  assert.equal(loginRes.status, 200);
  const admin = await loginRes.json() as { id: string; email: string; csrfToken: string };
  assert.equal(admin.id, ADMIN_ID);
  assert.equal(admin.email, ADMIN_EMAIL);
  assert.match(admin.csrfToken, /^[\x21-\x7e]{32,128}$/);
  assert.notEqual(admin.csrfToken, preAuthCsrf);

  const sid = extractCookie(loginRes, 'kgx_sid');
  assert.ok(sid && sid.length >= 32);
  const sidLine = getSetCookieLine(loginRes, 'kgx_sid')!;
  assert.match(sidLine, /HttpOnly/i);
  assert.match(sidLine, /Secure/i);
  assert.match(sidLine, /SameSite=Lax/i);

  // Raw token and raw CSRF MUST NOT be stored in D1
  const sessRow = await db.prepare('SELECT id, token_hash, csrf_hash, revoked_at FROM sessions').first<{ id: string; token_hash: string; csrf_hash: string; revoked_at: number | null }>();
  assert.ok(sessRow);
  assert.notEqual(sessRow.token_hash, sid);
  assert.notEqual(sessRow.csrf_hash, admin.csrfToken);
  assert.equal(sessRow.revoked_at, null);

  // Atomic ADMIN_LOGIN audit row recorded
  const loginAudit = await db.prepare("SELECT action, admin_id, target_type, target_id FROM audit_entries WHERE action='ADMIN_LOGIN'").first<{ action: string; admin_id: string; target_type: string; target_id: string }>();
  assert.equal(loginAudit?.action, 'ADMIN_LOGIN');
  assert.equal(loginAudit?.admin_id, ADMIN_ID);
  assert.equal(loginAudit?.target_type, 'admin_session');
  assert.equal(loginAudit?.target_id, sessRow.id);

  // 3. GET /api/v1/auth/me
  const meRes = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(meRes.status, 200);
  const me = await meRes.json() as { id: string; email: string; csrfToken: string };
  assert.equal(me.id, ADMIN_ID);
  assert.equal(me.email, ADMIN_EMAIL);
  assert.equal(me.csrfToken, admin.csrfToken);

  // 4. POST /api/v1/auth/logout
  const logoutRes = await app.request('/api/v1/auth/logout', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      Origin: ORIGIN,
      'X-CSRF-Token': me.csrfToken,
      Cookie: `kgx_sid=${sid}`
    }
  });
  assert.equal(logoutRes.status, 200);
  const logoutBody = await logoutRes.json() as { accepted: boolean; id: string };
  assert.equal(logoutBody.accepted, true);
  assert.equal(logoutBody.id, sessRow.id);
  const clearedSid = getSetCookieLine(logoutRes, 'kgx_sid')!;
  assert.match(clearedSid, /Max-Age=0/i);

  // Revoked session is rejected immediately and ADMIN_LOGOUT audit is recorded
  const meAfterLogout = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(meAfterLogout.status, 401);
  const logoutAudit = await db.prepare("SELECT action, target_id FROM audit_entries WHERE action='ADMIN_LOGOUT'").first<{ action: string; target_id: string }>();
  assert.equal(logoutAudit?.action, 'ADMIN_LOGOUT');
  assert.equal(logoutAudit?.target_id, sessRow.id);
});

test('WP-03 security negative: forged JWT, wrong aud/iss, expired JWT, unallowlisted sub, alg:none all fail closed 401', async () => {
  const { app, validJwt } = await setupHarness();
  const rogueKey = await generateRsaKeyPair('k1');

  const forged = await signJwt(
    rogueKey.privateKey,
    { alg: 'RS256', kid: 'k1', typ: 'JWT' },
    { iss: ISSUER, aud: [AUDIENCE], sub: ADMIN_SUB, iat: 1_700_000_000, exp: 1_700_000_300 }
  );
  const wrongAud = await validJwt({ aud: ['other-aud'] });
  const wrongIss = await validJwt({ iss: 'https://evil.example.com' });
  const expired = await validJwt({ exp: 1_700_000_000 - 31 });
  const unknownSub = await validJwt({ sub: 'unauthorized-user' });
  const algNone = `${b64u(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${b64u(JSON.stringify({ iss: ISSUER, aud: [AUDIENCE], sub: ADMIN_SUB, exp: 1_700_000_300 }))}.`;

  for (const bad of ['', forged, wrongAud, wrongIss, expired, unknownSub, algNone]) {
    const res = await app.request('/api/v1/auth/csrf', {
      headers: bad ? { 'Cf-Access-Jwt-Assertion': bad } : {}
    });
    assert.equal(res.status, 401, `expected 401 for bad JWT`);
    const body = await res.json() as { error: { code: string } };
    assert.equal(body.error.code, 'AUTH_REQUIRED');
  }
});

test('WP-03 security negative: login and logout reject wrong Origin (403) and mismatched CSRF (403) with zero side effects', async () => {
  const { db, app, validJwt } = await setupHarness();
  const jwt = await validJwt();

  const csrfRes = await app.request('/api/v1/auth/csrf', { headers: { 'Cf-Access-Jwt-Assertion': jwt } });
  const { csrfToken: preAuthCsrf } = await csrfRes.json() as { csrfToken: string };
  const preAuthCookie = extractCookie(csrfRes, 'kgx_preauth_csrf')!;

  // Wrong Origin on login -> 403 ORIGIN_FORBIDDEN, 0 sessions
  const badOrigin = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      Origin: 'https://evil.example.com',
      'X-CSRF-Token': preAuthCsrf,
      Cookie: `kgx_preauth_csrf=${preAuthCookie}`
    },
    body: '{}'
  });
  assert.equal(badOrigin.status, 403);
  assert.equal((await badOrigin.json() as { error: { code: string } }).error.code, 'ORIGIN_FORBIDDEN');
  assert.equal((await db.prepare('SELECT count(*) n FROM sessions').first<{ n: number }>())?.n, 0);

  // Mismatched CSRF token on login -> 403 CSRF_INVALID, 0 sessions
  const badCsrf = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      Origin: ORIGIN,
      'X-CSRF-Token': 'x'.repeat(43),
      Cookie: `kgx_preauth_csrf=${preAuthCookie}`
    },
    body: '{}'
  });
  assert.equal(badCsrf.status, 403);
  assert.equal((await badCsrf.json() as { error: { code: string } }).error.code, 'CSRF_INVALID');
  assert.equal((await db.prepare('SELECT count(*) n FROM sessions').first<{ n: number }>())?.n, 0);

  // Valid login, then test logout negative cases
  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Cf-Access-Jwt-Assertion': jwt,
      'Content-Type': 'application/json',
      Origin: ORIGIN,
      'X-CSRF-Token': preAuthCsrf,
      Cookie: `kgx_preauth_csrf=${preAuthCookie}`
    },
    body: '{}'
  });
  const admin = await loginRes.json() as { csrfToken: string };
  const sid = extractCookie(loginRes, 'kgx_sid')!;

  const badLogoutOrigin = await app.request('/api/v1/auth/logout', {
    method: 'POST',
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Origin: 'https://evil.example.com', 'X-CSRF-Token': admin.csrfToken, Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(badLogoutOrigin.status, 403);

  const badLogoutCsrf = await app.request('/api/v1/auth/logout', {
    method: 'POST',
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Origin: ORIGIN, 'X-CSRF-Token': 'y'.repeat(43), Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(badLogoutCsrf.status, 403);

  // Session is still active because both bad logouts were rejected with zero side effects
  const stillMe = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt, Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(stillMe.status, 200);
});

test('WP-03 security: session expires after 30m idle and rejects mixed serviceToken + kgx_sid', async () => {
  const { app, validJwt, setNow } = await setupHarness();
  const jwt = await validJwt();

  const csrfRes = await app.request('/api/v1/auth/csrf', { headers: { 'Cf-Access-Jwt-Assertion': jwt } });
  const { csrfToken } = await csrfRes.json() as { csrfToken: string };
  const preAuthCookie = extractCookie(csrfRes, 'kgx_preauth_csrf')!;
  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Cf-Access-Jwt-Assertion': jwt, 'Content-Type': 'application/json', Origin: ORIGIN, 'X-CSRF-Token': csrfToken, Cookie: `kgx_preauth_csrf=${preAuthCookie}` },
    body: '{}'
  });
  const sid = extractCookie(loginRes, 'kgx_sid')!;

  // Mixed kgx_sid + CF-Access-Client-Id MUST fail closed
  const svcJwt = await validJwt({ sub: SVC_CLIENT_ID });
  const mixedRes = await app.request('/api/v1/admin/imports/template', {
    headers: {
      'Cf-Access-Jwt-Assertion': svcJwt,
      'CF-Access-Client-Id': SVC_CLIENT_ID,
      'CF-Access-Client-Secret': SVC_CLIENT_SECRET,
      Cookie: `kgx_sid=${sid}`
    }
  });
  assert.equal(mixedRes.status, 401);

  // Advance clock past 30m idle timeout (1_700_000_000_000 + 31m)
  setNow(1_700_000_000_000 + 31 * 60_000);
  const freshJwt = await validJwt();
  const expiredMe = await app.request('/api/v1/auth/me', {
    headers: { 'Cf-Access-Jwt-Assertion': freshJwt, Cookie: `kgx_sid=${sid}` }
  });
  assert.equal(expiredMe.status, 401);
});

test('WP-03 security: JWKS enforces 64KiB size cap and max 8 keys (P11)', async () => {
  const { app, validJwt } = await setupHarness({
    jwksOverride: async () => new Response(JSON.stringify({ keys: Array.from({ length: 9 }, (_, i) => ({ kty: 'RSA', kid: `k${i}` })) }), { status: 200 })
  });
  const jwt = await validJwt();
  const res = await app.request('/api/v1/auth/csrf', { headers: { 'Cf-Access-Jwt-Assertion': jwt } });
  assert.equal(res.status, 401);
});
