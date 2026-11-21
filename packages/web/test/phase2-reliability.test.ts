// Phase 2 Security & Reliability RED/GREEN:
// 1. Missing RATE_LIMIT_SECRET fails closed (503 DEPENDENCY_TIMEOUT) on rate-limited routes (never fail-open).
// 2. Rate limiter isolates clients via X-Forwarded-For when CF-Connecting-IP is absent.
// 3. Transient SQLITE_BUSY in rate limiter & auth login maps to 503 DATABASE_BUSY (not 500 INTERNAL_ERROR).
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.ts';
import { createD1RateLimiter, createAuthService, type SqlDatabase } from '../../core-ts/src/index.ts';

function busyDb(): SqlDatabase {
  const err = () => Promise.reject(new Error('SQLITE_BUSY: database is locked'));
  const stmt = { bind: () => stmt, first: err, run: err, all: err };
  return { prepare: () => stmt, batch: err };
}

test('Phase 2: missing RATE_LIMIT_SECRET fails closed (503) on public lead submission, never fail-open', async () => {
  const res = await worker.fetch(
    new Request('https://kgx.vn/api/v1/public/leads', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name: 'Test', phone: '0901234567' })
    }),
    {
      DB: busyDb(),
      ACCESS_ISSUER: 'https://kgx.cloudflareaccess.com',
      ACCESS_AUDIENCE: 'aud-1',
      TRUSTED_ORIGIN: 'https://kgx.vn',
      CSRF_SECRET: 'csrf-secret-32-bytes-minimum-len',
      CURSOR_SECRET: 'cursor-secret-32-bytes-minimum'
      // RATE_LIMIT_SECRET intentionally omitted
    }
  );
  assert.equal(res.status, 503);
  assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'DEPENDENCY_TIMEOUT');
});

test('Phase 2: rate limiter isolates X-Forwarded-For clients and maps SQLITE_BUSY to 503 DATABASE_BUSY', async () => {
  const counts = new Map<string, number>();
  const db: SqlDatabase = {
    prepare: () => {
      let key = '';
      const stmt = {
        bind: (...args: unknown[]) => { key = String(args[0]); return stmt; },
        first: async <T>() => {
          const next = (counts.get(key) ?? 0) + 1;
          counts.set(key, next);
          return { counter: next } as T;
        },
        run: async () => ({}),
        all: async <T>() => ({ results: [] as T[] })
      };
      return stmt;
    },
    batch: async () => []
  };

  const rl = createD1RateLimiter({ db, clock: { now: () => 1000 }, secret: 'rl-secret', trustForwardedFor: true });
  // Client A hits 3/10m limit on leads
  for (let i = 0; i < 3; i++) {
    const d = await rl.check(new Request('https://kgx.vn/api/v1/public/leads', {
      method: 'POST', headers: { 'X-Forwarded-For': '203.0.113.10, 10.0.0.1' }
    }), '/api/v1/public/leads');
    assert.equal(d.allowed, true);
  }
  const blockedA = await rl.check(new Request('https://kgx.vn/api/v1/public/leads', {
    method: 'POST', headers: { 'X-Forwarded-For': '203.0.113.10' }
  }), '/api/v1/public/leads');
  assert.equal(blockedA.allowed, false);

  // Client B (different X-Forwarded-For) is NOT blocked
  const allowedB = await rl.check(new Request('https://kgx.vn/api/v1/public/leads', {
    method: 'POST', headers: { 'X-Forwarded-For': '203.0.113.99' }
  }), '/api/v1/public/leads');
  assert.equal(allowedB.allowed, true);

  // SQLITE_BUSY -> AppError('DATABASE_BUSY')
  const busyRl = createD1RateLimiter({ db: busyDb(), clock: { now: () => 1000 }, secret: 'rl-secret' });
  await assert.rejects(
    () => busyRl.check(new Request('https://kgx.vn/api/v1/public/leads', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.10' } }), '/api/v1/public/leads'),
    (e: unknown) => (e as { code?: string }).code === 'DATABASE_BUSY'
  );
});

test('Phase 2: auth-service login maps SQLITE_BUSY to 503 DATABASE_BUSY', async () => {
  const auth = createAuthService({
    db: busyDb(),
    clock: { now: () => 1000 },
    ids: { uuid: () => crypto.randomUUID() },
    config: { issuer: 'https://acc', trustedOrigin: 'https://kgx.vn', csrfSecret: 'csrf-secret-32-bytes' }
  });
  const csrf = await auth.issuePreAuthCsrf('sub-1');
  const cookieHeader = csrf.setCookie.split(';')[0]!;
  await assert.rejects(
    () => auth.login({ subject: 'sub-1', origin: 'https://kgx.vn', csrfHeader: csrf.csrfToken, cookieHeader, requestId: crypto.randomUUID() }),
    (e: unknown) => (e as { code?: string }).code === 'DATABASE_BUSY'
  );
});
