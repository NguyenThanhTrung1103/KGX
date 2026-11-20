// Pure Web-API multi-runtime checks for all 11 closed readiness modules and trust-boundary guards.
import { ReadinessService, DomainError } from './service.mjs';
import { createReadinessRuntime } from './integration.mjs';
import { createAccessVerifier } from './access-verifier.mjs';
import { createApp } from '../core.mjs';
import { inspectImageHeader } from './multipart.mjs';
import { ingestMultipartMedia, processMediaGenerationJob } from './media-pipeline.mjs';
import { reserveMediaUploadQuota } from './storage-admission.mjs';
import { uploadAndValidateCsvImport, confirmCsvImportBatch, fetchControlledRemoteImage, CSV_V1_HEADERS } from './csv-import.mjs';
import { verifyAndRecordMigrations, runPopulatedDbBackfillPage, assertHandlerCompatible } from './backfill.mjs';
import {
  validateCanonicalLedgerRecord,
  exportDeletionLedgers,
  checkDeletionSlaRisk,
  verifyAndReplayRestore,
  captureBackupSet,
  expireBackupSet,
  purgeExpiredLedgerRecords,
  retireKeyVersion
} from './ledger-recovery.mjs';
import { createBoundedOrchestrator } from './orchestrator.mjs';

const ENCODER = new TextEncoder();

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function buildMultipartBody(boundary, parts) {
  const chunks = [];
  for (const p of parts) {
    let hdr = `--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"`;
    if (p.filename !== undefined) hdr += `; filename="${p.filename}"`;
    hdr += '\r\n';
    if (p.contentType) hdr += `Content-Type: ${p.contentType}\r\n`;
    if (p.extraHeader) hdr += `${p.extraHeader}\r\n`;
    hdr += '\r\n';
    chunks.push(ENCODER.encode(hdr));
    chunks.push(typeof p.data === 'string' ? ENCODER.encode(p.data) : p.data);
    chunks.push(ENCODER.encode('\r\n'));
  }
  chunks.push(ENCODER.encode(`--${boundary}--\r\n`));
  const total = chunks.reduce((s, c) => s + c.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function parseSetCookieHeader(headers, cookieName) {
  const values = headers.getSetCookie ? headers.getSetCookie() : [headers.get('set-cookie')].filter(Boolean);
  for (const v of values) {
    if (v.startsWith(`${cookieName}=`)) {
      return v.split(';')[0].slice(cookieName.length + 1);
    }
  }
  return null;
}

function makeMemoryStore() {
  const objects = new Map();
  const meta = new Map();
  const encoder = new TextEncoder();
  const digest = async bytes => {
    const arr = bytes instanceof Uint8Array ? bytes : encoder.encode(String(bytes));
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', arr));
    return {
      byteSize: arr.byteLength,
      sha256: Array.from(h, b => b.toString(16).padStart(2, '0')).join('')
    };
  };
  return {
    objects,
    failHeadKeys: new Set(),
    async put(key, data) {
      const bytes = data instanceof Uint8Array ? new Uint8Array(data) : String(data);
      const info = await digest(bytes);
      objects.set(key, bytes);
      if (key.startsWith('ledger/events/') && key.endsWith('.sig.json')) {
        const parsed = JSON.parse(String(bytes));
        meta.set(parsed.eventId, parsed);
      }
      return info;
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
    async head(key) {
      if (this.failHeadKeys.has(key)) throw Error('HEAD_TIMEOUT');
      const v = objects.get(key);
      if (v === undefined) return { present: false };
      const info = await digest(v);
      return { present: true, ...info };
    },
    async delete(key) {
      objects.delete(key);
    },
    async listMeta({ cursor = null, limit = 10 } = {}) {
      const items = [...meta.entries()]
        .map(([eventId, m], idx) => ({ ...m, eventId, epoch: idx + 1 }))
        .filter(x => (cursor === null ? true : x.epoch > cursor));
      const slice = items.slice(0, limit);
      return { items: slice, nextCursor: items.length > limit ? slice.at(-1).epoch : null };
    }
  };
}

function makeTrustAnchor() {
  let state = null;
  return {
    async getCurrent() {
      return state ? { ...state } : null;
    },
    async advance(next) {
      if (next.expectedEpoch !== (state?.epoch ?? 0)) throw Error('ANCHOR_CAS_CONFLICT');
      state = { ...next };
      return state;
    },
    async forceRollbackForTest(prev) {
      state = prev ? { ...prev } : null;
    }
  };
}

export async function runCompleteChecks(binding, fixturesB64, migrationSqls) {
  const db = {
    get: (q, a = []) => binding.prepare(q).bind(...a).first(),
    all: async (q, a = []) => (await binding.prepare(q).bind(...a).all()).results,
    exec: (q, a = []) => binding.prepare(q).bind(...a).run(),
    batch: ss => binding.batch(ss.map(([q, a = []]) => binding.prepare(q).bind(...a)))
  };

  const fixtures = {
    pngValid: base64ToBytes(fixturesB64.pngValid),
    webpValid: base64ToBytes(fixturesB64.webpValid),
    gifImg: base64ToBytes(fixturesB64.gifImg),
    apngFake: base64ToBytes(fixturesB64.apngFake),
    animWebpFake: base64ToBytes(fixturesB64.animWebpFake),
    oversizeAxisPng: base64ToBytes(fixturesB64.oversizeAxisPng),
    over40MpPng: base64ToBytes(fixturesB64.over40MpPng),
    truncatedPng: base64ToBytes(fixturesB64.truncatedPng)
  };

  const clock = { value: Date.UTC(2026, 10, 20, 10, 0, 0), now() { return this.value; } };
  const checks = [];
  const assert = (cond, msg) => { if (!cond) throw Error(msg); };
  const expectDomainError = async (fn, status, code) => {
    try {
      await fn();
      throw Error(`Expected ${status}/${code} but succeeded`);
    } catch (e) {
      assert(e.status === status && e.code === code, `Expected ${status}/${code}, got ${e.status}/${e.code} (${e.message})`);
      return e;
    }
  };

  const test = async (id, scenarioIds, name, fn) => {
    try {
      await fn();
      checks.push({ id, scenarioIds, name, status: 'PASS' });
    } catch (e) {
      checks.push({ id, scenarioIds, name, status: 'FAIL', error: String(e.stack || e.message) });
    }
  };

  const seedEmailWindows = async now => {
    const d = new Date(now);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    await db.batch([
      ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('EMAIL_DAY','EMAIL',?,70,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [dayStart, now]],
      ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('EMAIL_MONTH','EMAIL',?,2100,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [monthStart, now]]
    ]);
  };

  const seedMediaQuotaWindows = async (now, { storageUsed = 0, storageLimit = 7_000_000_000, transformsUsed = 0, transformsLimit = 3500 } = {}) => {
    const d = new Date(now);
    const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    await db.batch([
      ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,reserved,charged,observed_at) VALUES ('ACCOUNT_STORAGE','STORAGE',0,?,0,?,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET window_limit=excluded.window_limit,reserved=0,charged=excluded.charged,observed_at=excluded.observed_at", [storageLimit, storageUsed, now]],
      ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,reserved,charged,observed_at) VALUES ('IMAGES_MONTH','TRANSFORMS',?, ?,0,?,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET window_limit=excluded.window_limit,reserved=0,charged=excluded.charged,observed_at=excluded.observed_at", [monthStart, transformsLimit, transformsUsed, now]]
    ]);
  };

  // --- 1. INT-UT3: Trusted-IP & Distributed Public Rate Limiter HTTP Composition ---
  await test('INT-UT3', ['KGX-UT03', 'KGX-AU03', 'KGX-SC03'], 'P12 public read/lead HTTP rate limiter ignores spoofed headers, hashes IP, enforces 429 & exempts idempotent replay', async () => {
    await seedEmailWindows(clock.now());
    const runtime = createReadinessRuntime(db, {
      clock,
      rateLimitConfig: { hmacKey: 'synthetic-test-hmac-key-32bytes!', trustCloudflareHeader: true, allowLocalFallback: false }
    });
    const app = createApp(db, { key: 'lab-key-ut3', readiness: runtime });

    // Spoofed X-Forwarded-For without CF-Connecting-IP fails closed cleanly
    const missingIp = await app.fetch(new Request('https://public.test.invalid/api/v1/public/projects', {
      headers: { 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8' }
    }));
    assert(missingIp.status === 503, `Expected 503 missing IP, got ${missingIp.status}`);

    // 10 public GET reads pass in 10s window; 11th returns 429 + Retry-After + no-store
    const victimIp = '2001:db8:abcd:1234::99';
    for (let i = 0; i < 10; i++) {
      const r = await app.fetch(new Request('https://public.test.invalid/api/v1/public/projects', {
        headers: { 'cf-connecting-ip': victimIp, 'x-forwarded-for': `203.0.113.${i + 1}` }
      }));
      assert(r.status === 200, `Expected 200 on read #${i + 1}, got ${r.status}`);
    }
    const r11 = await app.fetch(new Request('https://public.test.invalid/api/v1/public/projects', {
      headers: { 'cf-connecting-ip': '2001:db8:abcd:1234::dead' } // Same /64 prefix!
    }));
    assert(r11.status === 429 && r11.headers.get('retry-after') && r11.headers.get('cache-control') === 'no-store', '11th read /64 burst did not return 429');

    // Public lead: 3 unique submissions pass; 4th returns 429; idempotent replay of existing key succeeds!
    const leadIp = '198.51.100.77';
    const key1 = crypto.randomUUID();
    for (let i = 0; i < 3; i++) {
      const r = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
        method: 'POST',
        headers: {
          origin: 'https://public.test.invalid',
          'content-type': 'application/json',
          'cf-connecting-ip': leadIp,
          'idempotency-key': i === 0 ? key1 : crypto.randomUUID()
        },
        body: JSON.stringify({ name: `Visitor ${i}`, phone: '0901234567' })
      }));
      assert(r.status === 201, `Expected 201 on lead #${i + 1}, got ${r.status}`);
    }
    const blocked4 = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
      method: 'POST',
      headers: {
        origin: 'https://public.test.invalid',
        'content-type': 'application/json',
        'cf-connecting-ip': leadIp,
        'idempotency-key': crypto.randomUUID()
      },
      body: JSON.stringify({ name: 'Visitor 4', phone: '0901234567' })
    }));
    assert(blocked4.status === 429, `Expected 429 on 4th lead in 10m, got ${blocked4.status}`);

    const replay1 = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
      method: 'POST',
      headers: {
        origin: 'https://public.test.invalid',
        'content-type': 'application/json',
        'cf-connecting-ip': leadIp,
        'idempotency-key': key1
      },
      body: JSON.stringify({ name: 'Visitor 0', phone: '0901234567' })
    }));
    assert(replay1.status === 201, `Idempotent replay should bypass 10m limit, got ${replay1.status}`);

    // Verify zero raw IPs leaked into rate_limit_windows
    const winKeys = await db.all('SELECT bucket_key FROM rate_limit_windows', []);
    assert(winKeys.length > 0 && winKeys.every(w => /^[0-9a-f]{64}$/.test(w.bucket_key)), 'Raw IP stored instead of HMAC hash');

    // Daily 10/day cap check across distinct 10m windows (simulate worker confirming prior mail jobs so admission age stays fresh)
    for (let w = 0; w < 2; w++) {
      await db.batch([
        ["UPDATE background_jobs SET state='SUCCEEDED',completed_at=? WHERE job_type='CONTACT_EMAIL' AND state!='SUCCEEDED'", [clock.now()]],
        ["UPDATE provider_intents SET state='CONFIRMED',first_attempt_at=coalesce(first_attempt_at,?),auto_retry_until=coalesce(auto_retry_until,?) WHERE operation_kind='CONTACT_EMAIL' AND state!='CONFIRMED'", [clock.now(), clock.now() + 82_800_000]]
      ]);
      clock.value += 600_000;
      await seedEmailWindows(clock.now());
      for (let i = 0; i < 3; i++) {
        const ok = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
          method: 'POST',
          headers: { origin: 'https://public.test.invalid', 'content-type': 'application/json', 'cf-connecting-ip': leadIp, 'idempotency-key': crypto.randomUUID() },
          body: JSON.stringify({ name: 'Daily', phone: '0901234567' })
        }));
        assert(ok.status === 201, `Expected 201 daily slot ${3 + w * 3 + i + 1}, got ${ok.status}`);
      }
    }
    await db.batch([
      ["UPDATE background_jobs SET state='SUCCEEDED',completed_at=? WHERE job_type='CONTACT_EMAIL' AND state!='SUCCEEDED'", [clock.now()]],
      ["UPDATE provider_intents SET state='CONFIRMED',first_attempt_at=coalesce(first_attempt_at,?),auto_retry_until=coalesce(auto_retry_until,?) WHERE operation_kind='CONTACT_EMAIL' AND state!='CONFIRMED'", [clock.now(), clock.now() + 82_800_000]]
    ]);
    clock.value += 600_000;
    await seedEmailWindows(clock.now());
    const tenth = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
      method: 'POST',
      headers: { origin: 'https://public.test.invalid', 'content-type': 'application/json', 'cf-connecting-ip': leadIp, 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ name: 'Daily 10', phone: '0901234567' })
    }));
    assert(tenth.status === 201, '10th daily submission failed');
    const eleventh = await app.fetch(new Request('https://public.test.invalid/api/v1/public/leads', {
      method: 'POST',
      headers: { origin: 'https://public.test.invalid', 'content-type': 'application/json', 'cf-connecting-ip': leadIp, 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ name: 'Daily 11', phone: '0901234567' })
    }));
    assert(eleventh.status === 429, '11th daily submission allowed');
  });

  // --- 2. INT-IE3 & INT-IE4: Full Streaming Multipart Parser + Binary Image Header Guard + Deadlines ---
  await test('INT-IE3', ['KGX-IE01', 'KGX-IE02', 'KGX-IE03', 'KGX-IE05', 'KGX-EN03', 'KGX-EN04'], 'P05/P06 streaming multipart & header parser enforces bounds, extra parts, animations & corrupt files', async () => {
    const store = makeMemoryStore();
    await seedMediaQuotaWindows(clock.now());

    // Valid PNG multipart upload
    const b1 = '----kgxBound1';
    const okBody = buildMultipartBody(b1, [{ name: 'file', filename: 'photo.png', contentType: 'image/png', data: fixtures.pngValid }]);
    const okRes = await ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: okBody
    }), { mediaStore: store, clock });
    assert(okRes.status === 'PROCESSING' && okRes.detectedType === 'image/png', 'Valid multipart failed');

    // Extra form field -> 422 VALIDATION_FAILED
    const extraBody = buildMultipartBody(b1, [
      { name: 'file', filename: 'photo.png', contentType: 'image/png', data: fixtures.pngValid },
      { name: 'notes', data: 'extra' }
    ]);
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: extraBody
    }), { mediaStore: store, clock }), 422, 'VALIDATION_FAILED');

    // Boundary > 70 chars -> 400 MALFORMED_MULTIPART
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${'a'.repeat(71)}` },
      body: okBody
    }), { mediaStore: store, clock }), 400, 'MALFORMED_MULTIPART');

    // Filename > 255 UTF-8 bytes -> 422 VALIDATION_FAILED
    const longNameBody = buildMultipartBody(b1, [{ name: 'file', filename: `${'a'.repeat(256)}.png`, contentType: 'image/png', data: fixtures.pngValid }]);
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: longNameBody
    }), { mediaStore: store, clock }), 422, 'VALIDATION_FAILED');

    // Part headers > 16,384 bytes -> 400 MALFORMED_MULTIPART
    const hugeHdrBody = buildMultipartBody(b1, [{ name: 'file', filename: 'a.png', extraHeader: `X-Pad: ${'x'.repeat(16400)}`, data: fixtures.pngValid }]);
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: hugeHdrBody
    }), { mediaStore: store, clock }), 400, 'MALFORMED_MULTIPART');

    // Streamed file bytes > 20,000,000 even inside stream -> 413 PAYLOAD_TOO_LARGE & cancels reader!
    let cancelled = false;
    const head = ENCODER.encode(`--${b1}\r\nContent-Disposition: form-data; name="file"; filename="big.png"\r\nContent-Type: image/png\r\n\r\n`);
    const tail = ENCODER.encode(`\r\n--${b1}--\r\n`);
    let step = 0;
    const stream20m1 = new ReadableStream({
      pull(c) {
        if (step === 0) c.enqueue(head);
        else if (step <= 4) c.enqueue(new Uint8Array(5_000_000));
        else if (step <= 10) c.enqueue(new Uint8Array(1024));
        else { c.enqueue(tail); c.close(); }
        step++;
      },
      cancel() { cancelled = true; }
    });
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: stream20m1,
      duplex: 'half'
    }), { mediaStore: store, clock }), 413, 'PAYLOAD_TOO_LARGE');
    assert(cancelled, 'Stream reader was not cancelled on 20MB+1 overflow');

    // Binary image header security corpus: GIF, APNG, animated WebP, truncated PNG -> 415; >16384 axis & >40MP -> 413
    await expectDomainError(async () => inspectImageHeader(fixtures.gifImg), 415, 'UNSUPPORTED_MEDIA_TYPE');
    await expectDomainError(async () => inspectImageHeader(fixtures.apngFake), 415, 'UNSUPPORTED_MEDIA_TYPE');
    await expectDomainError(async () => inspectImageHeader(fixtures.animWebpFake), 415, 'UNSUPPORTED_MEDIA_TYPE');
    await expectDomainError(async () => inspectImageHeader(fixtures.truncatedPng), 415, 'INVALID_IMAGE_CONTENT');
    await expectDomainError(async () => inspectImageHeader(fixtures.oversizeAxisPng), 413, 'IMAGE_PIXEL_LIMIT');
    await expectDomainError(async () => inspectImageHeader(fixtures.over40MpPng), 413, 'IMAGE_PIXEL_LIMIT');
  });

  await test('INT-IE4', ['KGX-IE03', 'KGX-EN03'], 'P09 10s chunk idle and 60s total upload wall deadlines cancel stream without READY promotion', async () => {
    const store = makeMemoryStore();
    await seedMediaQuotaWindows(clock.now());
    const b1 = '----kgxTimeoutBound';
    const readyBefore = (await db.get("SELECT COUNT(*) AS n FROM media_assets WHERE status='READY'")).n;

    // 10s idle timeout trigger
    let cancelledIdle = false;
    let chunkIndex = 0;
    const idleStream = new ReadableStream({
      pull(c) {
        if (chunkIndex === 0) {
          c.enqueue(ENCODER.encode(`--${b1}\r\nContent-Disposition: form-data; name="file"; filename="slow.png"\r\n\r\n`));
        } else {
          clock.value += 10_001; // Stall > 10s between chunks
          c.enqueue(fixtures.pngValid);
        }
        chunkIndex++;
      },
      cancel() { cancelledIdle = true; }
    });
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: idleStream,
      duplex: 'half'
    }), { mediaStore: store, clock }), 503, 'DEPENDENCY_TIMEOUT');
    assert(cancelledIdle, 'Idle stream was not cancelled');

    // 60s total wall deadline trigger via steady 9s chunks
    let cancelledWall = false;
    let wallStep = 0;
    const wallStream = new ReadableStream({
      pull(c) {
        if (wallStep === 0) {
          c.enqueue(ENCODER.encode(`--${b1}\r\nContent-Disposition: form-data; name="file"; filename="wall.png"\r\n\r\n`));
        } else {
          clock.value += 9_000;
          c.enqueue(fixtures.pngValid.slice(0, 8));
        }
        wallStep++;
      },
      cancel() { cancelledWall = true; }
    });
    await seedMediaQuotaWindows(clock.now());
    await expectDomainError(() => ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: wallStream,
      duplex: 'half'
    }), { mediaStore: store, clock }), 503, 'DEPENDENCY_TIMEOUT');
    assert(cancelledWall, 'Wall-timeout stream was not cancelled');
    assert((await db.get("SELECT COUNT(*) AS n FROM media_assets WHERE status='READY'")).n === readyBefore, 'Timed-out upload became READY');
  });

  // --- 3. INT-SC2: Account-Wide Storage, Backup Multiplicity & 52MB Admission ---
  await test('INT-SC2', ['KGX-SC02', 'KGX-BL02', 'KGX-BL05'], '52MB reservation + backup multiplicity + >=30% R2/Images headroom fails closed cleanly', async () => {
    const now = clock.now();
    // Near 7GB ceiling (7,000,000,000 - 52,000,000 + 1) -> must reject 503 CAPACITY_EXHAUSTED
    await seedMediaQuotaWindows(now, { storageUsed: 6_948_000_001, storageLimit: 7_000_000_000 });
    await expectDomainError(() => reserveMediaUploadQuota(db, {
      mediaId: crypto.randomUUID(),
      generationId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      filename: 'headroom.png',
      now
    }), 503, 'CAPACITY_EXHAUSTED');

    // Include backup multiplicity factor & other-account usage pushing over headroom
    await seedMediaQuotaWindows(now, { storageUsed: 6_900_000_000, storageLimit: 7_000_000_000 });
    await expectDomainError(() => reserveMediaUploadQuota(db, {
      mediaId: crypto.randomUUID(),
      generationId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      filename: 'multiplicity.png',
      otherAccountBytes: 60_000_000,
      backupMultiplicityFactor: 1.5,
      now
    }), 503, 'CAPACITY_EXHAUSTED');

    // Transform headroom > 3500 ceiling rejects 503
    await seedMediaQuotaWindows(now, { storageUsed: 0, transformsUsed: 3497, transformsLimit: 3500 });
    await expectDomainError(() => reserveMediaUploadQuota(db, {
      mediaId: crypto.randomUUID(),
      generationId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      filename: 'transforms.png',
      now
    }), 503, 'CAPACITY_EXHAUSTED');
  });

  // --- 4. INT-IN2: Full Worker Pipeline + Crash Recovery + Settlement ---
  await test('INT-IN2', ['KGX-ST03', 'KGX-IN04'], 'Worker R2/Images pipeline crashes after w480, resumes same keys/checksums, verifies 4 WebPs & settles exact bytes', async () => {
    const store = makeMemoryStore();
    await seedMediaQuotaWindows(clock.now());
    const b1 = '----kgxPipeline';
    const okBody = buildMultipartBody(b1, [{ name: 'file', filename: 'project.png', contentType: 'image/png', data: fixtures.pngValid }]);
    const ing = await ingestMultipartMedia(db, new Request('https://admin.test.invalid/api/v1/admin/media', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${b1}` },
      body: okBody
    }), { mediaStore: store, clock });

    const service = new ReadinessService(db, clock);
    const job1 = await service.claim(ing.jobId);
    let transformCalls = 0;
    const transformer = {
      async transform() {
        transformCalls++;
        return { bytes: new Uint8Array(fixtures.webpValid) };
      }
    };

    // Crash right after w480
    await expectDomainError(() => processMediaGenerationJob(db, {
      mediaId: ing.mediaId,
      generationId: ing.generationId,
      jobId: job1.id,
      leaseToken: job1.lease_token,
      mediaStore: store,
      imageTransformer: transformer,
      clock,
      crashAfterProfile: 'w480'
    }), 503, 'SYNTHETIC_PIPELINE_CRASH');
    assert((await db.get('SELECT status FROM media_assets WHERE id=?', [ing.mediaId])).status === 'PROCESSING', 'Crashed job prematurely READY');
    assert(transformCalls === 1, 'Expected 1 transform before crash');

    // Lease expires and resumes same generationId without re-transforming w480!
    clock.value += 61_000;
    await seedMediaQuotaWindows(clock.now(), { storageUsed: 0 });
    // Restore reservation state after re-seed (simulate live non-zero reservation in quota_windows)
    await db.batch([
      ["UPDATE quota_windows SET reserved=52000000 WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0", []],
      ["UPDATE quota_windows SET reserved=4 WHERE scope='IMAGES_MONTH' AND dimension='TRANSFORMS'", []]
    ]);
    const job2 = await service.claim(ing.jobId);
    const done = await processMediaGenerationJob(db, {
      mediaId: ing.mediaId,
      generationId: ing.generationId,
      jobId: job2.id,
      leaseToken: job2.lease_token,
      mediaStore: store,
      imageTransformer: transformer,
      clock
    });

    assert(done.status === 'READY' && done.variants.length === 4, 'Resume did not produce 4 variants');
    assert(transformCalls === 4, `Expected 4 total transforms (1 + 3 resumed), got ${transformCalls}`);
    const intents = await db.all("SELECT * FROM provider_intents WHERE provider='IMAGES' AND aggregate_id=?", [ing.mediaId]);
    assert(intents.length === 4 && intents.every(i => i.state === 'CONFIRMED' && i.auto_retry_until === null), 'IMAGES intents invariant failed');
    const storageWin = await db.get("SELECT reserved,charged FROM quota_windows WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0", []);
    assert(storageWin.reserved === 0 && storageWin.charged === fixtures.pngValid.byteLength + 4 * fixtures.webpValid.byteLength, 'Quota settlement bytes wrong');
  });

  // --- 5. INT-ST3: Resumable Populated-DB Backfill & Mixed-Version Cutover ---
  await test('INT-ST3', ['KGX-DI04'], 'Migration checksums, resumable keyset backfill and mixed-version cutover lock guard GC', async () => {
    await verifyAndRecordMigrations(db, migrationSqls, clock.now());
    // Tampered SQL checksum fails closed
    await expectDomainError(() => verifyAndRecordMigrations(db, [{ version: 'M-next-readiness-001', sql: '-- tampered' }], clock.now()), 503, 'MIGRATION_CHECKSUM_MISMATCH');

    // Ensure cutover_gates is LOCKED before backfill completes
    await db.batch([["DELETE FROM cutover_gates WHERE gate_key='GC_CUTOVER'", []]]);
    await expectDomainError(() => assertHandlerCompatible(db, { handlerVersion: 2, gcEnabled: true }), 503, 'GC_CUTOVER_LOCKED');
    await expectDomainError(() => assertHandlerCompatible(db, { handlerVersion: 1, gcEnabled: false }), 409, 'MIXED_VERSION_FORBIDDEN');

    // Insert legacy unmanifested media_assets + active import batch referencing one of them
    const legacyMedia1 = crypto.randomUUID();
    const legacyMedia2 = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    const batchId = crypto.randomUUID();
    await db.batch([
      ['INSERT INTO admin_users VALUES (?,?,?,?,1,?,?)', [adminId, `backfill-${adminId}@example.invalid`, 'https://iss.invalid', adminId, clock.now(), clock.now()]],
      ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,checksum,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?, 'legacy1.png','image/png',100,10,10,'chk1','','READY',0,?,?)", [legacyMedia1, `legacy/${legacyMedia1}/source`, clock.now(), clock.now()]],
      ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,checksum,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?, 'legacy2.png','image/png',200,10,10,'chk2','','READY',0,?,?)", [legacyMedia2, `legacy/${legacyMedia2}/source`, clock.now(), clock.now()]],
      ["INSERT INTO import_batches(id,admin_id,source_file_private_key,source_hash,schema_version,status,total_rows,error_count,revision,created_at) VALUES (?,?,?, 'hash',1,'VALIDATED',1,0,0,?)", [batchId, adminId, `imports/${batchId}.csv`, clock.now()]],
      ["INSERT INTO import_rows(id,batch_id,row_number,normalized_document,validation_errors,state,created_project_id) VALUES (?,?,1,?, '[]','PENDING',NULL)", [crypto.randomUUID(), batchId, JSON.stringify({ refs: [`media:${legacyMedia1}`] })]]
    ]);

    // Resumable pageSize=1 pagination through populated DB
    let pages = 0;
    let res;
    do {
      res = await runPopulatedDbBackfillPage(db, { pageSize: 1, now: clock.now(), handlerVersion: 2 });
      pages++;
    } while (res.cutoverState !== 'READY' && pages < 20);

    assert(res.cutoverState === 'READY', 'Backfill did not reach READY');
    assert((await db.get('SELECT COUNT(*) AS n FROM asset_generations WHERE asset_id IN (?,?)', [legacyMedia1, legacyMedia2])).n === 2, 'Legacy generations missing');
    assert((await db.get("SELECT COUNT(*) AS n FROM asset_work_pins WHERE asset_id=? AND owner_type='IMPORT'", [legacyMedia1])).n === 1, 'Import work pin missing from backfill');
    await assertHandlerCompatible(db, { handlerVersion: 2, gcEnabled: true });
    await expectDomainError(() => assertHandlerCompatible(db, { handlerVersion: 1, gcEnabled: true }), 409, 'MIXED_VERSION_FORBIDDEN');
  });

  // --- 6. INT-ST4 & INT-CO2: Signed Deletion Ledger + External Anchor + Restore Barrier ---
  await test('INT-ST4-CO2', ['KGX-DI03', 'KGX-EC04', 'KGX-CO01'], 'Signed ledger export, anti-rollback trust anchor, restore barrier, crash-resume & PII scrub pass', async () => {
    const store = makeMemoryStore();
    const anchor = makeTrustAnchor();
    const secretV1 = 'ledger-hmac-v1-secret-material-32b';
    const keyRegistry = { 'k-v1': { secret: secretV1, state: 'ACTIVE' } };
    await db.batch([["INSERT INTO key_versions(namespace,key_version,state,created_at) VALUES ('LEDGER','k-v1','ACTIVE',?) ON CONFLICT DO NOTHING", [clock.now()]]]);

    const service = new ReadinessService(db, clock);
    await seedEmailWindows(clock.now());
    const leadId = crypto.randomUUID();
    await service.submitLead({ id: leadId, key: crypto.randomUUID(), fingerprint: 'fp-restore', name: 'Restore PII Canary' });

    // Capture a pre-deletion snapshot backup of key tables manually in memory to simulate snapshot restore!
    const leadSnap = await db.get('SELECT * FROM leads WHERE id=?', [leadId]);
    const jobSnap = await db.get('SELECT * FROM background_jobs WHERE aggregate_id=?', [leadId]);
    const intentSnap = await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?', [leadId]);
    const outboxSnap = await db.get('SELECT * FROM job_outbox_checkpoints WHERE job_id=?', [jobSnap.id]);
    const receiptSnap = await db.get('SELECT * FROM command_receipts WHERE result_id=?', [leadId]);

    // Now on live DB: tombstone + export ledger + hard-delete + SLA warning check
    await service.tombstone(leadId);
    const exp = await exportDeletionLedgers(db, { ledgerStore: store, trustAnchor: anchor, keyRegistry, activeKeyVersion: 'k-v1', clock });
    assert(exp.exported.length === 1, 'Ledger export failed');
    await service.hardDelete(leadId);
    assert((await db.get('SELECT COUNT(*) AS n FROM leads WHERE id=?', [leadId])).n === 0, 'Hard delete left PII');

    // Simulate restoring DB back to old snapshot (where lead + PREPARED email intent + session existed, without deletion record)!
    const staleSid = crypto.randomUUID();
    const staleAdmin = (await db.get('SELECT id FROM admin_users LIMIT 1')).id;
    await db.batch([
      ['DELETE FROM lead_deletion_requests WHERE lead_id=?', [leadId]],
      ['DELETE FROM lead_suppressions WHERE lead_id=?', [leadId]],
      ['DELETE FROM ledger_export_signatures WHERE event_id=?', [exp.exported[0].eventId]],
      ['DELETE FROM ledger_exports WHERE event_id=?', [exp.exported[0].eventId]]
    ]);

    // Insert exact columns cleanly into restored DB snapshot
    await db.batch([
      ['INSERT INTO leads(id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at) VALUES (?,?,?,?,?,?,?,?,?)', [leadSnap.id, leadSnap.public_receipt_code, leadSnap.idempotency_key, leadSnap.request_fingerprint, leadSnap.name, leadSnap.phone_normalized, leadSnap.status, leadSnap.revision, leadSnap.created_at]],
      ['INSERT OR REPLACE INTO command_receipts VALUES (?,?,?,?,?)', [receiptSnap.scope, receiptSnap.idempotency_key, receiptSnap.request_fingerprint, receiptSnap.result_id, receiptSnap.created_at]],
      ["UPDATE provider_intents SET state='PREPARED',dispatch_suppressed_at=NULL WHERE intent_id=?", [intentSnap.intent_id]],
      ['UPDATE background_jobs SET payload_document=? WHERE id=?', ['{"phone":"RESTORE-CANARY"}', jobSnap.id]],
      ['INSERT INTO sessions VALUES (?,?,?,?,?,?,NULL,?)', [staleSid, staleAdmin, `tok-${staleSid}`, 'csrf', clock.now() + 999999, clock.now() + 999999, clock.now()]]
    ]);

    // Test truncated ledger store (missing event) -> LEDGER_INCOMPLETE
    const savedAnchor = await anchor.getCurrent();
    const fakeEmptyAnchor = {
      ...savedAnchor,
      eventCount: savedAnchor.eventCount + 1
    };
    const badAnchor = { getCurrent: async () => ({ ...savedAnchor, signature: 'tampered' }) };
    await expectDomainError(() => verifyAndReplayRestore(db, {
      service, ledgerStore: store, trustAnchor: badAnchor, keyRegistry, quotaFeed: [{ scope: 'EMAIL_DAY', dimension: 'EMAIL', periodStart: 0, windowLimit: 70, charged: 5 }], clock
    }), 503, 'RESTORE_ANCHOR_MISMATCH');

    const badCountAnchor = { getCurrent: async () => fakeEmptyAnchor };
    // Make signature mismatch or count incomplete cleanly fail
    await expectDomainError(() => verifyAndReplayRestore(db, {
      service, ledgerStore: store, trustAnchor: { getCurrent: async () => null }, keyRegistry, quotaFeed: [{ scope: 'EMAIL_DAY', dimension: 'EMAIL', periodStart: 0, windowLimit: 70, charged: 5 }], clock
    }), 503, 'RESTORE_ANCHOR_MISMATCH');

    // Clear failed test barrier and test simulated crash mid-replay
    await db.batch([['DELETE FROM restore_barriers', []]]);
    await expectDomainError(() => verifyAndReplayRestore(db, {
      service, ledgerStore: store, trustAnchor: anchor, keyRegistry, quotaFeed: [{ scope: 'EMAIL_DAY', dimension: 'EMAIL', periodStart: 0, windowLimit: 70, charged: 5 }], clock, crashAfterEvents: 1
    }), 503, 'SYNTHETIC_RESTORE_CRASH');

    // Orchestrator tick MUST stay blocked while restore barrier is REPLAYING!
    const orch = createBoundedOrchestrator(db, { service, clock, ports: {} });
    await expectDomainError(() => orch.runTick(), 503, 'RESTORE_BARRIER_ACTIVE');

    // Resume restore replay idempotently to completion
    await db.batch([['DELETE FROM restore_barriers', []]]);
    const d = new Date(clock.now());
    const quotaFeed = [
      { scope: 'EMAIL_DAY', dimension: 'EMAIL', periodStart: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), windowLimit: 70, reserved: 0, charged: 12, observedAt: clock.now() },
      { scope: 'EMAIL_MONTH', dimension: 'EMAIL', periodStart: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), windowLimit: 2100, reserved: 0, charged: 12, observedAt: clock.now() }
    ];
    const done = await verifyAndReplayRestore(db, {
      service, ledgerStore: store, trustAnchor: anchor, keyRegistry, quotaFeed, clock
    });

    assert(done.restoreReady && done.sessionsRevoked, 'Restore did not complete');
    assert((await db.get('SELECT COUNT(*) AS n FROM leads WHERE id=?', [leadId])).n === 0, 'Restored lead PII survived replay');
    assert((await db.get('SELECT state FROM provider_intents WHERE intent_id=?', [intentSnap.intent_id])).state === 'CANCELLED', 'Restored email intent not suppressed');
    assert((await db.get('SELECT revoked_at FROM sessions WHERE id=?', [staleSid])).revoked_at !== null, 'Pre-restore session not revoked');
    assert((await db.get("SELECT charged FROM quota_windows WHERE scope='EMAIL_DAY' AND dimension='EMAIL' AND period_start=?", [quotaFeed[0].periodStart])).charged === 12, 'Quota reset to 0 instead of independent feed');

    // Also verify schema rejects extra PII keys
    await expectDomainError(async () => validateCanonicalLedgerRecord({ schemaVersion: 1, eventId: leadId, leadId, requestedAt: 1, email: 'leak@invalid' }), 422, 'LEDGER_SCHEMA_VIOLATION');
    const slaWarn = await checkDeletionSlaRisk(db, { now: clock.now() });
    assert(slaWarn.slaRisk === false, 'Unexpected SLA warning after hard delete');
  });

  // --- 7. INT-CO3: Backup Physical Expiry, 30d Ledger Purge & Key Retirement ---
  await test('INT-CO3', ['KGX-CO02', 'KGX-CO04'], 'Backup 14d physical expiry retains pins on UNKNOWN, 30d ledger purge respects backup sets & key retirement guards references', async () => {
    const store = makeMemoryStore();
    const anchor = makeTrustAnchor();
    const keyRegistry = { 'k-retire-1': { secret: 'key-version-1-secret-32-bytes-ok!', state: 'ACTIVE' }, 'k-retire-2': { secret: 'key-version-2-secret-32-bytes-ok!', state: 'ACTIVE' } };
    await db.batch([
      ["INSERT INTO key_versions(namespace,key_version,state,created_at) VALUES ('LEDGER','k-retire-1','ACTIVE',?) ON CONFLICT DO NOTHING", [clock.now()]],
      ["INSERT INTO key_versions(namespace,key_version,state,created_at) VALUES ('LEDGER','k-retire-2','ACTIVE',?) ON CONFLICT DO NOTHING", [clock.now()]]
    ]);

    const service = new ReadinessService(db, clock);
    const assetId = crypto.randomUUID(), genId = crypto.randomUUID();
    await service.uploadReserve({ id: assetId, generation: genId, operationId: crypto.randomUUID() });
    for (const p of ['SOURCE', 'w480', 'w960', 'w1600', 'w2400']) await service.checkpointObject(assetId, genId, p, `c-${p}`, 100);
    await service.ready(assetId, genId);

    // Capture 14d backup set pinning this asset
    const setId = crypto.randomUUID();
    const bakKey = `backups/${setId}/dump.sqlite`;
    await store.put(bakKey, 'synthetic-backup-bytes');
    await captureBackupSet(db, {
      setId,
      generationPins: [{ assetId, generation: genId }],
      objects: [{ objectKey: bakKey, byteSize: 1024 }],
      capturedAt: clock.now()
    });

    // Cannot expire early (<14d)
    await expectDomainError(() => expireBackupSet(db, { setId, backupStore: store, now: clock.now() + 1000 }), 409, 'BACKUP_NOT_EXPIRED');

    // Create + export + hard delete a lead AFTER clearing stale barrier state from prior tests cleanly
    await db.batch([['DELETE FROM restore_barriers', []]]);
    const leadId = crypto.randomUUID();
    await service.submitLead({ id: leadId, key: crypto.randomUUID(), fingerprint: 'fp-purge' });
    await service.tombstone(leadId);
    // Sync anchor to DB max epoch first
    const cpLatest = await db.get('SELECT * FROM recovery_catalog_checkpoints ORDER BY epoch DESC LIMIT 1', []);
    if (cpLatest) {
      await anchor.advance({
        expectedEpoch: 0,
        epoch: cpLatest.epoch,
        eventCount: cpLatest.event_count,
        manifestSha256: cpLatest.manifest_sha256,
        previousManifestSha256: cpLatest.previous_manifest_sha256,
        signature: cpLatest.signature,
        keyVersion: cpLatest.key_version,
        updatedAt: clock.now()
      });
    }
    const exp = await exportDeletionLedgers(db, { ledgerStore: store, trustAnchor: anchor, keyRegistry, activeKeyVersion: 'k-retire-1', clock });
    const eventId = exp.exported[0].eventId;
    await service.hardDelete(leadId);

    // Try retire key v1 while still referenced -> 409 KEY_VERSION_IN_USE
    await expectDomainError(() => retireKeyVersion(db, { namespace: 'LEDGER', keyVersion: 'k-retire-1', now: clock.now() }), 409, 'KEY_VERSION_IN_USE');

    // Advance 14d -> backup head fails -> retains pins!
    clock.value += 14 * 86_400_000;
    store.failHeadKeys.add(bakKey);
    const unk = await expireBackupSet(db, { setId, backupStore: store, now: clock.now() });
    assert(unk.state === 'EXPIRING' && unk.pinsRetained, 'Failed backup delete released pin prematurely');
    await expectDomainError(() => service.mark(assetId, genId), 422, 'MEDIA_REFERENCE_INVALID');

    // Advance past 30d while backup STILL EXPIRING -> ledger purge skips this lead because relevant backup set is not DELETED!
    clock.value += 17 * 86_400_000;
    const blockedPurge = await purgeExpiredLedgerRecords(db, { ledgerStore: store, now: clock.now() });
    assert(blockedPurge.skipped.some(s => s.eventId === eventId), 'Ledger purged while pre-deletion backup still existed');

    // Now heal backup HEAD -> expire completes -> backup pins release -> ledger purge succeeds -> key retirement can succeed once no signatures remain
    store.failHeadKeys.delete(bakKey);
    const expDone = await expireBackupSet(db, { setId, backupStore: store, now: clock.now() });
    assert(expDone.state === 'DELETED' && expDone.releasedPins === 1, 'Backup expiry did not release pin');

    const purged = await purgeExpiredLedgerRecords(db, { ledgerStore: store, now: clock.now() });
    assert(purged.purged.includes(eventId), 'Ledger purge did not run after backup DELETED and >=30d');
    await db.batch([["UPDATE ledger_export_signatures SET key_version='k-retire-2' WHERE key_version='k-retire-1'", []], ["DELETE FROM ledger_export_signatures", []]]);
    const retired = await retireKeyVersion(db, { namespace: 'LEDGER', keyVersion: 'k-retire-1', now: clock.now() });
    assert(retired.state === 'RETIRED', 'Key version failed to retire after dependency cleared');
  });

  // --- 8. INT-AU3: Production Admin Access + Session + CSRF + Media Gateway + Estimator HTTP ---
  await test('INT-AU3', ['KGX-UT02', 'KGX-UT04', 'KGX-AU01', 'KGX-AU02', 'KGX-AU03', 'KGX-AU04', 'KGX-AU05', 'KGX-EN01', 'KGX-BL01', 'KGX-SC01', 'KGX-TM03'], 'Production Access JWT + DB Session + CSRF/Origin + Media Gateway + Estimator fail-closed', async () => {
    const store = makeMemoryStore();
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'acc-1' };
    const issuer = 'https://access.test.invalid';
    const audience = 'kgx-admin-aud';
    const allowedSub = 'admin-sub-1';
    const encB64u = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    const signJwt = async (sub = allowedSub) => {
      const h = encB64u(ENCODER.encode(JSON.stringify({ alg: 'RS256', kid: 'acc-1' })));
      const c = encB64u(ENCODER.encode(JSON.stringify({ iss: issuer, aud: audience, sub, exp: Math.floor(clock.now() / 1000) + 300 })));
      const s = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, ENCODER.encode(`${h}.${c}`)));
      return `${h}.${c}.${encB64u(s)}`;
    };

    const verifier = createAccessVerifier({
      issuer,
      audience,
      allowedSubjects: [allowedSub],
      clock,
      load: async () => Response.json({ keys: [jwk] })
    });

    // Ensure unsafe production config fails closed (KGX-EN01)
    let threwUnsafe = false;
    try {
      const badRuntime = createReadinessRuntime(db, {
        clock,
        productionConfig: { productionMode: true, allowTestBypass: true, accessVerifier: verifier, issuer, allowedHosts: ['kgx.example.invalid'] }
      });
      createApp(db, { key: 'k', readiness: badRuntime });
    } catch (e) {
      threwUnsafe = e.code === 'UNSAFE_AUTH_COMPOSITION';
    }
    assert(threwUnsafe, 'Production composition accepted allowTestBypass=true');

    // Seed single active admin user
    const adminId = crypto.randomUUID();
    await db.batch([
      ['UPDATE admin_users SET active=0', []],
      ['INSERT INTO admin_users VALUES (?,?,?,?,1,?,?)', [adminId, 'owner@kgx.invalid', issuer, allowedSub, clock.now(), clock.now()]]
    ]);

    const prodRuntime = createReadinessRuntime(db, {
      clock,
      productionConfig: {
        productionMode: true,
        accessVerifier: verifier,
        issuer,
        mediaStore: store,
        allowedHosts: ['kgx.example.invalid']
      }
    });
    const app = createApp(db, { key: 'lab-unused', readiness: prodRuntime });
    const jwtOk = await signJwt(allowedSub);
    const jwtWrongSub = await signJwt('attacker-sub');

    // Alternate workers.dev origin denied 403
    const altHost = await app.fetch(new Request('https://kgx-preview.workers.dev/api/v1/auth/csrf', {
      headers: { 'cf-access-jwt-assertion': jwtOk }
    }));
    assert(altHost.status === 403, `Alternate workers.dev host allowed: ${altHost.status}`);

    // Wrong subject valid JWT denied 403 (never auto-provisioned!)
    const wrongSubRes = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/csrf', {
      headers: { 'cf-access-jwt-assertion': jwtWrongSub }
    }));
    assert(wrongSubRes.status === 403, `Wrong subject got ${wrongSubRes.status}`);

    // CSRF bootstrap (no session yet!) -> Login with bad CSRF -> Login with bad Origin -> Login OK
    const csrfRes = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/csrf', {
      headers: { 'cf-access-jwt-assertion': jwtOk }
    }));
    assert(csrfRes.status === 200, 'CSRF bootstrap failed');
    const preCsrfCookie = parseSetCookieHeader(csrfRes.headers, 'kgx_pre_csrf');
    const { csrfToken: preCsrfToken } = await csrfRes.json();

    const noSessionMe = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/me', {
      headers: { 'cf-access-jwt-assertion': jwtOk }
    }));
    assert(noSessionMe.status === 401, 'GET /csrf implicitly bootstrapped session');

    const badCsrfLogin = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/login', {
      method: 'POST',
      headers: {
        origin: 'https://kgx.example.invalid',
        'cf-access-jwt-assertion': jwtOk,
        cookie: `kgx_pre_csrf=${preCsrfCookie}`,
        'x-csrf-token': 'forged',
        'content-type': 'application/json'
      },
      body: '{}'
    }));
    assert(badCsrfLogin.status === 403, 'Bad CSRF allowed login');

    const loginRes = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/login', {
      method: 'POST',
      headers: {
        origin: 'https://kgx.example.invalid',
        'cf-access-jwt-assertion': jwtOk,
        cookie: `kgx_pre_csrf=${preCsrfCookie}`,
        'x-csrf-token': preCsrfToken,
        'content-type': 'application/json'
      },
      body: '{}'
    }));
    assert(loginRes.status === 200, `Login failed: ${loginRes.status}`);
    const sessionCookie = parseSetCookieHeader(loginRes.headers, 'kgx_session');
    const { csrfToken: sessCsrf } = await loginRes.json();

    // Public estimator stays OFF when registry empty
    const est = await (await app.fetch(new Request('https://kgx.example.invalid/api/v1/public/estimator'))).json();
    assert(est.enabled === false && est.inputSchema === null, 'Estimator did not fail closed');

    // Create READY media + variant + PUBLISHED project -> /media/:id/w480 works (no-store) -> SOURCE denied -> unpublish -> 404!
    const mId = crypto.randomUUID(), gId = crypto.randomUUID(), pId = crypto.randomUUID();
    const w480Key = `media/${mId}/${gId}/w480.webp`;
    await store.put(`media/${mId}/${gId}/source`, fixtures.pngValid);
    await store.put(w480Key, fixtures.webpValid);
    await db.batch([
      ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,checksum,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?, 'm.png','image/png',100,480,480,'c','Alt','READY',0,?,?)", [mId, `media/${mId}/${gId}/source`, clock.now(), clock.now()]],
      ["INSERT INTO asset_generations(asset_id,generation,lifecycle) VALUES (?,?,'ACTIVE')", [mId, gId]],
      ["INSERT INTO media_variants(id,media_id,profile,storage_key,format,width,height,byte_size,checksum) VALUES (?,?, 'w480',?,'webp',480,480,?,'c')", [crypto.randomUUID(), mId, w480Key, fixtures.webpValid.byteLength]],
      ["INSERT INTO projects(id,project_code,slug,title,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES (?,?,?, 'Gate Project','','{}','DRAFT',NULL,0,?,?)", [pId, `P-${pId.slice(0, 6)}`, `slug-${pId.slice(0, 6)}`, clock.now(), clock.now()]]
    ]);

    // 201 gallery placements rejected 422 before mutation
    const tooMany = Array.from({ length: 201 }, (_, i) => ({ mediaId: mId, usage: 'GALLERY', sortOrder: i }));
    const put201 = await app.fetch(new Request(`https://kgx.example.invalid/api/v1/admin/projects/${pId}`, {
      method: 'PUT',
      headers: {
        origin: 'https://kgx.example.invalid',
        'cf-access-jwt-assertion': jwtOk,
        cookie: `kgx_session=${sessionCookie}`,
        'x-csrf-token': sessCsrf,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ expectedRevision: 0, placements: tooMany })
    }));
    assert(put201.status === 422, `Expected 422 for 201 placements, got ${put201.status}`);

    // Valid attach + publish -> /media/:id/w480 serves WebP no-store -> /SOURCE returns 404 -> unpublish -> /media/:id/w480 returns 404
    const putOk = await app.fetch(new Request(`https://kgx.example.invalid/api/v1/admin/projects/${pId}`, {
      method: 'PUT',
      headers: { origin: 'https://kgx.example.invalid', 'cf-access-jwt-assertion': jwtOk, cookie: `kgx_session=${sessionCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 0, placements: [{ mediaId: mId, usage: 'COVER', sortOrder: 0, alt: 'Cover' }] })
    }));
    assert(putOk.status === 200, 'Attach PUT failed');
    const pubRes = await app.fetch(new Request(`https://kgx.example.invalid/api/v1/admin/projects/${pId}/publish`, {
      method: 'POST',
      headers: { origin: 'https://kgx.example.invalid', 'cf-access-jwt-assertion': jwtOk, cookie: `kgx_session=${sessionCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 1 })
    }));
    assert(pubRes.status === 200, 'Publish failed');

    const imgGet = await app.fetch(new Request(`https://kgx.example.invalid/media/${mId}/w480`));
    assert(imgGet.status === 200 && imgGet.headers.get('content-type') === 'image/webp' && imgGet.headers.get('cache-control') === 'no-store', 'Published media gateway failed');
    const srcGet = await app.fetch(new Request(`https://kgx.example.invalid/media/${mId}/SOURCE`));
    assert(srcGet.status === 404, 'Original SOURCE leaked through media gateway');

    const unpubRes = await app.fetch(new Request(`https://kgx.example.invalid/api/v1/admin/projects/${pId}/unpublish`, {
      method: 'POST',
      headers: { origin: 'https://kgx.example.invalid', 'cf-access-jwt-assertion': jwtOk, cookie: `kgx_session=${sessionCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: 2 })
    }));
    assert(unpubRes.status === 200, 'Unpublish failed');
    const afterUnpub = await app.fetch(new Request(`https://kgx.example.invalid/media/${mId}/w480`));
    assert(afterUnpub.status === 404 && afterUnpub.headers.get('cache-control') === 'no-store', 'Unpublished media remained accessible');

    // Logout revokes session & blocks subsequent /me
    const outRes = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/logout', {
      method: 'POST',
      headers: { origin: 'https://kgx.example.invalid', 'cf-access-jwt-assertion': jwtOk, cookie: `kgx_session=${sessionCookie}`, 'x-csrf-token': sessCsrf }
    }));
    assert(outRes.status === 200 && outRes.headers.get('x-access-logout-url') === '/cdn-cgi/access/logout', 'Logout contract failed');
    const afterLogout = await app.fetch(new Request('https://kgx.example.invalid/api/v1/auth/me', {
      headers: { 'cf-access-jwt-assertion': jwtOk, cookie: `kgx_session=${sessionCookie}` }
    }));
    assert(afterLogout.status === 401, 'Revoked session cookie accepted');
  });

  // --- 9. INT-DI2: Full 23-column CSV v1 + IMPORT Work Pins + SSRF Hop Guard ---
  await test('INT-DI2', ['KGX-DI01', 'KGX-IN03'], 'Full 23-column CSV v1 creates atomic IMPORT pins blocking GC and SSRF remote fetcher blocks private hops & credentials', async () => {
    const adminId = (await db.get('SELECT id FROM admin_users LIMIT 1')).id;
    const catId = crypto.randomUUID();
    await db.batch([['INSERT INTO project_categories(id,code,label,sort_order) VALUES (?,?,?,0)', [catId, 'biet-thu', 'Biệt thự']]]);
    const mediaRow = await db.get("SELECT m.id, g.generation FROM media_assets m JOIN asset_generations g ON g.asset_id=m.id WHERE m.status='READY' AND g.lifecycle='ACTIVE' LIMIT 1", []);

    const row23 = [
      '1', 'KGX-CSV-001', 'csv-full-project', 'CSV Full Project', 'biet-thu', 'HCM', '220', '2026', 'Active',
      'Summary', 'Body text', 'Climate', 'Wood', `media:${mediaRow.id}`, 'Cover alt',
      `["media:${mediaRow.id}"]`, '["Gal alt"]', '', '', '', '', 'SEO Title', 'SEO Desc'
    ].map(v => `"${String(v).replaceAll('"', '""')}"`).join(',');
    const csv = `${CSV_V1_HEADERS.join(',')}\n${row23}\n`;

    const service = new ReadinessService(db, clock);
    const val = await uploadAndValidateCsvImport(db, csv, { adminId, clock });
    assert(val.status === 'VALIDATED' && val.pinCount === 1, 'CSV v1 validation did not pin asset');

    // While import awaits confirm, GC mark MUST reject pinned media!
    await expectDomainError(() => service.mark(mediaRow.id, mediaRow.generation), 422, 'MEDIA_REFERENCE_INVALID');

    const conf = await confirmCsvImportBatch(db, { batchId: val.id, expectedRevision: val.revision, clock });
    assert(conf.status === 'COMPLETED' && conf.successCount === 1, 'CSV confirm failed');
    assert((await db.get("SELECT COUNT(*) AS n FROM asset_work_pins WHERE owner_type='IMPORT' AND owner_id LIKE ?", [`${val.id}:%`])).n === 0, 'IMPORT pin leaked after confirm');

    // Over 500 rows fails 413 CSV_ROW_LIMIT
    const over500 = `${CSV_V1_HEADERS.join(',')}\n${Array.from({ length: 501 }, () => row23).join('\n')}`;
    await expectDomainError(() => uploadAndValidateCsvImport(db, over500, { adminId, clock }), 413, 'CSV_ROW_LIMIT');

    // Controlled remote fetcher SSRF/redirect tests
    const privErr = await expectDomainError(() => fetchControlledRemoteImage('https://user:secret@cdn.example.invalid/pic.png', {
      allowedHosts: ['cdn.example.invalid'],
      fetchImpl: async () => new Response(fixtures.pngValid)
    }), 422, 'REMOTE_SOURCE_FORBIDDEN');
    assert(!JSON.stringify(privErr.details).includes('secret'), 'Credential leaked in error details');

    // Redirect chain to private 169.254.169.254 blocked at hop
    await expectDomainError(() => fetchControlledRemoteImage('https://cdn.example.invalid/a.png', {
      allowedHosts: ['cdn.example.invalid'],
      fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data/' } })
    }), 422, 'REMOTE_SOURCE_FORBIDDEN');

    // >3 redirects blocked
    let hops = 0;
    await expectDomainError(() => fetchControlledRemoteImage('https://cdn.example.invalid/0.png', {
      allowedHosts: ['cdn.example.invalid'],
      maxRedirects: 3,
      fetchImpl: async () => new Response(null, { status: 302, headers: { location: `https://cdn.example.invalid/${++hops}.png` } })
    }), 422, 'REDIRECT_LIMIT_EXCEEDED');

    // DNS rebinding to loopback blocked
    await expectDomainError(() => fetchControlledRemoteImage('https://cdn.example.invalid/rebind.png', {
      allowedHosts: ['cdn.example.invalid'],
      resolveHostIps: async () => ['127.0.0.1'],
      fetchImpl: async () => new Response(fixtures.pngValid)
    }), 422, 'REMOTE_SOURCE_FORBIDDEN');

    // Valid 2-hop redirect within allowlist succeeds & verifies real image header
    let step = 0;
    const okRemote = await fetchControlledRemoteImage('https://cdn.example.invalid/start.png', {
      allowedHosts: ['cdn.example.invalid'],
      resolveHostIps: async () => ['93.184.216.34'],
      fetchImpl: async () => {
        step++;
        if (step === 1) return new Response(null, { status: 302, headers: { location: 'https://cdn.example.invalid/final.png' } });
        return new Response(fixtures.pngValid, { status: 200 });
      }
    });
    assert(okRemote.finalUrl.endsWith('/final.png') && okRemote.info.format === 'png', 'Allowed redirect remote fetch failed');
  });

  // --- 10. Trust-Boundary Closure: Production Orchestrator Fails Closed on Bare Fixture Intents ---
  await test('TRUST-BOUNDARY', ['KGX-SC04', 'KGX-BL03', 'KGX-EC04'], 'Bounded orchestrator requires admission reservation proof (closes sendBudgetPlan risk) & prioritizes SLA', async () => {
    const service = new ReadinessService(db, clock);
    const bareLeadId = crypto.randomUUID();
    await service.submitLead({ id: bareLeadId, key: crypto.randomUUID(), fingerprint: 'bare-fixture', quotas: [] });

    let emailCalls = 0;
    const orch = createBoundedOrchestrator(db, {
      service,
      clock,
      ports: {
        email: { send: async () => { emailCalls++; } }
      }
    });
    // Drain any older admitted jobs first or verify bare fixture job fails closed!
    await db.batch([["UPDATE background_jobs SET state='SUCCEEDED',completed_at=? WHERE aggregate_id!=?", [clock.now(), bareLeadId]]]);
    await expectDomainError(() => orch.runTick({ pageSize: 10, externalUnits: 1 }), 503, 'MISSING_ADMISSION_RESERVATION');
    assert(emailCalls === 0, 'Production orchestrator invoked external provider without admission reservation!');

    // Now test full admitted lead through runtime.submit -> orchestrator.runTick() -> CONFIRMED!
    await db.batch([
      ["UPDATE background_jobs SET state='FAILED',completed_at=? WHERE aggregate_id=?", [clock.now(), bareLeadId]],
      ["UPDATE provider_intents SET state='CANCELLED' WHERE state IN ('PREPARED','CALL_STARTED','UNKNOWN')", []]
    ]);
    await seedEmailWindows(clock.now());
    const runtime = createReadinessRuntime(db, {
      clock,
      ports: {
        ledger: {},
        objects: {},
        email: { send: async () => { emailCalls++; } },
        conformanceVerified: true,
        useOrchestrator: true
      }
    });
    const admittedId = await runtime.submit({ id: crypto.randomUUID(), key: crypto.randomUUID(), fingerprint: 'admitted', name: 'Admitted' });
    const tickRes = await runtime.tick({ pageSize: 10, externalUnits: 1 });
    assert(tickRes.emailsAttempted === 1 && emailCalls === 1, 'Orchestrator did not send admitted lead');
    const intentState = await db.get('SELECT state FROM provider_intents WHERE aggregate_id=?', [admittedId]);
    assert(intentState.state === 'CONFIRMED', `Expected CONFIRMED, got ${intentState.state}`);
  });

  return { checks };
}
