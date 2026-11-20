// Owner-authorized inventory only. No login/refresh, config mutation, or resource creation.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const cli = path.join(process.env.APPDATA, 'npm/node_modules/wrangler/bin/wrangler.js');
const receipt = { generatedAt: new Date().toISOString(), methods: ['GET'], mutations: 0, zones: [] };
function local(args) {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', windowsHide: true, timeout: 20000, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (r.status !== 0) throw new Error('LOCAL_AUTH_UNAVAILABLE (output withheld)');
  return JSON.parse(r.stdout);
}
try {
  const who = local(['whoami', '--json']);
  if (!who.loggedIn || who.accounts?.length !== 1) throw new Error('ACCOUNT_SELECTION_UNVERIFIED');
  const account = who.accounts[0].id;
  const { token } = local(['auth', 'token', '--json']);
  if (!token) throw new Error('LOCAL_AUTH_UNAVAILABLE');
  async function get(route) {
    const r = await fetch(`https://api.cloudflare.com/client/v4${route}`, { method: 'GET', headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000), redirect: 'error' });
    const d = await r.json();
    return { http: r.status, codes: (d.errors ?? []).map(e => e.code), ok: r.ok && d.success === true, result: d.result, info: d.result_info };
  }
  const zones = await get(`/zones?account.id=${account}&per_page=50`);
  receipt.zoneList = { http: zones.http, codes: zones.codes, complete: zones.ok && (zones.info?.total_pages ?? 1) <= 1 };
  if (zones.ok) for (const z of zones.result) {
    if (z.account?.id !== account) throw new Error('ZONE_ACCOUNT_MISMATCH');
    const entry = await get(`/zones/${z.id}/rulesets/phases/http_ratelimit/entrypoint`);
    const routes = await get(`/zones/${z.id}/workers/routes`);
    receipt.zones.push({ domain: z.name, status: z.status, plan: z.plan?.name ?? 'UNVERIFIED', rateLimit: { http: entry.http, codes: entry.codes, count: entry.ok ? (entry.result.rules ?? []).length : null, state: entry.ok ? 'READABLE' : 'BLOCKED' }, workerRoutes: { http: routes.http, codes: routes.codes, patterns: routes.ok ? routes.result.map(r => r.pattern) : null } });
  }
  const domains = await get(`/accounts/${account}/workers/domains`);
  receipt.customDomains = { http: domains.http, codes: domains.codes, hostnames: domains.ok ? domains.result.map(d => d.hostname) : null };
  receipt.state = receipt.zoneList.complete && receipt.zones.every(z => z.rateLimit.state === 'READABLE') ? 'READABLE' : 'BLOCKED_PARTIAL';
} catch {
  receipt.state = 'BLOCKED_AUTH_OR_NETWORK';
}
fs.writeFileSync('reports/waf-readonly-receipt.json', JSON.stringify(receipt, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(receipt, null, 2));
