// P12 Trusted-IP HMAC rate limiter backed atomically by D1/SQLite rate_limit_windows.
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';

const ENCODER = new TextEncoder();
const L = readinessProfile.limits;

function parseIpv4Parts(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || (p.length > 1 && p.startsWith('0'))) return null;
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  // Reject 0.0.0.0 (unspecified source).
  if (nums.every(n => n === 0)) return null;
  return nums;
}

function canonicalizeClientIp(rawIp) {
  if (typeof rawIp !== 'string') return null;
  const cleaned = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleaned) return null;
  const v4 = parseIpv4Parts(cleaned);
  if (v4) return v4.join('.');
  if (!cleaned.includes(':') || cleaned.includes('%') || /[^0-9a-f:.]/.test(cleaned)) return null;

  const halves = cleaned.split('::');
  if (halves.length > 2) return null;
  const parseSide = side => {
    if (!side) return [];
    const tokens = side.split(':');
    const words = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const parts = tok.split('.');
        if (parts.length !== 4 || !parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255 && (p.length === 1 || !p.startsWith('0')))) return null;
        const nums = parts.map(Number);
        words.push((nums[0] << 8) | nums[1], (nums[2] << 8) | nums[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        words.push(parseInt(tok, 16));
      }
    }
    return words;
  };
  const left = parseSide(halves[0]);
  if (!left) return null;
  let full;
  if (halves.length === 1) {
    if (left.length !== 8) return null;
    full = left;
  } else {
    if (halves[0].includes('.')) return null;
    const right = parseSide(halves[1]);
    if (!right) return null;
    const fill = 8 - (left.length + right.length);
    if (fill < 1) return null;
    full = [...left, ...new Array(fill).fill(0), ...right];
  }
  if (full.length !== 8) return null;
  // Reject unspecified ::/128.
  if (full.every(w => w === 0)) return null;
  // Canonicalize IPv4-mapped IPv6 (::ffff:a.b.c.d / 0:0:0:0:0:ffff:xxxx:yyyy) to unified IPv4 bucket.
  if (full.slice(0, 5).every(w => w === 0) && full[5] === 0xffff) {
    const mapped = [(full[6] >> 8) & 0xff, full[6] & 0xff, (full[7] >> 8) & 0xff, full[7] & 0xff];
    if (mapped.every(n => n === 0)) return null;
    return mapped.join('.');
  }
  // Privacy-safe P12 /64 prefix canonicalization.
  return full.slice(0, 4).map(w => w.toString(16).padStart(4, '0')).join(':') + '::/64';
}

export function extractTrustedClientIp(request, { trustCloudflareHeader = true, trustedEdgeSecret = null, allowLocalFallback = false } = {}) {
  // Never trust spoofable client-supplied forwarding headers.
  if (trustedEdgeSecret && request.headers.get('x-edge-trust') !== trustedEdgeSecret) {
    if (allowLocalFallback) return '127.0.0.1';
    throw new DomainError(503, 'CLIENT_IP_UNAVAILABLE');
  }
  const cfIp = trustCloudflareHeader ? request.headers.get('cf-connecting-ip') : null;
  if (typeof cfIp === 'string' && cfIp.trim()) {
    const canonical = canonicalizeClientIp(cfIp);
    if (canonical) return canonical;
    throw new DomainError(503, 'CLIENT_IP_UNAVAILABLE');
  }
  if (allowLocalFallback) return '127.0.0.1';
  throw new DomainError(503, 'CLIENT_IP_UNAVAILABLE');
}

const HMAC_KEY_CACHE = new Map();

async function importHmacKey(secret) {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new Error('RATE_LIMIT_HMAC_KEY must be at least 16 chars');
  }
  if (HMAC_KEY_CACHE.has(secret)) return HMAC_KEY_CACHE.get(secret);
  const key = await crypto.subtle.importKey('raw', ENCODER.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (HMAC_KEY_CACHE.size >= 8) HMAC_KEY_CACHE.delete(HMAC_KEY_CACHE.keys().next().value);
  HMAC_KEY_CACHE.set(secret, key);
  return key;
}

