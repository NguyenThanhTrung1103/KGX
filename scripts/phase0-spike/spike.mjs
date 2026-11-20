#!/usr/bin/env node
// WP-00B — Ephemeral Cloudflare spike (max 1 Worker + 1 D1, names kgx-spike-<ts>, Free plan only).
// Usage:
//   node scripts/phase0-spike/spike.mjs --dry-run                       (local bundle only, no cloud calls)
//   node scripts/phase0-spike/spike.mjs --free-evidence <owner-file>    (real run; refuses without evidence)
// Always cleans up created resources in `finally` and re-reads the account to prove absence.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assertSpikeName, freePlanGate, evaluateCpu, evaluateC03, verifyAbsent } from './classify.mjs';
import { cleanupSpike } from './cleanup.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const WRANGLER = path.join(process.env.APPDATA || '', 'npm/node_modules/wrangler/bin/wrangler.js');
const API = 'https://api.cloudflare.com/client/v4';
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const evIdx = args.indexOf('--free-evidence');
const evidencePath = evIdx >= 0 ? args[evIdx + 1] : undefined;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function wrangler(a, { allowFail = false } = {}) {
  const r = spawnSync(process.execPath, [WRANGLER, ...a], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 180000, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (r.status !== 0 && !allowFail) throw new Error(`wrangler ${a.slice(0, 2).join(' ')} failed (exit ${r.status}): ${(r.stderr || '').split('\n').slice(-4).join(' | ').slice(0, 300)}`);
  return { ok: r.status === 0, out: (r.stdout || '').trim() };
}

function writeConfig(dir, name, dbName, dbId) {
  const toml = [
    `name = "${name}"`,
    `main = "${path.posix.join('..', '..', 'scripts', 'phase0-spike', 'spike-worker.ts')}"`,
    'compatibility_date = "2026-11-01"',
    'compatibility_flags = ["nodejs_compat"]',
    'workers_dev = true',
    ...(dbId ? ['', '[[d1_databases]]', 'binding = "DB"', `database_name = "${dbName}"`, `database_id = "${dbId}"`] : [])
  ].join('\n');
  const file = path.join(dir, 'wrangler.spike.toml');
  fs.writeFileSync(file, toml + '\n');
  return file;
}

async function api(auth, route, init = {}) {
  const r = await fetch(API + route, { ...init, headers: { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(30000) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

async function cpuQuantiles(auth, scriptName, from, to) {
  const query = `query { viewer { accounts(filter: {accountTag: "${auth.account}"}) {
    workersInvocationsAdaptive(limit: 10, filter: {scriptName: "${scriptName}", datetime_geq: "${from}", datetime_leq: "${to}"}) {
      sum { requests errors } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 cpuTimeP999 }
    } } } }`;
  const r = await api(auth, '/graphql', { method: 'POST', body: JSON.stringify({ query }) });
  const row = r.data?.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive?.[0];
  if (!row) return null;
  return { requests: row.sum.requests, errors: row.sum.errors, ...row.quantiles };
}

async function main() {
  const tmp = path.join(ROOT, 'reports', '.spike-tmp');
  fs.mkdirSync(tmp, { recursive: true });

  if (DRY) {
    const cfg = writeConfig(tmp, 'kgx-spike-dryrun0000', null, null);
    const r = wrangler(['deploy', '--config', cfg, '--dry-run', '--outdir', path.join(tmp, 'bundle')]);
    const bundle = fs.readdirSync(path.join(tmp, 'bundle')).map(f => ({ f, bytes: fs.statSync(path.join(tmp, 'bundle', f)).size }));
    console.log(JSON.stringify({ mode: 'DRY_RUN', cloudCalls: 0, bundle, wranglerTail: r.out.split('\n').slice(-3) }, null, 2));
    return;
  }

  const gate = freePlanGate({ evidencePath, evidenceExists: evidencePath ? fs.existsSync(evidencePath) : false });
  if (!gate.ok) {
    console.error(`STOP_BEFORE_CREATE: ${gate.reason}`);
    process.exit(3);
  }

  const who = JSON.parse(wrangler(['whoami', '--json']).out);
  if (!who.loggedIn || who.accounts.length !== 1) throw new Error('need exactly one authenticated account');
  const auth = { account: who.accounts[0].id, token: JSON.parse(wrangler(['auth', 'token', '--json']).out).token };
  const A = `/accounts/${auth.account}`;

  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const name = assertSpikeName(`kgx-spike-${stamp}`);
  const created = { worker: false, d1: false };
  const receipt = { workPackage: 'WP-00B', label: 'REAL CLOUD RUNTIME — EPHEMERAL SPIKE', startedAt: new Date().toISOString(), freePlanEvidence: gate.reason, resourceName: name, measurements: {}, criteria: {}, cleanup: {} };

  // Pre-flight (fail-closed): lists must succeed, no leftover kgx-spike-* resources; existing resources recorded, never modified.
  const lw = await api(auth, `${A}/workers/scripts`);
  const ld = await api(auth, `${A}/d1/database?per_page=100`);
  const pw = verifyAbsent(lw, name);
  const pd = verifyAbsent(ld, name);
  if (!pw.verified || !pd.verified) throw new Error('STOP_BEFORE_CREATE: pre-flight list failed (token/API)');
  const leftovers = [...pw.names, ...pd.names].filter(n => n.startsWith('kgx-spike-'));
  if (leftovers.length) throw new Error(`STOP_BEFORE_CREATE: leftover spike resources ${leftovers.join(',')}`);
  const before = { scripts: pw.names, d1: pd.names };
  receipt.preExisting = { workers: before.scripts.length, d1: before.d1.length };

  try {
    const d1 = await api(auth, `${A}/d1/database`, { method: 'POST', body: JSON.stringify({ name }) });
    if (d1.status !== 200 || !d1.data?.success) throw new Error(`D1 create failed: HTTP ${d1.status} ${(d1.data?.errors || []).map(e => e.code).join(',')}`);
    created.d1 = true;
    const dbId = d1.data.result.uuid;
    receipt.dbId = dbId;
    const ddl = fs.readFileSync(path.join(ROOT, 'docs/contracts/schema.sqlite.sql'), 'utf8').match(/CREATE TABLE rate_limit_windows \([\s\S]*?\);/)?.[0];
    if (!ddl) throw new Error('rate_limit_windows DDL not found in canonical schema');
    const q = await api(auth, `${A}/d1/database/${dbId}/query`, { method: 'POST', body: JSON.stringify({ sql: ddl }) });
    if (q.status !== 200 || !q.data?.success) throw new Error(`D1 DDL failed: HTTP ${q.status}`);

    const kp = crypto.generateKeyPairSync('ed25519');
    const msg = crypto.randomBytes(512);
    const sig = crypto.sign(null, msg, kp.privateKey);
    const pubRaw = kp.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    const token = crypto.randomBytes(24).toString('hex');
    const cfg = writeConfig(tmp, name, name, dbId);
    wrangler(['deploy', '--config', cfg,
      '--var', `SPIKE_TOKEN:${token}`, '--var', `ED_PUB:${pubRaw.toString('base64')}`,
      '--var', `ED_SIG:${sig.toString('base64')}`, '--var', `ED_MSG:${msg.toString('base64')}`]);
    created.worker = true;

    const sub = (await api(auth, `${A}/workers/subdomain`)).data?.result?.subdomain;
    const base = `https://${name}.${sub}.workers.dev`;
    // Readiness: new workers.dev hostnames need time for route/TLS propagation. Poll up to 120s.
    receipt.readiness = { attempts: 0, ready: false, lastError: null };
    for (let i = 0; i < 24 && !receipt.readiness.ready; i++) {
      receipt.readiness.attempts++;
      try {
        const r = await fetch(`${base}/api/v1/public/categories`, { signal: AbortSignal.timeout(10000) });
        await r.arrayBuffer();
        if (r.status === 501) receipt.readiness.ready = true; else receipt.readiness.lastError = `HTTP ${r.status}`;
      } catch (e) {
        receipt.readiness.lastError = e.cause?.code || e.message;
      }
      if (!receipt.readiness.ready) await sleep(5000);
    }
    if (!receipt.readiness.ready) throw new Error(`spike worker not reachable: ${receipt.readiness.lastError}`);

    const phases = {
      http_contract_guard: () => fetch(`${base}/api/v1/public/leads`, { method: 'POST', headers: { 'content-type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ name: 'Spike', phone: '0900000000', extra: 1 }) }),
      d1_rate_limit: () => fetch(`${base}/__spike/d1-rate-limit`, { method: 'POST', headers: { authorization: `Bearer ${token}` } }),
      ed25519_verify_x10: () => fetch(`${base}/__spike/ed25519?n=10`, { method: 'POST', headers: { authorization: `Bearer ${token}` } })
    };
    const windows = {};
    for (const [phase, fn] of Object.entries(phases)) {
      const from = new Date(Date.now() - 1000).toISOString();
      const statuses = {};
      const rows = [];
      for (let i = 0; i < 40; i++) {
        let res;
        try {
          res = await fn();
        } catch (e) {
          const k = `ERR_${e.cause?.code || 'FETCH'}`;
          statuses[k] = (statuses[k] ?? 0) + 1;
          continue;
        }
        statuses[res.status] = (statuses[res.status] ?? 0) + 1;
        if (phase === 'd1_rate_limit' && res.ok) rows.push((await res.json()).rowsWritten); else await res.arrayBuffer();
      }
      await sleep(2000);
      windows[phase] = { from, to: new Date().toISOString(), statuses, ...(rows.length ? { rowsWrittenSamples: rows.length, rowsWrittenPerAdmission: Math.max(...rows) } : {}) };
      await sleep(65000); // separate phases into distinct analytics windows
    }

    // Wait for analytics ingestion (up to ~6 minutes). Refresh the short-lived OAuth token first.
    auth.token = JSON.parse(wrangler(['auth', 'token', '--json']).out).token;
    for (let attempt = 0; attempt < 12; attempt++) {
      let complete = true;
      for (const [phase, w] of Object.entries(windows)) {
        w.cpu = await cpuQuantiles(auth, name, w.from, w.to);
        if (!w.cpu || w.cpu.requests < 40) complete = false;
      }
      if (complete) break;
      await sleep(30000);
    }
    receipt.measurements = windows;
    receipt.criteria = {
      'C-01 (HTTP contract-guard path only)': evaluateCpu(windows.http_contract_guard.cpu, 10),
      'C-01 (SSR / 20MB multipart / Cron T1-T4)': { status: 'NOT_TESTED', reason: 'features land in WP-04/WP-05/WP-09; R2/Images BLOCKED' },
      'C-02': { status: 'NOT_TESTED', reason: 'no per-isolate memory telemetry; 20MB multipart not implemented yet' },
      'C-03': evaluateC03(windows.d1_rate_limit.rowsWrittenPerAdmission, 70000),
      'C-03 (D1 batch CPU)': evaluateCpu(windows.d1_rate_limit.cpu, 10),
      'C-06 (Ed25519 x10 per request, HTTP context)': evaluateCpu(windows.ed25519_verify_x10.cpu, 10),
      'C-06 (inside Cron T2 tick)': { status: 'NOT_TESTED', reason: 'T2 handler lands in WP-08/WP-09' }
    };
  } finally {
    // OAuth access tokens from `wrangler auth token` are short-lived (root cause of run 3) -> refresh inside cleanupSpike.
    receipt.cleanup = await cleanupSpike({
      api: (route, init) => api(auth, route, init),
      refreshToken: async () => { auth.token = JSON.parse(wrangler(['auth', 'token', '--json']).out).token; },
      accountPath: A, name, dbId: receipt.dbId, created, before
    });
    receipt.finishedAt = new Date().toISOString();
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.writeFileSync(path.join(ROOT, 'reports/phase0-spike-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(JSON.stringify({ criteria: Object.fromEntries(Object.entries(receipt.criteria).map(([k, v]) => [k, v.status])), cleanup: receipt.cleanup.status }, null, 2));
    if (receipt.cleanup.status !== 'CLEANUP_PASS') {
      console.error(`${receipt.cleanup.status}: STOP and report to Owner`);
      process.exitCode = 4;
    }
  }
}

main().catch(e => { console.error(`SPIKE_ERROR: ${e.message}`); process.exit(2); });
