#!/usr/bin/env node
// D-4: bundle-size tracking for the production Worker (local esbuild via `wrangler deploy --dry-run`, 0 cloud calls).
// Fails above the Workers Free compressed script limit (3 MB); warns above the 1 MiB soft budget (cold-start risk).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const TMP = path.join(ROOT, 'reports', '.bundle-tmp');
const WRANGLER = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const HARD_LIMIT_GZIP = 3 * 1000 * 1000;
const SOFT_BUDGET_GZIP = 1024 * 1024;

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
const cfg = path.join(TMP, 'wrangler.toml');
fs.writeFileSync(cfg, ['name = "kgx-bundle-check"', 'main = "../../packages/web/src/worker.ts"', 'compatibility_date = "2026-11-01"', 'compatibility_flags = ["nodejs_compat"]'].join('\n') + '\n');
const r = spawnSync(process.execPath, [WRANGLER, 'deploy', '--config', cfg, '--dry-run', '--outdir', path.join(TMP, 'out')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
if (r.status !== 0) { console.error('bundle build failed', r.error ?? '', r.stdout ?? '', r.stderr ?? ''); process.exit(2); }
const js = fs.readdirSync(path.join(TMP, 'out')).find(f => f.endsWith('.js'));
const buf = fs.readFileSync(path.join(TMP, 'out', js));
const result = { rawBytes: buf.length, gzipBytes: zlib.gzipSync(buf).length, softBudgetGzip: SOFT_BUDGET_GZIP, hardLimitGzip: HARD_LIMIT_GZIP };
result.status = result.gzipBytes > HARD_LIMIT_GZIP ? 'FAIL' : result.gzipBytes > SOFT_BUDGET_GZIP ? 'WARN' : 'PASS';
fs.rmSync(TMP, { recursive: true, force: true });
fs.writeFileSync(path.join(ROOT, 'reports', 'bundle-size.json'), JSON.stringify({ measuredAt: new Date().toISOString(), ...result }, null, 2) + '\n');
console.log(JSON.stringify(result));
process.exit(result.status === 'FAIL' ? 1 : 0);
