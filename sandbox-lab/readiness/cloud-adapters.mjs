// Pure Web-API Cloudflare & external provider adapters for W3/W4 staging and production composition.
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';
import { inspectImageHeader } from './multipart.mjs';
import { createAccessVerifier } from './access-verifier.mjs';

const L = readinessProfile.limits;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: false });
const VERIFIER_CACHE = new Map();

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256BytesHex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

async function withTimeout(promise, timeoutMs, errorCode = 'DEPENDENCY_TIMEOUT') {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new DomainError(503, errorCode)), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return ENCODER.encode(String(data));
}

function compareLedgerOrder(a, b) {
  if (a.requestedAt !== b.requestedAt) return a.requestedAt - b.requestedAt;
  return a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0;
}

/**
 * Production R2Bucket adapter supporting both binary media storage and
 * immutable write-once deletion ledger storage.
 */
export function createR2ObjectStore(bucket, {
  timeoutMs = 15_000,
  immutable = false,
  encoding = immutable ? 'utf8' : 'bytes'
} = {}) {
  if (!bucket || typeof bucket.put !== 'function' || typeof bucket.get !== 'function' || typeof bucket.head !== 'function') {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }

  async function readExistingText(key) {
    const obj = await withTimeout(bucket.get(key), timeoutMs, 'STORAGE_UNAVAILABLE');
    if (!obj) return null;
    const buf = new Uint8Array(await obj.arrayBuffer());
    return DECODER.decode(buf);
  }

  return {
    async put(key, data, opts = {}) {
      const bytes = toUint8Array(data);
      const sha256 = opts.sha256 || (await sha256BytesHex(bytes));
      const putOptions = {
        httpMetadata: opts.contentType
          ? { contentType: opts.contentType }
          : immutable
            ? { contentType: 'application/json' }
            : undefined,
        customMetadata: {
          sha256,
          byteSize: String(bytes.byteLength)
        }
      };

      if (immutable) {
        const existingHead = await withTimeout(bucket.head(key), timeoutMs, 'STORAGE_UNAVAILABLE');
        if (existingHead) {
          const existingText = await readExistingText(key);
          const existingSha = existingText !== null ? await sha256BytesHex(ENCODER.encode(existingText)) : null;
          if (existingSha === sha256) {
            return { byteSize: bytes.byteLength, sha256, idempotent: true };
          }
          throw new DomainError(409, 'IMMUTABLE_OBJECT_CONFLICT');
        }
        putOptions.onlyIf = { etagDoesNotMatch: '*' };
        let written;
        try {
          written = await withTimeout(bucket.put(key, bytes, putOptions), timeoutMs, 'STORAGE_UNAVAILABLE');
        } catch (err) {
          if (err instanceof DomainError) throw err;
          throw new DomainError(503, 'STORAGE_UNAVAILABLE');
        }
        if (written === null) {
          const racedText = await readExistingText(key);
          const racedSha = racedText !== null ? await sha256BytesHex(ENCODER.encode(racedText)) : null;
          if (racedSha === sha256) {
            return { byteSize: bytes.byteLength, sha256, idempotent: true };
          }
          throw new DomainError(409, 'IMMUTABLE_OBJECT_CONFLICT');
        }
      } else {
        await withTimeout(bucket.put(key, bytes, putOptions), timeoutMs, 'STORAGE_UNAVAILABLE');
      }

      return { byteSize: bytes.byteLength, sha256 };
    },

    async get(key) {
      const obj = await withTimeout(bucket.get(key), timeoutMs, 'STORAGE_UNAVAILABLE');
      if (!obj) return null;
      const bytes = new Uint8Array(await obj.arrayBuffer());
      return encoding === 'utf8' ? DECODER.decode(bytes) : bytes;
    },

    async head(key) {
      const h = await withTimeout(bucket.head(key), timeoutMs, 'STORAGE_UNAVAILABLE');
      if (!h) return { present: false };
      return {
        present: true,
        byteSize: h.size,
        sha256: h.customMetadata?.sha256 ?? null
      };
    },

    async delete(key) {
      await withTimeout(bucket.delete(key), timeoutMs, 'STORAGE_UNAVAILABLE');
    },

    async listMeta({ cursor = null, limit = L.pageSize } = {}) {
      const sigItems = [];
      let listCursor;
      for (;;) {
        const listed = await withTimeout(
          bucket.list({ prefix: 'ledger/events/', cursor: listCursor, limit: 100 }),
          timeoutMs,
          'STORAGE_UNAVAILABLE'
        );
        for (const obj of listed.objects || []) {
          if (!obj.key.endsWith('.sig.json')) continue;
          const got = await withTimeout(bucket.get(obj.key), timeoutMs, 'STORAGE_UNAVAILABLE');
          if (!got) continue;
          const parsed = JSON.parse(DECODER.decode(new Uint8Array(await got.arrayBuffer())));
          sigItems.push(parsed);
        }
        if (!listed.truncated || !listed.cursor) break;
        listCursor = listed.cursor;
      }

      sigItems.sort(compareLedgerOrder);
      const indexed = sigItems.map((item, idx) => ({ ...item, epoch: idx + 1 }));
      const filtered = cursor === null ? indexed : indexed.filter(x => x.epoch > Number(cursor));
      const slice = filtered.slice(0, limit);
      return {
        items: slice,
        nextCursor: filtered.length > limit && slice.length > 0 ? slice.at(-1).epoch : null
      };
    }
  };
}

