#!/usr/bin/env node
// Phase 1 Real Runtime Verification:
// Bundles packages/web/src/worker.ts via `wrangler deploy --dry-run --outdir`,
// boots the compiled Worker inside real Miniflare `workerd` V8 isolate with D1 + R2,
// seeds canonical schema + realistic data, and runs HTTP + Security Lab checks against the live URL.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Miniflare } from 'miniflare';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kgx-workerd-verify-'));
const CANON_SQL = fs.readFileSync(path.join(ROOT, 'docs/contracts/schema.sqlite.sql'), 'utf8');

function splitSql(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

let mf;
try {
  execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '-c', 'wrangler.staging.example.toml', '--outdir', OUT_DIR], {
    cwd: ROOT,
    shell: true,
    stdio: 'pipe'
  });

  const bundlePath = path.join(OUT_DIR, 'worker.js');
  assert.ok(fs.existsSync(bundlePath), 'Compiled worker.js bundle must exist');

  mf = new Miniflare({
    modules: true,
    scriptPath: bundlePath,
    compatibilityDate: '2026-08-01',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: { DB: 'kgx-local-workerd-db' },
    r2Buckets: { MEDIA_BUCKET: 'kgx-local-workerd-media' },
    bindings: {
      ACCESS_ISSUER: 'https://kgx-lab.cloudflareaccess.com',
      ACCESS_AUDIENCE: 'kgx-lab-aud',
      TRUSTED_ORIGIN: 'http://127.0.0.1',
      CSRF_SECRET: 'workerd-lab-csrf-secret-32-bytes-ok',
      CURSOR_SECRET: 'workerd-lab-cursor-secret-32-bytes',
      RATE_LIMIT_SECRET: 'workerd-lab-rl-secret-32-bytes-ok',
      ADMIN_SUBJECT_ALLOWLIST: 'admin-sub-1'
    }
  });

  const db = await mf.getD1Database('DB');
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

  const CAT_ID = '10000000-0000-4000-8000-000000000001';
  const MEDIA_ID = '20000000-0000-4000-8000-000000000001';
  const PROJ_ID = '30000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${CAT_ID}','biet-thu','Biệt thự',1)`),
    db.prepare(`INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,default_alt,status,revision,created_at,updated_at)
                VALUES ('${MEDIA_ID}','UPLOAD','r2/hero.jpg','hero.jpg','image/jpeg',10000,1600,1000,'Biệt thự vườn','READY',0,100,100)`),
    db.prepare(`INSERT INTO media_variants(id,media_id,profile,storage_key,format,width,height,byte_size,checksum)
                VALUES ('v1','${MEDIA_ID}','w960','media/variants/${MEDIA_ID}/w960.webp','webp',960,600,12000,'chk1')`),
    db.prepare(`INSERT INTO projects(id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at)
                VALUES ('${PROJ_ID}','KGX-01','biet-thu-nha-trang','Biệt thự Nha Trang','${CAT_ID}','Thiết kế biệt thự nhiệt đới','{"schemaVersion":1,"blocks":[{"type":"paragraph","text":"Chi tiết công trình"}]}','PUBLISHED',1000,0,1000,1000)`),
    db.prepare(`INSERT INTO project_services(project_id,service_code) VALUES ('${PROJ_ID}','thiet-ke-kien-truc')`),
    db.prepare(`INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt) VALUES ('pm1','${PROJ_ID}','${MEDIA_ID}','COVER',0,'Cover')`),
    db.prepare(`INSERT INTO homepage_sections(section_key,schema_version,content_document,revision,updated_at)
                VALUES ('hero',1,'{"schemaVersion":1,"title":"Không Gian Xanh","description":"Kiến trúc bền vững","featuredProjectIds":["${PROJ_ID}"],"pillars":[]}',1,1000)`)
  ]);

  const url = (await mf.ready).toString().replace(/\/$/, '');

  // Run security-lab runner against real workerd URL
  execFileSync('node', ['docker/security-lab/run-security-lab.mjs', url], { cwd: ROOT, stdio: 'inherit' });

  // Verify SSR + Public API + Rate Limit (P12) inside real workerd V8 isolate
  const cfEdgeHdr = { headers: { 'CF-Connecting-IP': '198.51.100.88' } };
  for (const p of ['/', '/gioi-thieu', '/dich-vu', '/lien-he', '/du-an/biet-thu-nha-trang', '/robots.txt', '/sitemap.xml']) {
    const r = await fetch(`${url}${p}`, cfEdgeHdr);
    assert.equal(r.status, 200, `workerd ${p} must return 200`);
  }
  const catApi = await fetch(`${url}/api/v1/public/categories`, cfEdgeHdr);
  assert.equal(catApi.status, 200);
  const projApi = await fetch(`${url}/api/v1/public/projects`, cfEdgeHdr);
  assert.equal(projApi.status, 200);
  assert.equal((await projApi.json()).items.length, 1);

  // Lead submit + P12 3/10m rate limit in real workerd
  for (let i = 0; i < 3; i++) {
    const lr = await fetch(`${url}/api/v1/public/leads`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '198.51.100.88', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name: `Khách ${i}`, phone: '0901234567' })
    });
    assert.equal(lr.status, 201);
  }
  const lr4 = await fetch(`${url}/api/v1/public/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '198.51.100.88', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'Khách 4', phone: '0901234567' })
  });
  assert.equal(lr4.status, 429);
  assert.ok(lr4.headers.get('retry-after'));

  console.log(JSON.stringify({ status: 'PASS', runtime: 'workerd', url, checks: ['security-lab', 'ssr-5', 'seo-2', 'public-api', 'lead-p12-429'] }));
} finally {
  if (mf) await mf.dispose();
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
}
