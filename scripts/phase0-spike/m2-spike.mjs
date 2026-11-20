#!/usr/bin/env node
// CR-2026-11-20-01 M2 spike: ONE ephemeral Worker (no D1) with two Workers Rate Limiting bindings (10 s, 60 s).
//   node scripts/phase0-spike/m2-spike.mjs --dry-run                     (local bundle + config validation, 0 cloud calls)
//   node scripts/phase0-spike/m2-spike.mjs --free-evidence <owner-file>  (real run; STOP_BEFORE_CREATE if unsafe)
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assertSpikeName, freePlanGate, verifyAbsent } from './classify.mjs';
import { cleanupSpike } from './cleanup.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TMP = path.join(ROOT, 'reports', '.spike-tmp');
const WRANGLER = path.join(process.env.APPDATA || '', 'npm/node_modules/wrangler/bin/wrangler.js');
const API = 'https://api.cloudflare.com/client/v4';
const LIMIT = 5;
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const evIdx = args.indexOf('--free-evidence');
const evidencePath = evIdx >= 0 ? args[evIdx + 1] : undefined;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function wrangler(a, allowFail = false) {
  const r = spawnSync(process.execPath, [WRANGLER, ...a], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 180000, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (r.status !== 0 && !allowFail) throw new Error(`wrangler ${a.slice(0, 2).join(' ')} failed (exit ${r.status}): ${(r.stderr || '').split('\n').slice(-4).join(' | ').slice(0, 300)}`);
  return { ok: r.status === 0, out: (r.stdout || '').trim() };
}
function writeConfig(name) {
  fs.mkdirSync(TMP, { recursive: true });
  const file = path.join(TMP, 'wrangler.m2.toml');
  fs.writeFileSync(file, [
    `name = "${name}"`, 'main = "../../scripts/phase0-spike/m2-spike-worker.js"', 'compatibility_date = "2026-11-01"', 'workers_dev = true', '',
    '[[ratelimits]]', 'name = "RL10"', 'namespace_id = "9101"', `simple = { limit = ${LIMIT}, period = 10 }`, '',
    '[[ratelimits]]', 'name = "RL60"', 'namespace_id = "9102"', `simple = { limit = ${LIMIT}, period = 60 }`
  ].join('\n') + '\n');
  return file;
}
async function api(auth, route, init = {}) {
  try {
    const r = await fetch(API + route, { ...init, headers: { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(30000) });
    return { status: r.status, data: await r.json().catch(() => null) };
  } catch (e) { return { status: 0, data: null, error: String(e?.cause?.code || e?.message) }; }
}

async function main() {
  if (DRY) {
    const cfg = writeConfig('kgx-spike-dryrun0000');
    const r = wrangler(['deploy', '--config', cfg, '--dry-run', '--outdir', path.join(TMP, 'bundle')]);
    console.log(JSON.stringify({ mode: 'DRY_RUN', cloudCalls: 0, wrangler: r.out.split('\n').filter(l => /ratelimit|RL10|RL60|Upload|binding/i.test(l)) }, null, 2));
    fs.rmSync(TMP, { recursive: true, force: true });
    return;
  }
  const gate = freePlanGate({ evidencePath, evidenceExists: evidencePath ? fs.existsSync(evidencePath) : false });
  if (!gate.ok) { console.error(`STOP_BEFORE_CREATE: ${gate.reason}`); process.exit(3); }
  const who = JSON.parse(wrangler(['whoami', '--json']).out);
  if (!who.loggedIn || who.accounts.length !== 1) { console.error('STOP_BEFORE_CREATE: need exactly one authenticated account'); process.exit(3); }
  const auth = { account: who.accounts[0].id, token: JSON.parse(wrangler(['auth', 'token', '--json']).out).token };
  const A = `/accounts/${auth.account}`;
  const name = assertSpikeName(`kgx-spike-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`);
  const lw = await api(auth, `${A}/workers/scripts`);
  const ld = await api(auth, `${A}/d1/database?per_page=100`);
  const pw = verifyAbsent(lw, name); const pd = verifyAbsent(ld, name);
  if (!pw.verified || !pd.verified) { console.error('STOP_BEFORE_CREATE: pre-flight list failed (token/API)'); process.exit(3); }
  const leftovers = [...pw.names, ...pd.names].filter(n => n.startsWith('kgx-spike-'));
  if (leftovers.length) { console.error(`STOP_BEFORE_CREATE: leftover spike resources ${leftovers}`); process.exit(3); }
  const before = { scripts: pw.names, d1: pd.names };
  const receipt = { cr: 'CR-2026-11-20-01', label: 'REAL CLOUD RUNTIME - M2 RATE LIMITING SPIKE', startedAt: new Date().toISOString(), freePlanEvidence: gate.reason, resourceName: name, limit: LIMIT, preExisting: { workers: before.scripts.length, d1: before.d1.length }, results: {} };
  const created = { worker: false, d1: false };
  try {
    const token = crypto.randomBytes(24).toString('hex');
    wrangler(['deploy', '--config', writeConfig(name), '--var', `SPIKE_TOKEN:${token}`]);
    created.worker = true;
    const sub = (await api(auth, `${A}/workers/subdomain`)).data?.result?.subdomain;
    const base = `https://${name}.${sub}.workers.dev`;
    const call = async (p, key, withToken = true) => {
      try {
        const r = await fetch(`${base}${p}?k=${key}`, { headers: withToken ? { authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(15000) });
        const j = await r.json().catch(() => ({}));
        return { status: r.status, success: j.success ?? null, colo: j.colo ?? null, isolate: j.isolate ?? null, isolateCall: j.isolateCall ?? null, ray: r.headers.get('cf-ray'), t: Date.now() };
      } catch (e) { return { status: 0, error: String(e?.cause?.code || e?.message), t: Date.now() }; }
    };
    // readiness (separate key so measurement keys start fresh)
    receipt.readiness = { ready: false, attempts: 0 };
    for (let i = 0; i < 24 && !receipt.readiness.ready; i++) {
      receipt.readiness.attempts++;
      const r = await call('/rl60', `ready-${i}`);
      if (r.status === 200) receipt.readiness.ready = true; else await sleep(5000);
    }
    if (!receipt.readiness.ready) throw new Error('spike worker not reachable');
    const run = rid => crypto.randomBytes(6).toString('hex') + rid;
    const burst = async (p, key, n) => { const out = []; for (let i = 0; i < n; i++) out.push(await call(p, key)); return out; };
    const summarize = rs => ({ n: rs.length, ok: rs.filter(r => r.status === 200).length, limited: rs.filter(r => r.status === 429).length, other: rs.filter(r => ![200, 429].includes(r.status)).map(r => r.status), colos: [...new Set(rs.map(r => r.colo).filter(Boolean))], isolates: [...new Set(rs.map(r => r.isolate).filter(Boolean))].length, perRequest: rs.map(r => ({ status: r.status, success: r.success, isolate: r.isolate?.slice(0, 8) ?? null, isolateCall: r.isolateCall, t: r.t })), spanMs: rs.at(-1).t - rs[0].t });
    const k10 = run('a');
    const b10 = await burst('/rl10', k10, 12);
    await sleep(11000);
    const after10 = await burst('/rl10', k10, 2);
    const k60 = run('b');
    const b60 = await burst('/rl60', k60, 10);
    await sleep(11000);
    const b60again = await burst('/rl60', k60, 2); // still inside the 60 s window
    receipt.results = {
      period10: { first12: summarize(b10), after11s: summarize(after10) },
      period60: { first10: summarize(b60), after11sStillInWindow: summarize(b60again) },
      bindingFailure: summarize(await burst('/broken', run('c'), 3)),
      noToken: summarize([await call('/rl10', run('d'), false)])
    };
  } finally {
    receipt.cleanup = await cleanupSpike({
      api: (route, init) => api(auth, route, init),
      refreshToken: async () => { auth.token = JSON.parse(wrangler(['auth', 'token', '--json']).out).token; },
      accountPath: A, name, dbId: undefined, created, before
    });
    receipt.finishedAt = new Date().toISOString();
    fs.rmSync(TMP, { recursive: true, force: true });
    fs.writeFileSync(path.join(ROOT, 'reports', 'm2-spike-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
    console.log(JSON.stringify({ results: receipt.results, cleanup: receipt.cleanup.status }, null, 2));
    if (receipt.cleanup.status !== 'CLEANUP_PASS') { console.error(`${receipt.cleanup.status}: STOP and report to Owner`); process.exitCode = 4; }
  }
}
main().catch(e => { console.error(`M2_SPIKE_ERROR: ${e.message}`); process.exitCode = process.exitCode || 2; });