/**
 * Production Cloudflare Workers IMAGES binding adapter emitting static WebP q80 variants
 * within strict memory/byte bounds.
 */
export function createWorkersImagesTransformer(imagesBinding, {
  timeoutMs = 30_000,
  maxVariantBytes = L.variantBytes
} = {}) {
  if (!imagesBinding || typeof imagesBinding.input !== 'function') {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }

  return {
    async transform({ sourceBytes, width, height, format = 'webp', quality = 80 }) {
      if (!(sourceBytes instanceof Uint8Array) || sourceBytes.byteLength < 12) {
        throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      }
      const outMime = format === 'webp' ? 'image/webp' : `image/${format}`;
      const chain = imagesBinding
        .input(sourceBytes)
        .transform({ width, height, fit: 'scale-down' });
      const outputHandle = await withTimeout(
        Promise.resolve(chain.output({ format: outMime, quality })),
        timeoutMs
      );
      const response = typeof outputHandle?.response === 'function'
        ? outputHandle.response()
        : outputHandle;

      if (!response?.body) {
        const ab = typeof response?.arrayBuffer === 'function' ? await response.arrayBuffer() : null;
        if (!ab) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        const bytes = new Uint8Array(ab);
        if (bytes.byteLength > maxVariantBytes) throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
        inspectImageHeader(bytes, { maxPixels: L.pixels, maxAxis: L.axis });
        return { bytes };
      }

      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      try {
        for (;;) {
          const chunk = await withTimeout(reader.read(), timeoutMs);
          if (chunk.done) break;
          if (chunk.value?.byteLength) {
            total += chunk.value.byteLength;
            if (total > maxVariantBytes) {
              await reader.cancel().catch(() => {});
              throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
            }
            chunks.push(chunk.value);
          }
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore released lock
        }
      }

      const outBytes = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        outBytes.set(c, offset);
        offset += c.byteLength;
      }
      const info = inspectImageHeader(outBytes, { maxPixels: L.pixels, maxAxis: L.axis });
      if (info.format !== 'webp' || info.width > width || info.height > height) {
        throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      }
      return { bytes: outBytes };
    }
  };
}

/**
 * Independent monotonic Trust Anchor backed by Cloudflare KVNamespace to block
 * stale snapshot rollbacks on D1 recovery.
 */
export function createKvTrustAnchor(kvNamespace, {
  key = 'kgx:recovery:trust-anchor:v1',
  timeoutMs = 5_000
} = {}) {
  if (!kvNamespace || typeof kvNamespace.get !== 'function' || typeof kvNamespace.put !== 'function') {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }

  return {
    async getCurrent() {
      const current = await withTimeout(kvNamespace.get(key, 'json'), timeoutMs, 'STORAGE_UNAVAILABLE');
      return current && typeof current === 'object' ? current : null;
    },

    async advance(next) {
      const current = await this.getCurrent();
      const currentEpoch = current?.epoch ?? 0;
      if (next.expectedEpoch !== currentEpoch) {
        throw new DomainError(409, 'TRUST_ANCHOR_CONFLICT');
      }
      if (!Number.isSafeInteger(next.epoch) || next.epoch <= currentEpoch) {
        throw new DomainError(409, 'TRUST_ANCHOR_ROLLBACK');
      }
      await withTimeout(kvNamespace.put(key, JSON.stringify(next)), timeoutMs, 'STORAGE_UNAVAILABLE');
      return { ...next };
    }
  };
}

