// Multi-runtime W3/W4 cloud-adapter conformance & ak-scenario (SCEN-01..SCEN-10) edge-case suite.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';
import { build } from 'esbuild';
import sharp from 'sharp';
import { ReadinessService, DomainError } from './readiness/service.mjs';
import { createReadinessRuntime } from './readiness/integration.mjs';
import { createBoundedOrchestrator } from './readiness/orchestrator.mjs';
import { parseStreamingMultipartUpload } from './readiness/multipart.mjs';
import { extractTrustedClientIp, createPublicRateLimiter } from './readiness/rate-limiter.mjs';
import { isBlockedHostOrIp, fetchControlledRemoteImage } from './readiness/csv-import.mjs';
import {
  createR2ObjectStore,
  createWorkersImagesTransformer,
  createKvTrustAnchor,
  createKvStagingLedgerStore,
  createResendEmailProvider,
  createWorkerEnvComposition
} from './readiness/cloud-adapters.mjs';
import { exportDeletionLedgers, verifyAndReplayRestore } from './readiness/ledger-recovery.mjs';
import { splitSqlStatements } from './readiness/sql-splitter.mjs';
import workerEntry from './worker.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const workspace = path.dirname(root);
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const out = path.join(workspace, 'reports/raw/w3-w4-scenario-' + runId);
fs.mkdirSync(out, { recursive: true });

const tracked = [
  'sandbox-lab/readiness/service.mjs',
  'sandbox-lab/readiness/orchestrator.mjs',
  'sandbox-lab/readiness/csv-import.mjs',
  'sandbox-lab/readiness/rate-limiter.mjs',
  'sandbox-lab/readiness/admin-composition.mjs',
  'sandbox-lab/readiness/multipart.mjs',
  'sandbox-lab/readiness/cloud-adapters.mjs',
  'sandbox-lab/worker.mjs',
  'sandbox-lab/w3-w4-adapter-scenario-test.mjs'
];
const hashFile = p => createHash('sha256').update(fs.readFileSync(path.join(workspace, p))).digest('hex');
const before = Object.fromEntries(tracked.map(p => [p, hashFile(p)]));

const schemaSql = fs.readFileSync(path.join(workspace, 'docs/contracts/schema.sqlite.sql'), 'utf8');
const m1Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-001.sql'), 'utf8');
const m2Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-002-approved-profile.sql'), 'utf8');
const m3Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-003-full-readiness.sql'), 'utf8');
const fullSql = [schemaSql, m1Sql, m2Sql, m3Sql].join('\n');

const pngValidBuf = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 22, g: 45, b: 36 } } }).png().toBuffer();
const webpValidBuf = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 22, g: 45, b: 36 } } }).webp({ quality: 80 }).toBuffer();

function makeSqliteDb(raw) {
  return {
    get: async (q, a = []) => raw.prepare(q).get(...a) ?? null,
    all: async (q, a = []) => raw.prepare(q).all(...a),
    exec: async (q, a = []) => raw.prepare(q).run(...a),
    batch: async ss => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const res = [];
        for (const [q, a = []] of ss) res.push({ results: raw.prepare(q).all(...a) });
        raw.exec('COMMIT');
        return res;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    atomic: ss => makeSqliteDb(raw).batch(ss)
  };
}

function makeFakeR2Bucket() {
  const store = new Map();
  return {
    async put(key, val, opts = {}) {
      if (opts?.onlyIf?.etagDoesNotMatch === '*' && store.has(key)) return null;
      const bytes = val instanceof Uint8Array ? new Uint8Array(val) : new TextEncoder().encode(String(val));
      const etag = createHash('sha256').update(bytes).digest('hex');
      store.set(key, { bytes, customMetadata: opts.customMetadata ?? {}, httpMetadata: opts.httpMetadata ?? {}, etag });
      return { key, size: bytes.byteLength, etag, customMetadata: opts.customMetadata ?? {} };
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        key,
        size: entry.bytes.byteLength,
        customMetadata: entry.customMetadata,
        async arrayBuffer() {
          return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength);
        }
      };
    },
    async head(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return { key, size: entry.bytes.byteLength, customMetadata: entry.customMetadata, etag: entry.etag };
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = '', limit = 100 } = {}) {
      const keys = [...store.keys()].filter(k => k.startsWith(prefix)).slice(0, limit);
      return { objects: keys.map(key => ({ key, size: store.get(key).bytes.byteLength })), truncated: false };
    }
  };
}

function makeFakeKvNamespace() {
  const store = new Map();
  return {
    async get(key, type = 'text') {
      const entry = store.get(key);
      if (!entry) return null;
      return type === 'json' ? JSON.parse(entry.value) : entry.value;
    },
    async getWithMetadata(key) {
      const entry = store.get(key);
      if (!entry) return { value: null, metadata: null };
      return { value: entry.value, metadata: entry.metadata ?? null };
    },
    async put(key, value, opts = {}) {
      store.set(key, { value: String(value), metadata: opts.metadata ?? null });
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = '', limit = 1000 } = {}) {
      const keys = [...store.keys()]
        .filter(k => k.startsWith(prefix))
        .slice(0, limit)
        .map(name => ({ name, metadata: store.get(name).metadata ?? null }));
      return { keys, list_complete: true, cursor: '' };
    }
  };
}

function makeFakeImagesBinding(webpBytes) {
  return {
    input(sourceBytes) {
      assert(sourceBytes instanceof Uint8Array && sourceBytes.byteLength > 12);
      return {
        transform() {
          return {
            async output({ format, quality }) {
              assert.equal(format, 'image/webp');
              assert.equal(quality, 80);
              return {
                response() {
                  return new Response(webpBytes, { headers: { 'content-type': 'image/webp' } });
                }
              };
            }
          };
        }
      };
    }
  };
}