export function createPublicRateLimiter(db, {
  hmacKey,
  clock = { now: () => Date.now() },
  trustCloudflareHeader = true,
  trustedEdgeSecret = null,
  allowLocalFallback = false
}) {
  let cachedKeyPromise = null;
  const getKey = () => {
    if (!cachedKeyPromise) cachedKeyPromise = importHmacKey(hmacKey);
    return cachedKeyPromise;
  };

  async function bucketHash(scope, clientKey) {
    const key = await getKey();
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, ENCODER.encode(`${scope}:${clientKey}`)));
    return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('');
  }

  async function consumeBuckets(windows) {
    const now = clock.now();
    const prepared = await Promise.all(
      windows.map(async w => {
        const windowStart = Math.floor(now / w.windowMs) * w.windowMs;
        const expiresAt = windowStart + w.windowMs;
        const bucketKey = await bucketHash(w.scope, w.clientKey);
        return { ...w, windowStart, expiresAt, bucketKey };
      })
    );

    const op = crypto.randomUUID();
    const statements = [];
    for (const w of prepared) {
      statements.push([
        'INSERT INTO rate_limit_windows(bucket_key,window_start,counter,expires_at) VALUES (?,?,0,?) ON CONFLICT(bucket_key,window_start) DO NOTHING',
        [w.bucketKey, w.windowStart, w.expiresAt]
      ]);
      statements.push([
        "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,?,CASE WHEN (SELECT counter FROM rate_limit_windows WHERE bucket_key=? AND window_start=?)<? THEN 1 ELSE 0 END",
        [op, w.scope, w.bucketKey, w.windowStart, w.limit]
      ]);
      statements.push([
        'UPDATE rate_limit_windows SET counter=counter+1 WHERE bucket_key=? AND window_start=?',
        [w.bucketKey, w.windowStart]
      ]);
    }
    statements.push(['DELETE FROM transaction_assertions WHERE operation_id=?', [op]]);
    // Bounded maintenance in the same batch: remove at most 10 expired rows without table scans.
    statements.push([
      'DELETE FROM rate_limit_windows WHERE rowid IN (SELECT rowid FROM rate_limit_windows WHERE expires_at<? LIMIT 10)',
      [now - 86_400_000]
    ]);

    try {
      await db.batch(statements);
    } catch (e) {
      if (/CHECK constraint|constraint failed|CHECK_CONSTRAINT/i.test(String(e))) {
        const maxWindowEnd = Math.max(...prepared.map(w => w.expiresAt));
        const retryAfter = Math.max(1, Math.ceil((maxWindowEnd - now) / 1000));
        throw new DomainError(429, 'RATE_LIMITED', { retryAfter });
      }
      throw e;
    }
  }

  return {
    extractClientIp: request => extractTrustedClientIp(request, { trustCloudflareHeader, trustedEdgeSecret, allowLocalFallback }),

    async checkPublicRead(request) {
      const ip = extractTrustedClientIp(request, { trustCloudflareHeader, trustedEdgeSecret, allowLocalFallback });
      await consumeBuckets([
        { scope: 'PUBLIC_READ_10S', clientKey: ip, windowMs: 10_000, limit: L.readBurstPerTenSeconds },
        { scope: 'PUBLIC_READ_1M', clientKey: ip, windowMs: 60_000, limit: L.readPerMinute }
      ]);
      return { allowed: true };
    },

    async checkPublicLead(request, { idempotencyKey = null } = {}) {
      const ip = extractTrustedClientIp(request, { trustCloudflareHeader, trustedEdgeSecret, allowLocalFallback });
      // Anti-flood burst protection always applies first.
      await consumeBuckets([
        { scope: 'PUBLIC_LEAD_BURST_10S', clientKey: ip, windowMs: 10_000, limit: 10 }
      ]);
      // P12: Idempotent retry of an already-committed lead does not burn the 3/10m or 10/day submission cap.
      if (typeof idempotencyKey === 'string' && idempotencyKey) {
        const existing = await db.get('SELECT id FROM leads WHERE idempotency_key=?', [idempotencyKey]);
        if (existing) return { allowed: true, replayExempt: true };
      }
      await consumeBuckets([
        { scope: 'PUBLIC_LEAD_10M', clientKey: ip, windowMs: 600_000, limit: L.leadPerTenMinutes },
        { scope: 'PUBLIC_LEAD_DAY', clientKey: ip, windowMs: 86_400_000, limit: L.leadPerDay }
      ]);
      return { allowed: true, replayExempt: false };
    }
  };
}