/**
 * Explicit staging-only immutable deletion ledger substitute backed by KVNamespace
 * when R2 is disabled on the Cloudflare account. Forbidden whenever productionMode=true.
 */
export function createKvStagingLedgerStore(kvNamespace, {
  prefix = 'kgx:staging-ledger:',
  timeoutMs = 10_000,
  productionMode = true
} = {}) {
  if (productionMode) {
    throw new DomainError(503, 'UNSAFE_LEDGER_STORE_SUBSTITUTE');
  }
  if (!kvNamespace || typeof kvNamespace.get !== 'function' || typeof kvNamespace.put !== 'function' || typeof kvNamespace.list !== 'function') {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }

  return {
    async put(key, data) {
      const text = typeof data === 'string' ? data : DECODER.decode(toUint8Array(data));
      const bytes = ENCODER.encode(text);
      const sha256 = await sha256BytesHex(bytes);
      const fullKey = `${prefix}${key}`;

      const existing = await withTimeout(kvNamespace.getWithMetadata(fullKey, 'text'), timeoutMs, 'STORAGE_UNAVAILABLE');
      if (existing && existing.value !== null) {
        const existingSha = existing.metadata?.sha256 || (await sha256BytesHex(ENCODER.encode(existing.value)));
        if (existingSha === sha256) {
          return { byteSize: bytes.byteLength, sha256, idempotent: true };
        }
        throw new DomainError(409, 'IMMUTABLE_OBJECT_CONFLICT');
      }

      let metadata = { sha256, byteSize: bytes.byteLength };
      if (key.startsWith('ledger/events/') && key.endsWith('.sig.json')) {
        const parsed = JSON.parse(text);
        metadata = { ...metadata, ...parsed };
      }

      await withTimeout(kvNamespace.put(fullKey, text, { metadata }), timeoutMs, 'STORAGE_UNAVAILABLE');
      return { byteSize: bytes.byteLength, sha256 };
    },

    async get(key) {
      const val = await withTimeout(kvNamespace.get(`${prefix}${key}`, 'text'), timeoutMs, 'STORAGE_UNAVAILABLE');
      return val === null ? null : val;
    },

    async head(key) {
      const got = await withTimeout(kvNamespace.getWithMetadata(`${prefix}${key}`, 'text'), timeoutMs, 'STORAGE_UNAVAILABLE');
      if (!got || got.value === null) return { present: false };
      return {
        present: true,
        byteSize: got.metadata?.byteSize ?? ENCODER.encode(got.value).byteLength,
        sha256: got.metadata?.sha256 ?? (await sha256BytesHex(ENCODER.encode(got.value)))
      };
    },

    async delete(key) {
      await withTimeout(kvNamespace.delete(`${prefix}${key}`), timeoutMs, 'STORAGE_UNAVAILABLE');
    },

    async listMeta({ cursor = null, limit = L.pageSize } = {}) {
      const eventPrefix = `${prefix}ledger/events/`;
      const items = [];
      let listCursor;
      for (;;) {
        const page = await withTimeout(
          kvNamespace.list({ prefix: eventPrefix, cursor: listCursor, limit: 1000 }),
          timeoutMs,
          'STORAGE_UNAVAILABLE'
        );
        for (const k of page.keys || []) {
          if (!k.name.endsWith('.sig.json')) continue;
          if (k.metadata?.eventId && k.metadata?.signature) {
            items.push(k.metadata);
          } else {
            const raw = await withTimeout(kvNamespace.get(k.name, 'text'), timeoutMs, 'STORAGE_UNAVAILABLE');
            if (raw) items.push(JSON.parse(raw));
          }
        }
        if (page.list_complete || !page.cursor) break;
        listCursor = page.cursor;
      }

      items.sort(compareLedgerOrder);
      const indexed = items.map((m, idx) => ({ ...m, epoch: idx + 1 }));
      const filtered = cursor === null ? indexed : indexed.filter(x => x.epoch > Number(cursor));
      const slice = filtered.slice(0, limit);
      return {
        items: slice,
        nextCursor: filtered.length > limit && slice.length > 0 ? slice.at(-1).epoch : null
      };
    }
  };
}

/**
 * Production Resend REST API adapter with stable Idempotency-Key, PII-free body,
 * and permanent-vs-retryable-vs-unknown error separation (KGX-IN02).
 */