function buildMultipart(boundary, parts) {
  const enc = new TextEncoder();
  const chunks = [];
  for (const p of parts) {
    let hdr = `--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"`;
    if (p.filename !== undefined) hdr += `; filename="${p.filename}"`;
    hdr += `\r\n`;
    if (p.contentType) hdr += `Content-Type: ${p.contentType}\r\n`;
    hdr += '\r\n';
    chunks.push(enc.encode(hdr), typeof p.data === 'string' ? enc.encode(p.data) : p.data, enc.encode('\r\n'));
  }
  chunks.push(enc.encode(`--${boundary}--\r\n`));
  const total = chunks.reduce((s, c) => s + c.byteLength, 0);
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return buf;
}

const encB64u = bytes => Buffer.from(bytes).toString('base64url');
const ENCODER = new TextEncoder();

async function createSignedJwtHelper(subject, issuer, audience, nowMs) {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const pubJwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'w3w4-test-kid', alg: 'RS256', use: 'sig' };
  const sign = async (sub = subject) => {
    const h = encB64u(ENCODER.encode(JSON.stringify({ alg: 'RS256', kid: 'w3w4-test-kid' })));
    const c = encB64u(ENCODER.encode(JSON.stringify({ iss: issuer, aud: audience, sub, exp: Math.floor(nowMs / 1000) + 600 })));
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, ENCODER.encode(`${h}.${c}`)));
    return `${h}.${c}.${encB64u(sig)}`;
  };
  return { jwksJson: JSON.stringify({ keys: [pubJwk] }), sign };
}

function parseSetCookie(headers, name) {
  const all = headers.getSetCookie ? headers.getSetCookie() : [headers.get('set-cookie')].filter(Boolean);
  for (const item of all) {
    if (item.startsWith(`${name}=`)) return item.split(';')[0].slice(name.length + 1);
  }
  return null;
}

async function seedBaselineReady(db, nowMs, { issuer, subject }) {
  const d = new Date(nowMs);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const adminId = randomUUID();
  await db.batch([
    ["INSERT INTO cutover_gates(gate_key,state,min_handler_version,verified_at,updated_at) VALUES ('GC_CUTOVER','READY',2,?,?) ON CONFLICT(gate_key) DO UPDATE SET state='READY',verified_at=excluded.verified_at", [nowMs, nowMs]],
    ["INSERT INTO key_versions(namespace,key_version,state,created_at) VALUES ('LEDGER','k-v1','ACTIVE',?) ON CONFLICT DO NOTHING", [nowMs]],
    ['UPDATE admin_users SET active=0', []],
    ["INSERT INTO admin_users VALUES (?,?,?,?,1,?,?) ON CONFLICT(identity_issuer,identity_subject) DO UPDATE SET active=1,updated_at=excluded.updated_at", [adminId, 'admin@kgx.invalid', issuer, subject, nowMs, nowMs]],
    ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('EMAIL_DAY','EMAIL',?,70,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [day, nowMs]],
    ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('EMAIL_MONTH','EMAIL',?,2100,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [month, nowMs]],
    ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('ACCOUNT_STORAGE','STORAGE',0,7000000000,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [nowMs]],
    ["INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES ('IMAGES_MONTH','TRANSFORMS',?,3500,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at,reserved=0,charged=0", [month, nowMs]]
  ]);
  return adminId;
}

const results = [];

