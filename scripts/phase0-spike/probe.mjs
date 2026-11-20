#!/usr/bin/env node
// WP-00A — Read-Only Cloudflare Capability Probe (C-07, C-09, bindings).
// GET-only REST + GraphQL *query* only. Creates/modifies NOTHING. Token never printed or persisted.
// Output: reports/phase0-capability-probe.json (account id hashed, no email/token).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { classifyResponse, assertReadOnlyRequest, evaluateC07, evaluateC09 } from './classify.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const WRANGLER = path.join(process.env.APPDATA || '', 'npm/node_modules/wrangler/bin/wrangler.js');

function wrangler(args) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    encoding: 'utf8', windowsHide: true, timeout: 60000,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }
  });
  if (r.status !== 0) throw new Error(`wrangler ${args[0]} failed (exit ${r.status}); output withheld`);
  return r.stdout.trim();
}

async function call(auth, req) {
  assertReadOnlyRequest(req, auth.account);
  try {
    const r = await fetch(API + req.route, {
      method: req.method,
      headers: { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' },
      ...(req.query ? { body: JSON.stringify({ query: req.query }) } : {}),
      signal: AbortSignal.timeout(30000)
    });
    const data = await r.json().catch(() => null);
    return { httpStatus: r.status, data };
  } catch (error) {
    return { error };
  }
}

function binding(name, resp, countFn) {
  const c = classifyResponse(resp);
  return { name, state: c.state, reason: c.reason, ...(c.state === 'AVAILABLE' && countFn ? { count: countFn(resp.data) } : {}) };
}

async function main() {
  const who = JSON.parse(wrangler(['whoami', '--json']));
  if (!who.loggedIn || !Array.isArray(who.accounts) || who.accounts.length !== 1) {
    throw new Error('Expected exactly one authenticated account; explicit selection required');
  }
  const { token } = JSON.parse(wrangler(['auth', 'token', '--json']));
  const auth = { account: who.accounts[0].id, token };
  const A = `/accounts/${auth.account}`;

  const workersResp = await call(auth, { method: 'GET', route: `${A}/workers/scripts` });
  const workers = binding('workers', workersResp, d => d.result.length);

  // C-09: count cron triggers across every existing Worker script.
  let cronKnown = workers.state === 'AVAILABLE';
  let totalCrons = 0;
  const cronByScript = [];
  if (cronKnown) {
    for (const s of workersResp.data.result) {
      const sr = await call(auth, { method: 'GET', route: `${A}/workers/scripts/${encodeURIComponent(s.id)}/schedules` });
      const c = classifyResponse(sr);
      if (c.state !== 'AVAILABLE') { cronKnown = false; cronByScript.push({ script: s.id, state: 'BLOCKED', reason: c.reason }); continue; }
      const n = (sr.data.result?.schedules || []).length;
      totalCrons += n;
      if (n) cronByScript.push({ script: s.id, crons: n });
    }
  }

  const bindings = [
    workers,
    binding('d1', await call(auth, { method: 'GET', route: `${A}/d1/database?per_page=100` }), d => d.result.length),
    binding('r2', await call(auth, { method: 'GET', route: `${A}/r2/buckets` }), d => (d.result?.buckets || []).length),
    binding('images', await call(auth, { method: 'GET', route: `${A}/images/v1/stats` })),
    binding('access', await call(auth, { method: 'GET', route: `${A}/access/apps` }), d => d.result.length),
    binding('zones', await call(auth, { method: 'GET', route: `/zones?account.id=${auth.account}&per_page=50` }), d => d.result.length),
    binding('workersSubdomain', await call(auth, { method: 'GET', route: `${A}/workers/subdomain` })),
    binding('billingSubscriptions', await call(auth, { method: 'GET', route: `${A}/subscriptions` }))
  ];

  // C-07: today's (UTC) L1 usage via GraphQL analytics (query only).
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const query = `query { viewer { accounts(filter: {accountTag: "${auth.account}"}) {
    workersInvocationsAdaptive(limit: 10000, filter: {datetime_geq: "${day}T00:00:00Z", datetime_leq: "${now.toISOString()}"}) { sum { requests } }
    d1AnalyticsAdaptiveGroups(limit: 10000, filter: {date_geq: "${day}", date_leq: "${day}"}) { sum { rowsRead rowsWritten } }
  } } }`;
  const gq = await call(auth, { method: 'POST', route: '/graphql', query });
  let usage = null;
  let gqlReason = 'ok';
  const acct = gq.data?.data?.viewer?.accounts?.[0];
  if (gq.httpStatus === 200 && acct && !gq.data?.errors?.length) {
    const sum = (rows, k) => (rows || []).reduce((t, r) => t + (r.sum?.[k] || 0), 0);
    usage = {
      workerRequests: sum(acct.workersInvocationsAdaptive, 'requests'),
      d1RowsRead: sum(acct.d1AnalyticsAdaptiveGroups, 'rowsRead'),
      d1RowsWritten: sum(acct.d1AnalyticsAdaptiveGroups, 'rowsWritten')
    };
  } else {
    gqlReason = gq.error ? String(gq.error.message).slice(0, 120) : `HTTP ${gq.httpStatus} ${(gq.data?.errors || []).map(e => e.message).join('; ').slice(0, 200)}`;
  }

  const c07 = evaluateC07(usage);
  if (!usage) c07.reason += ` (${gqlReason})`;
  const c09 = { ...evaluateC09({ known: cronKnown, totalCrons }), cronByScript };

  const byName = Object.fromEntries(bindings.map(b => [b.name, b]));
  const blockers = bindings.filter(b => b.state !== 'AVAILABLE').map(b => `${b.name}: ${b.reason}`);

  const report = {
    workPackage: 'WP-00A',
    label: 'READ-ONLY CAPABILITY PROBE (REAL CLOUD, NO WRITES)',
    generatedAt: now.toISOString(),
    accountFingerprint: crypto.createHash('sha256').update(auth.account).digest('hex').slice(0, 12),
    readOnly: { restMethods: ['GET'], graphql: 'query-only', resourcesCreated: 0, configChanged: 0 },
    criteria: {
      'C-07': c07,
      'C-09': c09
    },
    bindings: byName,
    accountCapabilityBlockers: blockers,
    notMeasuredHere: ['C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-08'],
    nextGate: 'WP-00B requires explicit Owner approval to create ephemeral Worker/D1 (Free, $0) with 100% cleanup',
    productionEnabled: false
  };

  fs.mkdirSync('reports', { recursive: true });
  fs.writeFileSync('reports/phase0-capability-probe.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ 'C-07': c07.status, 'C-09': c09.status, bindings: Object.fromEntries(bindings.map(b => [b.name, b.state])) }, null, 2));
}

main().catch(e => { console.error(`PROBE_ERROR: ${e.message}`); process.exit(2); });