export function createResendEmailProvider({
  apiKey,
  fromEmail,
  toEmail,
  endpoint = 'https://api.resend.com/emails',
  timeoutMs = 10_000,
  fetchImpl = globalThis.fetch
} = {}) {
  if (typeof apiKey !== 'string' || !apiKey.trim() || typeof fromEmail !== 'string' || !fromEmail.trim() || typeof toEmail !== 'string' || !toEmail.trim()) {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }
  const u = new URL(endpoint);
  if (u.protocol !== 'https:' || typeof fetchImpl !== 'function') {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }

  return {
    async send({ key, intentId }) {
      const idempotencyKey = String(key || '').slice(0, 256);
      if (!idempotencyKey) {
        return { outcome: 'PERMANENT_FAILURE', safeCode: 'INVALID_IDEMPOTENCY_KEY' };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let res;
      try {
        res = await fetchImpl(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey
          },
          body: JSON.stringify({
            from: fromEmail.trim(),
            to: [toEmail.trim()],
            subject: 'KGX Lead Notification',
            // Never include raw lead PII in external transactional alerts.
            text: `New lead intake notification recorded. intentId=${intentId ?? 'unknown'} key=${idempotencyKey}`
          })
        });
      } catch {
        throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
      } finally {
        clearTimeout(timer);
      }

      if (res.ok) {
        let data = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }
        return {
          outcome: 'CONFIRMED',
          reference: data?.id ? String(data.id) : null
        };
      }

      if (res.status === 429) {
        const retrySec = Number.parseInt(res.headers.get('retry-after') || '60', 10);
        return {
          outcome: 'RETRYABLE_FAILURE',
          safeCode: 'PROVIDER_RATE_LIMITED',
          retryAfterMs: Number.isSafeInteger(retrySec) && retrySec > 0 ? retrySec * 1000 : 60_000
        };
      }

      if ([400, 401, 403, 404, 422].includes(res.status)) {
        return {
          outcome: 'PERMANENT_FAILURE',
          safeCode: `PROVIDER_REJECTED_${res.status}`
        };
      }

      throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
    }
  };
}

