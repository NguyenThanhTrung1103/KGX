// Boots compiled KGX Worker inside real `workerd` V8 isolate via Miniflare for offline Docker UAT Security Lab.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Miniflare } from 'miniflare';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kgx-uat-worker-'));
const CANON_SQL = fs.readFileSync(path.join(ROOT, 'docs/contracts/schema.sqlite.sql'), 'utf8');

function splitSql(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

const prebuiltWorker = path.join(ROOT, 'dist/worker.js');
const workerScript = path.join(OUT_DIR, 'worker.js');
if (fs.existsSync(prebuiltWorker)) {
  fs.copyFileSync(prebuiltWorker, workerScript);
} else {
  const { build } = await import('esbuild');
  await build({
    entryPoints: [path.join(ROOT, 'packages/web/src/worker.ts')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    conditions: ['workerd', 'worker', 'browser', 'import'],
    mainFields: ['browser', 'module', 'main'],
    outfile: workerScript,
    external: ['node:*', 'cloudflare:*']
  });
}

const mf = new Miniflare({
  modules: true,
  modulesRoot: OUT_DIR,
  scriptPath: workerScript,
  compatibilityDate: '2026-08-01',
  compatibilityFlags: ['nodejs_compat'],
  host: '0.0.0.0',
  port: 8787,
  d1Databases: { DB: 'kgx-lab-db' },
  r2Buckets: {
    MEDIA_BUCKET: 'kgx-lab-media',
    OPS_INBOX_BUCKET: 'kgx-lab-ops',
    RECOVERY_BUCKET: 'kgx-lab-recovery'
  },
  bindings: {
    ACCESS_ISSUER: process.env.ACCESS_ISSUER ?? 'http://mock-servers:9001',
    ACCESS_AUDIENCE: process.env.ACCESS_AUDIENCE ?? 'kgx-lab-aud',
    ACCESS_JWKS_URL: process.env.ACCESS_JWKS_URL ?? 'http://mock-servers:9001/.well-known/jwks.json',
    TRUSTED_ORIGIN: process.env.TRUSTED_ORIGIN ?? 'http://kgx-workerd:8787',
    CSRF_SECRET: process.env.CSRF_SECRET ?? 'ephemeral-lab-csrf-secret-32-bytes-ok',
    CURSOR_SECRET: process.env.CURSOR_SECRET ?? 'ephemeral-lab-cursor-secret-32-bytes',
    RATE_LIMIT_SECRET: process.env.RATE_LIMIT_SECRET ?? 'ephemeral-lab-rl-secret-32-bytes-ok',
    ADMIN_SUBJECT_ALLOWLIST: process.env.ADMIN_SUBJECT_ALLOWLIST ?? 'lab-admin-1'
  }
});

const db = await mf.getD1Database('DB');
await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

const CAT_ID = '10000000-0000-4000-8000-000000000001';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const PROJ_ID = '30000000-0000-4000-8000-000000000001';
await db.batch([
  db.prepare(`INSERT OR IGNORE INTO project_categories(id,code,label,sort_order) VALUES ('${CAT_ID}','biet-thu','Biệt thự',1)`),
  db.prepare(`INSERT OR IGNORE INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${ADMIN_ID}','uat-admin@kgx.invalid','http://mock-servers:9001','lab-admin-1',1,1000,1000)`),
  db.prepare(`INSERT OR IGNORE INTO projects(id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES ('${PROJ_ID}','KGX-UAT-1','biet-thu-lab','Biệt thự UAT','${CAT_ID}','Tóm tắt UAT','{"schemaVersion":1,"blocks":[]}','PUBLISHED',1000,0,1000,1000)`),
  db.prepare(`INSERT OR IGNORE INTO project_services(project_id,service_code) VALUES ('${PROJ_ID}','thiet-ke-kien-truc')`)
]);

const url = await mf.ready;
console.log(`KGX workerd UAT listening at ${url.toString()}`);

process.on('SIGTERM', async () => {
  await mf.dispose();
  process.exit(0);
});
