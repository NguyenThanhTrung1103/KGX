// WP-03 D1-backed P12 Rate Limiter (TDD §E.11 P12, §E.9, OWASP #6).
// Uses canonical `rate_limit_windows` table with HMAC-SHA256 IP bucketing (zero raw IP/PII stored).
// /media/* is intentionally exempt from D1 P12 buckets per TDD §E.9 / §E.11.
import { AppError } from '../domain/errors.ts';
import type { Clock, RateLimitDecision, RateLimiter, SqlDatabase } from '../ports/index.ts';
import { hmacSha256B64u } from './auth-crypto.ts';

const TRANSIENT_DB_ERROR = /SQLITE_BUSY|database is locked|overloaded|queued for too long|Network connection lost|storage.*reset/i;

export interface D1RateLimiterDeps {
  db: SqlDatabase;
  clock: Clock;
  secret: string;
  /** Only set true in local/synthetic UAT harnesses without Cloudflare Edge proxy. */
  trustForwardedFor?: boolean;
}

interface WindowSpec {
  readonly name: string;
  readonly windowMs: number;
  readonly limit: number;
}

const LEAD_WINDOWS: readonly WindowSpec[] = [
  { name: 'lead_10m', windowMs: 10 * 60_000, limit: 3 },
  { name: 'lead_1d', windowMs: 24 * 3600_000, limit: 10 }
];

const CONTENT_WINDOWS: readonly WindowSpec[] = [
  { name: 'pub_10s', windowMs: 10_000, limit: 10 },
  { name: 'pub_1m', windowMs: 60_000, limit: 60 }
];

const LOGIN_WINDOWS: readonly WindowSpec[] = [
  { name: 'login_10m', windowMs: 10 * 60_000, limit: 10 }
];

const PUBLIC_SSR_PATHS = new Set(['/', '/gioi-thieu', '/dich-vu', '/lien-he', '/sitemap.xml']);

function classifyWindows(method: string, pathname: string): readonly WindowSpec[] | null {
  if (pathname.startsWith('/media/')) return null;
  if (method === 'POST' && pathname === '/api/v1/public/leads') return LEAD_WINDOWS;
  if (method === 'POST' && pathname === '/api/v1/auth/login') return LOGIN_WINDOWS;
  if (
    method === 'GET' &&
    (pathname.startsWith('/api/v1/public/') ||
      PUBLIC_SSR_PATHS.has(pathname) ||
      pathname.startsWith('/du-an/'))
  ) {
    return CONTENT_WINDOWS;
  }
  return null;
}

export function isRateLimitedPath(method: string, pathname: string): boolean {
  return classifyWindows(method, pathname) !== null;
}

export function createD1RateLimiter(deps: D1RateLimiterDeps): RateLimiter {
  const { db, clock, secret, trustForwardedFor = false } = deps;

  return {
    async check(request: Request, pathname: string): Promise<RateLimitDecision> {
      const specs = classifyWindows(request.method, pathname);
      if (!specs) return { allowed: true };

      const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
      const rawIp = trustForwardedFor
        ? (cfIp || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'local-client')
        : cfIp;
      if (!rawIp) {
        throw new AppError('DEPENDENCY_TIMEOUT');
      }
      const ipHash = await hmacSha256B64u(secret, `rl:${rawIp}`);
      const now = clock.now();

      for (const spec of specs) {
        const windowStart = Math.floor(now / spec.windowMs) * spec.windowMs;
        const expiresAt = windowStart + spec.windowMs;
        const bucketKey = `${spec.name}:${ipHash}`;

        let row: { counter: number } | null;
        try {
          row = await db.prepare(
            'INSERT INTO rate_limit_windows(bucket_key, window_start, counter, expires_at) VALUES(?,?,1,?) ' +
            'ON CONFLICT(bucket_key, window_start) DO UPDATE SET counter = counter + 1 RETURNING counter'
          ).bind(bucketKey, windowStart, expiresAt).first<{ counter: number }>();
        } catch (err) {
          if (TRANSIENT_DB_ERROR.test(String((err as Error)?.message ?? err))) {
            throw new AppError('DATABASE_BUSY');
          }
          throw err;
        }

        if ((row?.counter ?? 0) > spec.limit) {
          const retryAfterSec = Math.max(1, Math.ceil((expiresAt - now) / 1000));
          return { allowed: false, retryAfterSec };
        }
      }

      return { allowed: true };
    }
  };
}