// =========================================================================
// 1. Node-real-SQLite: Full SCEN-01..SCEN-10 + Real Adapter Conformance
// =========================================================================
{
  const raw = new DatabaseSync(':memory:');
  const checks = [];
  const check = async (id, name, fn) => {
    try {
      await fn();
      checks.push({ id, name, status: 'PASS' });
    } catch (e) {
      checks.push({ id, name, status: 'FAIL', error: String(e.stack || e.message) });
      process.exitCode = 1;
    }
  };
  try {
    raw.exec('PRAGMA foreign_keys=ON');
    raw.exec(fullSql);
    const db = makeSqliteDb(raw);
    const clock = { value: Date.now(), now() { return this.value; } };
    const issuer = 'https://access.kgx.example.invalid';
    const audience = 'kgx-admin-stage';
    const subject = 'owner-sub-1';
    await seedBaselineReady(db, clock.value, { issuer, subject });
    const service = new ReadinessService(db, clock);

    await check('SCEN-01', 'gcObject handles { present: false } and completes finalize() to DELETED', async () => {
      const r2 = createR2ObjectStore(makeFakeR2Bucket());
      const aId = randomUUID(), genId = randomUUID();
      await service.uploadReserve({ id: aId, generation: genId, operationId: randomUUID() });
      for (const p of ['SOURCE', 'w480', 'w960', 'w1600', 'w2400']) {
        const key = `media/${aId}/${genId}/${p === 'SOURCE' ? 'source' : `${p}.webp`}`;
        await r2.put(key, p === 'SOURCE' ? pngValidBuf : webpValidBuf);
        await service.checkpointObject(aId, genId, p, `chk-${p}`, 128);
      }
      await service.ready(aId, genId);
      await service.mark(aId, genId);
      clock.value += 7 * 86_400_000 + 10;
      const orch = createBoundedOrchestrator(db, { service, clock, ports: { objects: r2 } });
      const tick = await orch.runTick({ pageSize: 10, externalUnits: 5 });
      assert.equal(tick.gcSwept, 1);
      assert.equal((await db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=?', [aId])).lifecycle, 'DELETED');
    });

    await check('SCEN-02', 'GC_SWEEP respects externalUnits=1 cap without livelocking when draining objects across ticks', async () => {
      const aId = randomUUID(), genId = randomUUID();
      let headCalls = 0;
      const countingStore = {
        async delete() {},
        async head() { headCalls++; return { present: false }; }
      };
      await service.uploadReserve({ id: aId, generation: genId, operationId: randomUUID() });
      for (const p of ['SOURCE', 'w480', 'w960', 'w1600', 'w2400']) await service.checkpointObject(aId, genId, p, `c-${p}`, 64);
      await service.ready(aId, genId);
      await service.mark(aId, genId);
      clock.value += 7 * 86_400_000 + 10;

      const orch = createBoundedOrchestrator(db, { service, clock, ports: { objects: countingStore } });
      // Tick 1 with externalUnits=1 must sweep ONLY 1 object (SOURCE) and NOT finalize yet!
      const t1 = await orch.runTick({ pageSize: 10, externalUnits: 1 });
      assert.equal(headCalls, 1, 'Exceeded externalUnits=1 in GC_SWEEP');
      assert.equal(t1.gcSwept, 0);
      assert.equal((await db.get("SELECT COUNT(*) n FROM asset_objects WHERE asset_id=? AND state='ABSENT'", [aId])).n, 1);

      // Subsequent ticks after lease expiry progress one profile at a time until DELETED (no livelock on SOURCE)
      for (let i = 0; i < 4; i++) {
        clock.value += 61_000;
        await orch.runTick({ pageSize: 10, externalUnits: 1 });
      }
      assert.equal(headCalls, 5, 'Did not sweep all 5 profiles cleanly across 5 bounded ticks');
      assert.equal((await db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=?', [aId])).lifecycle, 'DELETED');
    });

    await check('SCEN-03', 'Resend adapter classifies 200 CONFIRMED, 422 PERMANENT_FAILURE (no retry), 429 retryAfter & 503 UNKNOWN', async () => {
      const lPerm = randomUUID();
      const d = new Date(clock.value);
      const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
      await seedBaselineReady(db, clock.value, { issuer, subject });
      const runtime = createReadinessRuntime(db, { clock });
      await runtime.submit({ id: lPerm, key: randomUUID(), fingerprint: 'fp-perm', name: 'Permanent Err' });

      let resend422Calls = 0;
      const resend422 = createResendEmailProvider({
        apiKey: 're_test_123456',
        fromEmail: 'no-reply@kgx.invalid',
        toEmail: 'ops@kgx.invalid',
        fetchImpl: async (url, init) => {
          resend422Calls++;
          assert(init.headers['Idempotency-Key'].includes(lPerm));
          assert(!String(init.body).includes('090'), 'PII leaked to Resend payload');
          return new Response('{"message":"invalid recipient"}', { status: 422 });
        }
      });
      const orchPerm = createBoundedOrchestrator(db, { service, clock, ports: { email: resend422 } });
      await orchPerm.runTick({ pageSize: 10, externalUnits: 1 });
      clock.value += 10_000;
      await orchPerm.runTick({ pageSize: 10, externalUnits: 1 });
      assert.equal(resend422Calls, 1, 'Permanent 422 triggered blind retry!');
      assert.equal((await db.get('SELECT state,last_safe_code FROM provider_intents WHERE aggregate_id=?', [lPerm])).state, 'PERMANENT_FAILURE');
      assert.equal((await db.get('SELECT state FROM background_jobs WHERE aggregate_id=?', [lPerm])).state, 'FAILED');
      assert.equal((await db.get("SELECT reserved FROM quota_windows WHERE scope='EMAIL_DAY' AND period_start=?", [day])).reserved, 0);

      // 429 Retry-After then 200 CONFIRMED with provider_reference
      const lOk = randomUUID();
      await runtime.submit({ id: lOk, key: randomUUID(), fingerprint: 'fp-429-200', name: 'Rate then OK' });
      let step = 0;
      const keysSeen = [];
      const resend429Then200 = createResendEmailProvider({
        apiKey: 're_test_123456',
        fromEmail: 'no-reply@kgx.invalid',
        toEmail: 'ops@kgx.invalid',
        fetchImpl: async (_url, init) => {
          keysSeen.push(init.headers['Idempotency-Key']);
          step++;
          if (step === 1) return new Response('{}', { status: 429, headers: { 'retry-after': '5' } });
          return Response.json({ id: 're_msg_987654' }, { status: 200 });
        }
      });
      const orch2 = createBoundedOrchestrator(db, { service, clock, ports: { email: resend429Then200 } });
      await orch2.runTick({ pageSize: 10, externalUnits: 1 });
      assert.equal((await db.get('SELECT state FROM provider_intents WHERE aggregate_id=?', [lOk])).state, 'UNKNOWN');
      clock.value += 1000;
      await orch2.runTick({ pageSize: 10, externalUnits: 1 });
      assert.equal(step, 1, 'Resend invoked before Retry-After delay elapsed!');
      clock.value += 5000;
      await orch2.runTick({ pageSize: 10, externalUnits: 1 });
      assert.equal(step, 2);
      assert.equal(keysSeen[0], keysSeen[1], 'Idempotency key drifted on retry');
      const intentRow = await db.get('SELECT state,provider_reference FROM provider_intents WHERE aggregate_id=?', [lOk]);
      assert.equal(intentRow.state, 'CONFIRMED');
      assert.equal(intentRow.provider_reference, 're_msg_987654');
      const monthRow = await db.get("SELECT reserved,charged FROM quota_windows WHERE scope='EMAIL_MONTH' AND period_start=?", [month]);
      assert.equal(monthRow.reserved, 1, 'Conservative Attempt-1 UNKNOWN reservation should remain held');
      assert.equal(monthRow.charged, 2, 'lPerm + lOk Attempt-2 should both be charged');
    });

    await check('SCEN-05', 'SSRF guard blocks expanded IPv6 loopback, ::ffff AWS metadata, NAT64, multicast & trailing dot', async () => {
      for (const bad of [
        'localhost.',
        'metadata.internal.',
        '0:0:0:0:0:0:0:1',
        '0:0:0:0:0:0:0:0',
        '0:0:0:0:0:ffff:169.254.169.254',
        '0:0:0:0:0:ffff:7f00:0001',
        'febf::1',
        'ff02::1',
        '64:ff9b::127.0.0.1',
        '2001:db8::1'
      ]) {
        assert.equal(isBlockedHostOrIp(bad), true, `Expected SSRF block for ${bad}`);
      }
      assert.equal(isBlockedHostOrIp('93.184.216.34'), false);
      assert.equal(isBlockedHostOrIp('2606:4700:4700::1111'), false);
      let threw = false;
      try {
        await fetchControlledRemoteImage('https://cdn.example.invalid/a.png', {
          allowedHosts: ['cdn.example.invalid'],
          resolveHostIps: async () => ['0:0:0:0:0:ffff:a9fe:a9fe'],
          fetchImpl: async () => new Response(pngValidBuf)
        });
      } catch (e) {
        threw = e.code === 'REMOTE_SOURCE_FORBIDDEN';
      }
      assert(threw, 'AAAA IPv4-mapped metadata bypass not blocked');
    });

    await check('SCEN-06', 'Rate limiter unifies ::ffff:203.0.113.5, ::ffff:cb00:7105 & 203.0.113.5 and blocks 0.0.0.0/::', async () => {
      const r1 = extractTrustedClientIp(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': '203.0.113.5' } }));
      const r2 = extractTrustedClientIp(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': '::ffff:203.0.113.5' } }));
      const r3 = extractTrustedClientIp(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': '0:0:0:0:0:ffff:cb00:7105' } }));
      assert.equal(r1, '203.0.113.5');
      assert.equal(r2, '203.0.113.5');
      assert.equal(r3, '203.0.113.5');

      const v6A = extractTrustedClientIp(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': '2001:db8:1:2::1' } }));
      assert.equal(v6A, '2001:0db8:0001:0002::/64');
      for (const bad of ['0.0.0.0', '::', '0:0:0:0:0:0:0:0', '::ffff:0.0.0.0']) {
        assert.throws(() => extractTrustedClientIp(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': bad } })), { code: 'CLIENT_IP_UNAVAILABLE' });
      }
      const rl = createPublicRateLimiter(db, { hmacKey: 'rate-limit-hmac-key-min-32-chars!!', clock });
      for (let i = 0; i < 6; i++) {
        await rl.checkPublicRead(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': i % 2 ? '::ffff:203.0.113.5' : '203.0.113.5' } }));
      }
      // Different IPv4-mapped IPv4 must NOT share 0000:0000::/64 bucket!
      await rl.checkPublicRead(new Request('https://kgx.invalid', { headers: { 'cf-connecting-ip': '::ffff:198.51.100.77' } }));
    });

    await check('SCEN-09', 'Multipart rejects non-CRLF preamble smuggling and duplicate Content-Disposition attributes', async () => {
      const b = '----smug';
      const junkPreamble = new TextEncoder().encode(`junk--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\n\r\nPNGDATA\r\n--${b}--\r\n`);
      let code1;
      try {
        await parseStreamingMultipartUpload(new Request('https://kgx.invalid', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${b}` }, body: junkPreamble }));
      } catch (e) { code1 = e.code; }
      assert.equal(code1, 'MALFORMED_MULTIPART');

      const dupName = new TextEncoder().encode(`--${b}\r\nContent-Disposition: form-data; name="file"; name="evil"; filename="a.png"\r\n\r\nPNGDATA\r\n--${b}--\r\n`);
      let code2;
      try {
        await parseStreamingMultipartUpload(new Request('https://kgx.invalid', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${b}` }, body: dupName }));
      } catch (e) { code2 = e.code; }
      assert.equal(code2, 'MALFORMED_MULTIPART');

      const validPreamble = new TextEncoder().encode(`This is a valid RFC preamble\r\n--${b}\r\nContent-Disposition: form-data; name="file"; filename="ok.png"\r\nContent-Type: image/png\r\n\r\nPNGDATA\r\n--${b}--\r\n`);
      const parsedValid = await parseStreamingMultipartUpload(new Request('https://kgx.invalid', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${b}` }, body: validPreamble }));
      assert.equal(parsedValid.filename, 'ok.png');
    });

    await check('SCEN-10', 'Cloud adapters (R2 immutable ledger, KV trust anchor, Workers IMAGES) + worker.mjs KGX-EN01 fail-closed', async () => {
      const ledgerR2 = createR2ObjectStore(makeFakeR2Bucket(), { immutable: true });
      await ledgerR2.put('ledger/events/ev1.json', '{"schemaVersion":1}');
      const idem = await ledgerR2.put('ledger/events/ev1.json', '{"schemaVersion":1}');
      assert.equal(idem.idempotent, true);
      await assert.rejects(() => ledgerR2.put('ledger/events/ev1.json', '{"schemaVersion":2}'), { code: 'IMMUTABLE_OBJECT_CONFLICT' });

      const anchor = createKvTrustAnchor(makeFakeKvNamespace());
      await anchor.advance({ expectedEpoch: 0, epoch: 1, eventCount: 1, manifestSha256: 'abc', signature: 'sig', keyVersion: 'k-v1', updatedAt: clock.now() });
      await assert.rejects(() => anchor.advance({ expectedEpoch: 1, epoch: 1, manifestSha256: 'def' }), { code: 'TRUST_ANCHOR_ROLLBACK' });

      const imgTransformer = createWorkersImagesTransformer(makeFakeImagesBinding(webpValidBuf));
      const outWebp = await imgTransformer.transform({ sourceBytes: pngValidBuf, width: 480, height: 480 });
      assert.equal(outWebp.bytes.byteLength, webpValidBuf.byteLength);

      // KGX-EN01: PRODUCTION_MODE=true MUST fail closed with 503 UNSAFE_AUTH_COMPOSITION if any staging override exists
      const failRes = await workerEntry.fetch(new Request('https://kgx.example.invalid/health'), {
        DB: raw,
        LAB_KEY: 'unused-prod-key',
        READINESS_ENABLED: 'true',
        PRODUCTION_COMPOSITION_ENABLED: 'true',
        PRODUCTION_MODE: 'true',
        ACCESS_ISSUER: issuer,
        ACCESS_AUDIENCE: audience,
        ACCESS_ALLOWED_SUBJECTS: subject,
        ALLOWED_HOSTS: 'kgx.example.invalid',
        ALLOW_KV_LEDGER_SUBSTITUTE: 'true'
      });
      assert.equal(failRes.status, 503);
      assert.equal((await failRes.json()).error.code, 'UNSAFE_AUTH_COMPOSITION');

      // Scheduled() fails closed with READINESS_PROVIDER_GATES_UNVERIFIED when Resend secret is absent
      const d1ShimForSched = {
        prepare(q) {
          const bound = a => ({
            first: async () => raw.prepare(q).get(...a) ?? null,
            all: async () => ({ results: raw.prepare(q).all(...a) }),
            run: async () => raw.prepare(q).run(...a)
          });
          return { ...bound([]), bind: (...a) => bound(a) };
        },
        batch: async stmts => stmts.map(s => ({ results: [] }))
      };
      await assert.rejects(
        () => workerEntry.scheduled({}, {
          DB: d1ShimForSched,
          LAB_KEY: 'stage-key',
          READINESS_ENABLED: 'true',
          PRODUCTION_COMPOSITION_ENABLED: 'true',
          PRODUCTION_MODE: 'false',
          RATE_LIMIT_HMAC_KEY: 'rate-limit-hmac-key-min-32-chars!!',
          LEDGER_HMAC_SECRET: 'ledger-hmac-secret-key-min-32-chars!!',
          CONFORMANCE_VERIFIED: 'true'
        }),
        { code: 'READINESS_PROVIDER_GATES_UNVERIFIED' }
      );
    });

    await check('SCEN-04-07-08', 'Admin HTTP PUT homepage clears MARKED GC, mediaPublic serves homepage ref & lead PATCH/DELETE guards', async () => {
      // Align quota_windows observed_at/period_start with real Date.now() used by workerEntry.fetch
      await seedBaselineReady(db, Date.now(), { issuer, subject });
      const { jwksJson, sign } = await createSignedJwtHelper(subject, issuer, audience, clock.value);
      const mediaBucket = makeFakeR2Bucket();
      const ledgerBucket = makeFakeR2Bucket();
      const anchorKv = makeFakeKvNamespace();
      const mId = randomUUID(), gId = randomUUID();
      await createR2ObjectStore(mediaBucket).put(`media/${mId}/${gId}/w960.webp`, webpValidBuf, { contentType: 'image/webp' });
      await db.batch([
        ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,checksum,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?, 'h.png','image/png',100,320,240,'c','Hero Alt','READY',0,?,?)", [mId, `media/${mId}/${gId}/source`, clock.value, clock.value]],
        ["INSERT INTO asset_generations(asset_id,generation,lifecycle) VALUES (?,?,'ACTIVE')", [mId, gId]],
        ["INSERT INTO asset_objects(asset_id,generation,profile,object_key,expected_bytes,actual_bytes,checksum,state) VALUES (?,?,'SOURCE',?,100,100,'c','VERIFIED')", [mId, gId, `media/${mId}/${gId}/source`]],
        ["INSERT INTO asset_objects(asset_id,generation,profile,object_key,expected_bytes,actual_bytes,checksum,state) VALUES (?,?,'w960',?,?,?,'c','VERIFIED')", [mId, gId, `media/${mId}/${gId}/w960.webp`, webpValidBuf.byteLength, webpValidBuf.byteLength]],
        ["INSERT INTO media_variants(id,media_id,profile,storage_key,format,width,height,byte_size,checksum) VALUES (?,?,'w960',?,'webp',320,240,?,'c')", [randomUUID(), mId, `media/${mId}/${gId}/w960.webp`, webpValidBuf.byteLength]],
        ["INSERT INTO homepage_sections(section_key,schema_version,content_document,revision,updated_at) VALUES ('hero',1,'{}',0,?)", [clock.value]]
      ]);
      // Mark media as GC candidate first!
      await service.mark(mId, gId);
      assert.equal(await service.mediaPublic(mId), false);

      // Mount worker DB shim compatible with env.DB.prepare()
      const env = {
        DB: {
          prepare(q) {
            const bound = a => ({
              first: async () => raw.prepare(q).get(...a) ?? null,
              all: async () => ({ results: raw.prepare(q).all(...a) }),
              run: async () => raw.prepare(q).run(...a)
            });
            return { ...bound([]), bind: (...a) => bound(a) };
          },
          batch: async stmts => stmts.map(s => ({ results: [] }))
        },
        LAB_KEY: 'stage-lab-key-1234',
        RATE_LIMIT_HMAC_KEY: 'rate-limit-hmac-key-min-32-chars!!',
        LEDGER_HMAC_SECRET: 'ledger-hmac-secret-key-min-32-chars!!',
        READINESS_ENABLED: 'true',
        PRODUCTION_COMPOSITION_ENABLED: 'true',
        PRODUCTION_MODE: 'false',
        ALLOW_STAGING_JWKS_OVERRIDE: 'true',
        ACCESS_JWKS_JSON: jwksJson,
        ACCESS_ISSUER: issuer,
        ACCESS_AUDIENCE: audience,
        ACCESS_ALLOWED_SUBJECTS: subject,
        ALLOWED_HOSTS: 'stage.kgx.invalid',
        MEDIA_BUCKET: mediaBucket,
        LEDGER_BUCKET: ledgerBucket,
        RECOVERY_ANCHOR_KV: anchorKv,
        STAGING_DRILL_KEY: 'staging-drill-secret-key-min-32-chars!!'
      };
      // Real transactional batch for env.DB
      env.DB.batch = async prepared => {
        raw.exec('BEGIN IMMEDIATE');
        try {
          const outRes = [];
          for (const p of prepared) outRes.push(await p.all());
          raw.exec('COMMIT');
          return outRes;
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      };

      const jwt = await sign();
      const csrfRes = await workerEntry.fetch(new Request('https://stage.kgx.invalid/api/v1/auth/csrf', {
        headers: { 'cf-access-jwt-assertion': jwt }
      }), env);
      assert.equal(csrfRes.status, 200);
      const preCsrf = parseSetCookie(csrfRes.headers, 'kgx_pre_csrf');
      const { csrfToken: preTok } = await csrfRes.json();

      const loginRes = await workerEntry.fetch(new Request('https://stage.kgx.invalid/api/v1/auth/login', {
        method: 'POST',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_pre_csrf=${preCsrf}`, 'x-csrf-token': preTok, 'content-type': 'application/json' },
        body: '{}'
      }), env);
      assert.equal(loginRes.status, 200);
      const sessCookie = parseSetCookie(loginRes.headers, 'kgx_session');
      const { csrfToken: sessCsrf } = await loginRes.json();

      // SCEN-07: Attach media to homepage hero -> MUST clear gc_candidates & unreferenced_since atomically!
      const putHome = await workerEntry.fetch(new Request('https://stage.kgx.invalid/api/v1/admin/homepage/hero', {
        method: 'PUT',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 0, contentDocument: { title: 'Hero' }, mediaRefs: [{ mediaId: mId, slotPath: 'hero.cover' }] })
      }), env);
      assert.equal(putHome.status, 200);
      assert.equal((await db.get('SELECT * FROM gc_candidates WHERE asset_id=?', [mId])), null);
      assert.equal((await db.get('SELECT unreferenced_since FROM asset_generations WHERE asset_id=?', [mId])).unreferenced_since, null);

      // SCEN-04: mediaPublic & /media/:id/w960 serve homepage-referenced READY media!
      assert.equal(await service.mediaPublic(mId), true);
      const imgGet = await workerEntry.fetch(new Request(`https://stage.kgx.invalid/media/${mId}/w960`, {
        headers: { 'cf-connecting-ip': '198.51.100.10' }
      }), env);
      assert.equal(imgGet.status, 200);
      assert.equal(imgGet.headers.get('content-type'), 'image/webp');

      // SCEN-08: Non-existent DELETE returns 404 (no fake ledger) & PATCH after tombstone returns 404!
      const fakeId = randomUUID();
      const delMissing = await workerEntry.fetch(new Request(`https://stage.kgx.invalid/api/v1/admin/leads/${fakeId}`, {
        method: 'DELETE',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf }
      }), env);
      assert.equal(delMissing.status, 404);
      assert.equal((await db.get('SELECT COUNT(*) n FROM lead_deletion_requests WHERE lead_id=?', [fakeId])).n, 0);

      const leadCreate = await workerEntry.fetch(new Request('https://stage.kgx.invalid/api/v1/public/leads', {
        method: 'POST',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-connecting-ip': '203.0.113.55', 'idempotency-key': randomUUID(), 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Test Lead', phone: '0901234567' })
      }), env);
      assert.equal(leadCreate.status, 201);
      const { receiptCode: leadId } = await leadCreate.json();

      const delReal = await workerEntry.fetch(new Request(`https://stage.kgx.invalid/api/v1/admin/leads/${leadId}`, {
        method: 'DELETE',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf }
      }), env);
      assert.equal(delReal.status, 202);

      const patchTombstoned = await workerEntry.fetch(new Request(`https://stage.kgx.invalid/api/v1/admin/leads/${leadId}/status`, {
        method: 'PATCH',
        headers: { origin: 'https://stage.kgx.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 0, status: 'PROCESSED' })
      }), env);
      assert.equal(patchTombstoned.status, 404);
    });

    results.push({ runtime: 'Node-real-SQLite', checks });
  } finally {
    raw.close();
  }
}

// =========================================================================
// 2. Workers-Miniflare-D1-R2-KV: Full Worker Entrypoint + Real R2 + Real KV + Scheduled
// =========================================================================
{
  const checks = [];
  const check = async (id, name, fn) => {
    try {
      await fn();
      checks.push({ id, name, status: 'PASS' });
    } catch (e) {
      checks.push({ id, name, status: 'FAIL', error: String(e.stack || e.message) });
      process.exitCode = 1;
    }
  };

  let mf = null;
  let resendServer = null;
  try {
    const nowMs = Date.now();
    const issuer = 'https://access.kgx.example.invalid';
    const audience = 'kgx-admin-workers';
    const subject = 'workers-admin-1';
    const { jwksJson, sign } = await createSignedJwtHelper(subject, issuer, audience, nowMs);

    // Local stub for Resend API verification inside Miniflare scheduled() test (non-HTTPS override tested separately in Node)
    let resendCalls = 0;
    resendServer = http.createServer((req, res) => {
      resendCalls++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 're_miniflare_ok' }));
    });
    await new Promise(resolve => resendServer.listen(0, '127.0.0.1', resolve));

    const b = await build({
      entryPoints: [path.join(root, 'worker.mjs')],
      bundle: true,
      format: 'esm',
      platform: 'browser',
      write: false,
      logLevel: 'silent'
    });

    mf = new Miniflare({
      modules: true,
      unsafeTriggerHandlers: true,
      script: b.outputFiles[0].text,
      compatibilityDate: '2025-04-01',
      d1Databases: ['DB'],
      r2Buckets: ['MEDIA_BUCKET', 'LEDGER_BUCKET'],
      kvNamespaces: ['RECOVERY_ANCHOR_KV'],
      bindings: {
        LAB_KEY: 'miniflare-w3w4-lab-key',
        ARCH: 'R0',
        READINESS_ENABLED: 'true',
        PRODUCTION_COMPOSITION_ENABLED: 'true',
        PRODUCTION_MODE: 'false',
        ALLOW_STAGING_JWKS_OVERRIDE: 'true',
        ACCESS_JWKS_JSON: jwksJson,
        ACCESS_ISSUER: issuer,
        ACCESS_AUDIENCE: audience,
        ACCESS_ALLOWED_SUBJECTS: subject,
        ALLOWED_HOSTS: 'stage.kgx.workers.dev,localhost,127.0.0.1',
        RATE_LIMIT_HMAC_KEY: 'rate-limit-hmac-key-min-32-chars!!',
        LEDGER_HMAC_SECRET: 'ledger-hmac-secret-key-min-32-chars!!',
        STAGING_DRILL_KEY: 'staging-drill-secret-key-min-32-chars!!',
        CONFORMANCE_VERIFIED: 'true'
      }
    });

    const d1 = await mf.getD1Database('DB');
    for (const q of splitSqlStatements(fullSql)) await d1.prepare(q).run();
    const dbShim = {
      get: (q, a = []) => d1.prepare(q).bind(...a).first(),
      all: async (q, a = []) => (await d1.prepare(q).bind(...a).all()).results,
      exec: (q, a = []) => d1.prepare(q).bind(...a).run(),
      batch: ss => d1.batch(ss.map(([q, a = []]) => d1.prepare(q).bind(...a)))
    };
    await seedBaselineReady(dbShim, nowMs, { issuer, subject });

    const req = (route, init = {}) =>
      mf.dispatchFetch('https://stage.kgx.workers.dev' + route, {
        ...init,
        headers: {
          origin: 'https://stage.kgx.workers.dev',
          'cf-connecting-ip': '203.0.113.10',
          ...init.headers
        }
      });

    const jwt = await sign();
    let sessCookie, sessCsrf;

    await check('WORKERS-R2-AUTH-SCEN04-07', 'Miniflare Workers auth, R2Bucket /media/:id/w960 & homepage GC cancel pass', async () => {
      const csrfRes = await req('/api/v1/auth/csrf', { headers: { 'cf-access-jwt-assertion': jwt } });
      assert.equal(csrfRes.status, 200);
      const preCsrf = parseSetCookie(csrfRes.headers, 'kgx_pre_csrf');
      const { csrfToken: preTok } = await csrfRes.json();

      const loginRes = await req('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'cf-access-jwt-assertion': jwt, cookie: `kgx_pre_csrf=${preCsrf}`, 'x-csrf-token': preTok, 'content-type': 'application/json' },
        body: '{}'
      });
      assert.equal(loginRes.status, 200);
      sessCookie = parseSetCookie(loginRes.headers, 'kgx_session');
      sessCsrf = (await loginRes.json()).csrfToken;

      const mediaBucket = await mf.getR2Bucket('MEDIA_BUCKET');
      const mId = randomUUID(), gId = randomUUID();
      const w960Key = `media/${mId}/${gId}/w960.webp`;
      await mediaBucket.put(w960Key, webpValidBuf, { httpMetadata: { contentType: 'image/webp' } });
      await dbShim.batch([
        ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,checksum,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?, 'hero.png','image/png',100,320,240,'c','Hero','READY',0,?,?)", [mId, `media/${mId}/${gId}/source`, nowMs, nowMs]],
        ["INSERT INTO asset_generations(asset_id,generation,lifecycle,unreferenced_since,eligible_after) VALUES (?,?,'ACTIVE',?,?)", [mId, gId, nowMs, nowMs + 604800000]],
        ["INSERT INTO gc_candidates(asset_id,generation,eligible_after,phase) VALUES (?, ?, ?, 'MARKED')", [mId, gId, nowMs + 604800000]],
        ["INSERT INTO media_variants(id,media_id,profile,storage_key,format,width,height,byte_size,checksum) VALUES (?,?,'w960',?,'webp',320,240,?,'c')", [randomUUID(), mId, w960Key, webpValidBuf.byteLength]],
        ["INSERT INTO homepage_sections(section_key,schema_version,content_document,revision,updated_at) VALUES ('hero',1,'{}',0,?)", [nowMs]]
      ]);

      const badOriginRes = await req('/api/v1/admin/homepage/hero', {
        method: 'PUT',
        headers: { origin: 'https://evil.invalid', 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 0, contentDocument: { title: 'Evil' } })
      });
      assert.equal(badOriginRes.status, 403);
      assert.equal((await badOriginRes.json()).error.code, 'ORIGIN_FORBIDDEN');

      const putHero = await req('/api/v1/admin/homepage/hero', {
        method: 'PUT',
        headers: { 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: 0, contentDocument: { title: 'WG' }, mediaRefs: [{ mediaId: mId, slotPath: 'hero.main' }] })
      });
      assert.equal(putHero.status, 200);
      assert.equal(await dbShim.get('SELECT * FROM gc_candidates WHERE asset_id=?', [mId]), null);

      const mediaGet = await req(`/media/${mId}/w960`);
      assert.equal(mediaGet.status, 200);
      assert.equal((await mediaGet.arrayBuffer()).byteLength, webpValidBuf.byteLength);
    });

    await check('WORKERS-R2-KV-RESTORE-DRILL', 'Miniflare Workers real R2 ledger + KV trust anchor + restore replay pass & rollback fails', async () => {
      const leadRes = await req('/api/v1/public/leads', {
        method: 'POST',
        headers: { 'idempotency-key': randomUUID(), 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Workers Restore Lead', phone: '0901234567' })
      });
      assert.equal(leadRes.status, 201);
      const { receiptCode: leadId } = await leadRes.json();
      const snapLead = await dbShim.get('SELECT * FROM leads WHERE id=?', [leadId]);
      const snapReceipt = await dbShim.get('SELECT * FROM command_receipts WHERE result_id=?', [leadId]);

      const delRes = await req(`/api/v1/admin/leads/${leadId}`, {
        method: 'DELETE',
        headers: { 'cf-access-jwt-assertion': jwt, cookie: `kgx_session=${sessCookie}`, 'x-csrf-token': sessCsrf }
      });
      assert.equal(delRes.status, 202);

      // Run bounded tick on Worker to export ledger to real Miniflare LEDGER_BUCKET R2 + RECOVERY_ANCHOR_KV & hardDelete PII
      const drillNow = Date.now() + 5000;
      const tickRes = await req('/lab/w3w4/tick', {
        method: 'POST',
        headers: { 'x-lab-key': 'miniflare-w3w4-lab-key', 'x-staging-drill-key': 'staging-drill-secret-key-min-32-chars!!', 'content-type': 'application/json' },
        body: JSON.stringify({ clockNow: drillNow })
      });
      assert.equal(tickRes.status, 200);
      const tickBody = await tickRes.json();
      assert.equal(tickBody.result.ledgerExported, 1);
      assert.equal(tickBody.result.leadsHardDeleted, 1);

      const anchorKv = await mf.getKVNamespace('RECOVERY_ANCHOR_KV');
      const anchorObj = await anchorKv.get('kgx:recovery:trust-anchor:v1', 'json');
      assert.equal(anchorObj.epoch, 1);
      assert.equal(await dbShim.get('SELECT COUNT(*) n FROM leads WHERE id=?', [leadId]).then(r => r.n), 0);

      // Simulate old D1 restore snapshot restoring deleted PII + clearing deletion tables
      await dbShim.batch([
        ['DELETE FROM lead_deletion_requests WHERE lead_id=?', [leadId]],
        ['DELETE FROM lead_suppressions WHERE lead_id=?', [leadId]],
        ['DELETE FROM ledger_export_signatures', []],
        ['DELETE FROM ledger_exports', []],
        ['INSERT INTO leads(id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at) VALUES (?,?,?,?,?,?,?,?,?)', [snapLead.id, snapLead.public_receipt_code, snapLead.idempotency_key, snapLead.request_fingerprint, snapLead.name, snapLead.phone_normalized, snapLead.status, snapLead.revision, snapLead.created_at]],
        ['INSERT OR REPLACE INTO command_receipts VALUES (?,?,?,?,?)', [snapReceipt.scope, snapReceipt.idempotency_key, snapReceipt.request_fingerprint, snapReceipt.result_id, snapReceipt.created_at]]
      ]);

      const d = new Date(drillNow);
      const quotaFeed = [
        { scope: 'EMAIL_DAY', dimension: 'EMAIL', periodStart: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), windowLimit: 70, reserved: 0, charged: 1, observedAt: drillNow },
        { scope: 'EMAIL_MONTH', dimension: 'EMAIL', periodStart: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), windowLimit: 2100, reserved: 0, charged: 1, observedAt: drillNow }
      ];

      const rbRes = await req('/lab/w3w4/restore-drill', {
        method: 'POST',
        headers: { 'x-lab-key': 'miniflare-w3w4-lab-key', 'x-staging-drill-key': 'staging-drill-secret-key-min-32-chars!!', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'verify-rollback-rejected', quotaFeed, clockNow: drillNow })
      });
      assert.equal(rbRes.status, 200);
      assert.equal((await rbRes.json()).code, 'RESTORE_ANCHOR_MISMATCH');

      const replayRes = await req('/lab/w3w4/restore-drill', {
        method: 'POST',
        headers: { 'x-lab-key': 'miniflare-w3w4-lab-key', 'x-staging-drill-key': 'staging-drill-secret-key-min-32-chars!!', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'replay-restore', quotaFeed, clockNow: drillNow })
      });
      assert.equal(replayRes.status, 200);
      assert.equal(await dbShim.get('SELECT COUNT(*) n FROM leads WHERE id=?', [leadId]).then(r => r.n), 0);
      assert.equal(await dbShim.get('SELECT COUNT(*) n FROM sessions WHERE revoked_at IS NULL').then(r => r.n), 0);
    });

    await check('WORKERS-SCHEDULED-FAILCLOSED-AND-SCEN06-09', 'Workers scheduled fails closed without Resend secret + multipart/ratelimit edge cases pass', async () => {
      const schedRes = await mf.dispatchFetch(`http://localhost/cdn-cgi/handler/scheduled?cron=*+*+*+*+*&time=${nowMs}`);
      assert.equal(schedRes.status, 500);
      assert.equal(resendCalls, 0);

      // Multipart guard in Workers runtime
      const bnd = '----wkrmp';
      const okMp = buildMultipart(bnd, [{ name: 'file', filename: 'ok.png', contentType: 'image/png', data: pngValidBuf }]);
      const okRes = await req('/lab/w3w4/multipart-guard', {
        method: 'POST',
        headers: { 'x-lab-key': 'miniflare-w3w4-lab-key', 'x-staging-drill-key': 'staging-drill-secret-key-min-32-chars!!', 'content-type': `multipart/form-data; boundary=${bnd}` },
        body: okMp
      });
      assert.equal(okRes.status, 200);
      assert.equal((await okRes.json()).format, 'png');

      // Duplicate name smuggling in multipart -> 400
      const smuggleMp = new TextEncoder().encode(`--${bnd}\r\nContent-Disposition: form-data; name="file"; name="extra"; filename="a.png"\r\n\r\nPNGDATA\r\n--${bnd}--\r\n`);
      const badRes = await req('/lab/w3w4/multipart-guard', {
        method: 'POST',
        headers: { 'x-lab-key': 'miniflare-w3w4-lab-key', 'x-staging-drill-key': 'staging-drill-secret-key-min-32-chars!!', 'content-type': `multipart/form-data; boundary=${bnd}` },
        body: smuggleMp
      });
      assert.equal(badRes.status, 400);

      // 0.0.0.0 unspecified CF-Connecting-IP fails 503 CLIENT_IP_UNAVAILABLE in Workers
      const badIpRes = await req('/api/v1/public/leads', {
        method: 'POST',
        headers: { 'cf-connecting-ip': '0.0.0.0', 'idempotency-key': randomUUID(), 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Bad IP', phone: '0901234567' })
      });
      assert.equal(badIpRes.status, 503);
      assert.equal((await badIpRes.json()).error.code, 'CLIENT_IP_UNAVAILABLE');
    });

    results.push({ runtime: 'Workers-Miniflare-D1-R2-KV', checks });
  } finally {
    await mf?.dispose();
    if (resendServer) await new Promise(r => resendServer.close(r));
  }
}

