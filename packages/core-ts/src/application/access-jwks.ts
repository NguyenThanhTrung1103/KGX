// WP-03 Cloudflare Access JWT/JWKS verifier (TDD §B.8, P11).
// Enforces RS256 only, issuer/audience/exp/nbf (30s skew), subject allowlist,
// and JWKS limits: 5m TTL, 2 refreshes/min, 2s deadline, 64KiB max body, 8 max keys.
import type { Clock } from '../ports/index.ts';
import { decodeUtf8, fromBase64Url } from './auth-crypto.ts';

export interface JwkKey {
  kty?: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  [k: string]: unknown;
}

export interface JwkSet {
  keys: JwkKey[];
}

export interface AccessJwksOptions {
  issuer: string;
  audience: string;
  jwksUrl: string;
  subjectAllowlist: readonly string[];
  serviceTokenSubjects?: readonly string[];
  clock?: Clock;
  fetchJwks?: (url: string, init: RequestInit) => Promise<Response>;
}

export interface VerifiedAccessClaims {
  subject: string;
  issuer: string;
  isServiceTokenSubject: boolean;
}

export interface AccessJwtVerifier {
  verify(jwt: string): Promise<VerifiedAccessClaims | null>;
}

const JWKS_TTL_MS = 5 * 60_000;
const JWKS_MAX_REFRESH_PER_MIN = 2;
const JWKS_DEADLINE_MS = 2_000;
const JWKS_MAX_BYTES = 64 * 1024;
const JWKS_MAX_KEYS = 8;
const CLOCK_SKEW_SEC = 30;
const MAX_JWT_BYTES = 16 * 1024;

interface CachedKey {
  kid: string;
  key: CryptoKey;
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string | null> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return decodeUtf8(merged);
}

function audMatches(aud: unknown, expected: string): boolean {
  if (typeof aud === 'string') return aud === expected;
  if (Array.isArray(aud)) return aud.some(a => typeof a === 'string' && a === expected);
  return false;
}

export function createAccessJwksVerifier(opts: AccessJwksOptions): AccessJwtVerifier {
  const clock = opts.clock ?? { now: () => Date.now() };
  const fetcher = opts.fetchJwks ?? ((url, init) => fetch(url, init));
  const allowedAdmin = new Set(opts.subjectAllowlist);
  const allowedService = new Set(opts.serviceTokenSubjects ?? []);

  let cachedKeys: CachedKey[] = [];
  let cacheExpiresAt = 0;
  let refreshTimestamps: number[] = [];
  let inflightRefresh: Promise<CachedKey[] | null> | null = null;
  const unknownKids = new Map<string, number>();
  const UNKNOWN_KID_TTL_MS = 60_000;
  const MAX_UNKNOWN_KIDS = 64;

  function pruneUnknownKids(now: number) {
    for (const [k, exp] of unknownKids) {
      if (now >= exp) unknownKids.delete(k);
    }
    while (unknownKids.size > MAX_UNKNOWN_KIDS) {
      const oldest = unknownKids.keys().next().value;
      if (oldest === undefined) break;
      unknownKids.delete(oldest);
    }
  }

  async function doFetchKeys(now: number): Promise<CachedKey[] | null> {
    refreshTimestamps = refreshTimestamps.filter(t => now - t < 60_000);
    if (refreshTimestamps.length >= JWKS_MAX_REFRESH_PER_MIN) {
      return cachedKeys.length > 0 && now < cacheExpiresAt ? cachedKeys : null;
    }
    refreshTimestamps.push(now);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), JWKS_DEADLINE_MS);
    try {
      const res = await fetcher(opts.jwksUrl, { method: 'GET', signal: controller.signal });
      if (!res.ok) return null;
      const text = await readBoundedText(res, JWKS_MAX_BYTES);
      if (text === null) return null;
      const parsed = JSON.parse(text) as Partial<JwkSet>;
      if (!Array.isArray(parsed.keys) || parsed.keys.length === 0 || parsed.keys.length > JWKS_MAX_KEYS) {
        return null;
      }
      const imported: CachedKey[] = [];
      for (const jwk of parsed.keys) {
        if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || !jwk.kid) continue;
        if (jwk.alg && jwk.alg !== 'RS256') continue;
        const key = await crypto.subtle.importKey(
          'jwk',
          jwk as JsonWebKey,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify']
        );
        imported.push({ kid: jwk.kid, key });
      }
      if (imported.length === 0) return null;
      cachedKeys = imported;
      cacheExpiresAt = now + JWKS_TTL_MS;
      for (const k of imported) unknownKids.delete(k.kid);
      return cachedKeys;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadKeys(forceRefresh: boolean): Promise<CachedKey[] | null> {
    const now = clock.now();
    if (!forceRefresh && cachedKeys.length > 0 && now < cacheExpiresAt) {
      return cachedKeys;
    }
    if (!inflightRefresh) {
      inflightRefresh = doFetchKeys(now).finally(() => {
        inflightRefresh = null;
      });
    }
    return inflightRefresh;
  }

  return {
    async verify(jwt: string): Promise<VerifiedAccessClaims | null> {
      if (!jwt || jwt.length > MAX_JWT_BYTES) return null;
      const parts = jwt.split('.');
      if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;

      let header: Record<string, unknown>;
      let payload: Record<string, unknown>;
      let signature: Uint8Array;
      try {
        header = JSON.parse(decodeUtf8(fromBase64Url(parts[0]))) as Record<string, unknown>;
        payload = JSON.parse(decodeUtf8(fromBase64Url(parts[1]))) as Record<string, unknown>;
        signature = fromBase64Url(parts[2]);
      } catch {
        return null;
      }

      if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid || header.kid.length > 128) return null;
      if (signature.byteLength < 128) return null;
      if (payload.iss !== opts.issuer) return null;
      if (!audMatches(payload.aud, opts.audience)) return null;

      const sub = typeof payload.sub === 'string' && payload.sub.length > 0
        ? payload.sub
        : (typeof payload.common_name === 'string' && payload.common_name.length > 0 ? payload.common_name : '');
      if (!sub) return null;

      const isAdminSub = allowedAdmin.has(sub);
      const isServiceSub = allowedService.has(sub);
      if (!isAdminSub && !isServiceSub) return null;

      const nowSec = Math.floor(clock.now() / 1000);
      if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;
      if (nowSec > payload.exp + CLOCK_SKEW_SEC) return null;
      if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || nowSec + CLOCK_SKEW_SEC < payload.nbf)) {
        return null;
      }

      let keys = await loadKeys(false);
      let match = keys?.find(k => k.kid === header.kid);
      if (!match) {
        const nowMs = clock.now();
        pruneUnknownKids(nowMs);
        const negExp = unknownKids.get(header.kid);
        if (negExp !== undefined && nowMs < negExp) return null;
        keys = await loadKeys(true);
        match = keys?.find(k => k.kid === header.kid);
        if (!match && keys && keys.length > 0) {
          unknownKids.set(header.kid, clock.now() + UNKNOWN_KID_TTL_MS);
        }
      }
      if (!match) return null;

      const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
      const ok = await crypto.subtle.verify(
        { name: 'RSASSA-PKCS1-v1_5' },
        match.key,
        signature as BufferSource,
        signingInput
      );
      if (!ok) return null;

      return {
        subject: sub,
        issuer: opts.issuer,
        isServiceTokenSubject: isServiceSub && !isAdminSub
      };
    }
  };
}