function getOrCreateCachedVerifier({
  issuer,
  audience,
  allowedSubjects,
  productionMode,
  stagingJwksJson,
  allowStagingJwksOverride,
  clock
}) {
  const cacheKey = `${productionMode ? 'P' : 'S'}|${issuer}|${audience}|${allowedSubjects.join(',')}|${stagingJwksJson || ''}`;
  const existing = VERIFIER_CACHE.get(cacheKey);
  if (existing) return existing;

  let load;
  if (!productionMode && allowStagingJwksOverride && stagingJwksJson) {
    load = async () => new Response(stagingJwksJson, {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } else {
    load = (url, init) => globalThis.fetch(url, init);
  }

  const verifier = createAccessVerifier({
    issuer,
    audience,
    allowedSubjects,
    clock: clock ?? { now: () => Date.now() },
    load
  });

  if (VERIFIER_CACHE.size >= 8) {
    VERIFIER_CACHE.delete(VERIFIER_CACHE.keys().next().value);
  }
  VERIFIER_CACHE.set(cacheKey, verifier);
  return verifier;
}

/**
 * Validates environment bindings/secrets and builds the complete production or staging composition
 * for worker.mjs fetch() and scheduled(). Enforces KGX-EN01 fail-closed checks when PRODUCTION_MODE=true.
 */
export function createWorkerEnvComposition(env = {}, {
  clock = { now: () => Date.now() },
  fetchImpl = globalThis.fetch,
  handlerVersion = 2
} = {}) {
  const productionMode = env.PRODUCTION_MODE === 'true';
  const allowStagingJwks = env.ALLOW_STAGING_JWKS_OVERRIDE === 'true';
  const allowKvSubstitute = env.ALLOW_KV_LEDGER_SUBSTITUTE === 'true';
  const allowLocalFallback = env.ALLOW_LOCAL_IP_FALLBACK === 'true';
  const hasDrillKey = typeof env.STAGING_DRILL_KEY === 'string' && env.STAGING_DRILL_KEY.trim().length > 0;

  if (
    productionMode &&
    (env.ALLOW_TEST_BYPASS === 'true' ||
      allowStagingJwks ||
      env.ACCESS_JWKS_JSON ||
      allowKvSubstitute ||
      allowLocalFallback ||
      hasDrillKey)
  ) {
    throw new DomainError(503, 'UNSAFE_AUTH_COMPOSITION');
  }

  const allowedSubjects = typeof env.ACCESS_ALLOWED_SUBJECTS === 'string'
    ? env.ACCESS_ALLOWED_SUBJECTS.split(',').map(s => s.trim()).filter(Boolean)
    : [];
  const allowedHosts = typeof env.ALLOWED_HOSTS === 'string'
    ? env.ALLOWED_HOSTS.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : [];
  const allowedUrlImportHosts = typeof env.ALLOWED_URL_IMPORT_HOSTS === 'string'
    ? env.ALLOWED_URL_IMPORT_HOSTS.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : [];

  const accessVerifier =
    env.ACCESS_ISSUER && env.ACCESS_AUDIENCE && allowedSubjects.length > 0
      ? getOrCreateCachedVerifier({
          issuer: env.ACCESS_ISSUER.trim(),
          audience: env.ACCESS_AUDIENCE.trim(),
          allowedSubjects,
          productionMode,
          stagingJwksJson: env.ACCESS_JWKS_JSON ?? '',
          allowStagingJwksOverride: allowStagingJwks,
          clock
        })
      : null;

  const mediaStore = env.MEDIA_BUCKET
    ? createR2ObjectStore(env.MEDIA_BUCKET, { immutable: false, encoding: 'bytes' })
    : null;

  const ledgerStore = env.LEDGER_BUCKET
    ? createR2ObjectStore(env.LEDGER_BUCKET, { immutable: true, encoding: 'utf8' })
    : !productionMode && allowKvSubstitute && env.RECOVERY_ANCHOR_KV
      ? createKvStagingLedgerStore(env.RECOVERY_ANCHOR_KV, { productionMode })
      : null;

  const trustAnchor = env.RECOVERY_ANCHOR_KV
    ? createKvTrustAnchor(env.RECOVERY_ANCHOR_KV)
    : null;

  const imageTransformer = env.IMAGES
    ? createWorkersImagesTransformer(env.IMAGES)
    : null;

  const emailProvider =
    env.RESEND_API_KEY && env.RESEND_FROM_EMAIL && env.RESEND_TO_EMAIL
      ? createResendEmailProvider({
          apiKey: env.RESEND_API_KEY,
          fromEmail: env.RESEND_FROM_EMAIL,
          toEmail: env.RESEND_TO_EMAIL,
          endpoint: env.RESEND_API_URL || 'https://api.resend.com/emails',
          fetchImpl
        })
      : null;

  const keyVersion = typeof env.LEDGER_ACTIVE_KEY_VERSION === 'string' && env.LEDGER_ACTIVE_KEY_VERSION.trim()
    ? env.LEDGER_ACTIVE_KEY_VERSION.trim()
    : 'k-v1';
  const keyRegistry = typeof env.LEDGER_HMAC_SECRET === 'string' && env.LEDGER_HMAC_SECRET.length >= 16
    ? { [keyVersion]: { secret: env.LEDGER_HMAC_SECRET, state: 'ACTIVE' } }
    : null;

  const rateLimitConfig = env.RATE_LIMIT_HMAC_KEY
    ? {
        hmacKey: env.RATE_LIMIT_HMAC_KEY,
        trustCloudflareHeader: env.TRUST_CF_CONNECTING_IP !== 'false',
        trustedEdgeSecret: env.TRUSTED_EDGE_SECRET ?? null,
        allowLocalFallback: !productionMode && allowLocalFallback
      }
    : null;

  const productionConfig = {
    productionMode,
    accessVerifier,
    issuer: env.ACCESS_ISSUER ?? '',
    mediaStore,
    allowedHosts,
    allowedUrlImportHosts,
    clock,
    handlerVersion
  };

  const ports = {
    objects: mediaStore,
    ledger: ledgerStore,
    trustAnchor,
    imageTransformer,
    email: emailProvider,
    keyRegistry,
    activeKeyVersion: keyVersion,
    conformanceVerified: env.CONFORMANCE_VERIFIED === 'true',
    useOrchestrator: true
  };

  const stagingDrillEnabled =
    !productionMode &&
    typeof env.STAGING_DRILL_KEY === 'string' &&
    env.STAGING_DRILL_KEY.trim().length >= 32;

  return {
    productionMode,
    rateLimitConfig,
    productionConfig,
    ports,
    stagingDrillEnabled,
    verifyDrillKey(candidate) {
      if (!stagingDrillEnabled) return false;
      return constantTimeEqual(String(candidate || ''), env.STAGING_DRILL_KEY.trim());
    }
  };
}