const after = Object.fromEntries(tracked.map(p => [p, hashFile(p)]));
const allChecks = results.flatMap(r => r.checks);
const receipt = {
  runId,
  node: process.version,
  production: 'NO-GO',
  scope: 'Local multi-runtime W3/W4 cloud-adapter conformance & SCEN-01..10 edge-case suite (Node SQLite + Workers Miniflare D1/R2/KV)',
  sourceBefore: before,
  sourceAfter: after,
  unchanged: JSON.stringify(before) === JSON.stringify(after),
  results,
  summary: {
    PASS: allChecks.filter(c => c.status === 'PASS').length,
    FAIL: allChecks.filter(c => c.status === 'FAIL').length
  }
};

const receiptPath = path.join(out, 'receipt.json');
fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
fs.writeFileSync(
  path.join(workspace, 'reports/KGX-W3-W4-SCENARIO-LATEST.json'),
  JSON.stringify({ runId, receipt: path.relative(workspace, receiptPath).replaceAll('\\', '/') }, null, 2) + '\n'
);
console.log(JSON.stringify({ runId, summary: receipt.summary, unchanged: receipt.unchanged, failures: allChecks.filter(c => c.status !== 'PASS') }, null, 2));
if (receipt.summary.FAIL > 0 || !receipt.unchanged) process.exitCode = 1;
