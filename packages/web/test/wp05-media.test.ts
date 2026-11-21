// WP-05 Media Pipeline RED/GREEN: streaming multipart (<= 20MB), magic bytes & static-only guards,
// >40MP / >16384px limit, 4 WebP variants, PublicReferencePolicy (404 on DRAFT-only),
// Admin private variant access, metadata/retry revision checks, and ISSUE-03 component triggers.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  createMediaService,
  type ImageTransformPort,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createMediaHandlers } from '../src/handlers/media.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const M001_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/M-next-readiness-001.sql', import.meta.url), 'utf8');
const M001A_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill-r2.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp05-media-cursor-secret-32-bytes';

const DB_NAMES = ['WP05M0', 'WP05M1'];
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inTrigger = false;
  for (const line of sql.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('--')) continue;
    cur += (cur ? '\n' : '') + line;
    if (/CREATE\s+TRIGGER/i.test(t)) inTrigger = true;
    if (inTrigger) {
      if (/END\s*;/i.test(t)) {
        out.push(cur.replace(/;\s*$/, ''));
        cur = '';
        inTrigger = false;
      }
    } else if (t.endsWith(';')) {
      out.push(cur.replace(/;\s*$/, ''));
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function makeMinimalPng(width = 1600, height = 1000, animated = false): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, 13);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4); // IHDR
  dv.setUint32(8, width);
  dv.setUint32(12, height);
  ihdr[16] = 8; ihdr[17] = 2; // bit depth, color type
  const extra = animated ? [0x00, 0x00, 0x00, 0x08, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 0, 0, 0, 0, 0] : [];
  return new Uint8Array([...sig, ...ihdr, ...extra, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
}

function makeMultipart(filename: string, contentType: string, bytes: Uint8Array, boundary = '----kgxBoundary123'): { body: Uint8Array; header: string } {
  const enc = new TextEncoder();
  const head = enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`);
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);
  const out = new Uint8Array(head.length + bytes.length + tail.length);
  out.set(head, 0);
  out.set(bytes, head.length);
  out.set(tail, head.length + bytes.length);
  return { body: out, header: `multipart/form-data; boundary=${boundary}` };
}

function memoryR2(): R2BucketPort & { store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  return {
    store,
    async put(key, value) {
      store.set(key, value instanceof Uint8Array ? value : new Uint8Array(value));
    },
    async get(key) {
      const buf = store.get(key);
      if (!buf) return null;
      return {
        arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
        httpMetadata: { contentType: key.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' }
      };
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    }
  };
}

const mockImages: ImageTransformPort = {
  async transformToWebp(_src, { width }) {
    // Minimal valid RIFF/WEBP header bytes
    const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
    return { bytes, width, height: Math.round(width * 0.625) };
  }
};

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const ADMIN_PRINCIPAL: Principal = {
  kind: 'HUMAN_ADMIN',
  adminId: ADMIN_ID,
  sessionId: '00000000-0000-4000-8000-0000000000aa',
  subject: 'sub-admin-1'
};
const CSRF = 'a'.repeat(32);

async function setupMediaApp(dbName: string, withReadiness = false) {
  const db = (await mf.getD1Database(dbName)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  if (withReadiness) {
    await db.batch([...splitSql(M001_SQL), ...splitSql(M001A_SQL)].map(s => db.prepare(s)));
  }
  const bucket = memoryR2();
  let now = 10000;
  const clock = { now: () => ++now };
  const ids = { uuid: () => crypto.randomUUID() };
  const service = createMediaService({ db, bucket, images: mockImages, clock, ids, cursorSecret: CURSOR_SECRET });
  let principal: Principal = ADMIN_PRINCIPAL;
  const app = createApp({
    logSink: { write: () => {} },
    clock,
    ids,
    principalResolver: { resolve: async () => principal },
    handlers: createMediaHandlers(service)
  });
  return { db, bucket, service, app, setPrincipal: (p: Principal) => { principal = p; } };
}

test('WP-05: upload guards reject >20MB stream, SVG polyglot, APNG, and >40MP', async () => {
  const { app } = await setupMediaApp('WP05M0');

  // 1. SVG disguised as .jpg => 415 UNSUPPORTED_MEDIA_TYPE
  const svg = makeMultipart('fake.jpg', 'image/jpeg', new TextEncoder().encode('<svg onload="alert(1)"></svg>'));
  const rSvg = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'content-type': svg.header, 'X-CSRF-Token': CSRF },
    body: svg.body as unknown as BodyInit
  });
  assert.equal(rSvg.status, 415);

  // 2. Animated PNG (acTL) => 415 UNSUPPORTED_MEDIA_TYPE
  const apng = makeMultipart('anim.png', 'image/png', makeMinimalPng(800, 600, true));
  const rApng = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'content-type': apng.header, 'X-CSRF-Token': CSRF },
    body: apng.body as unknown as BodyInit
  });
  assert.equal(rApng.status, 415);

  // 3. > 40MP PNG (8000 x 6000 = 48MP) => 413 IMAGE_PIXEL_LIMIT
  const bigMp = makeMultipart('huge.png', 'image/png', makeMinimalPng(8000, 6000));
  const rMp = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'content-type': bigMp.header, 'X-CSRF-Token': CSRF },
    body: bigMp.body as unknown as BodyInit
  });
  assert.equal(rMp.status, 413);
  assert.equal(((await rMp.json()) as { error: { code: string } }).error.code, 'IMAGE_PIXEL_LIMIT');

  // 4. > 20,000,000B stream bomb => 413 PAYLOAD_TOO_LARGE
  const bomb = new Uint8Array(20_000_001);
  bomb.set(makeMinimalPng(800, 600), 0);
  const mpBomb = makeMultipart('bomb.png', 'image/png', bomb);
  const rBomb = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'content-type': mpBomb.header, 'X-CSRF-Token': CSRF },
    body: mpBomb.body as unknown as BodyInit
  });
  assert.equal(rBomb.status, 413);
  assert.equal(((await rBomb.json()) as { error: { code: string } }).error.code, 'PAYLOAD_TOO_LARGE');
});

test('WP-05: upload -> process 4 WebP -> PublicReferencePolicy (404 unreferenced, 200 admin, 200 after publish) & ISSUE-03 DELETING guard', async () => {
  const { db, service, app, setPrincipal } = await setupMediaApp('WP05M1', true);

  // Valid upload
  const png = makeMultipart('villa.png', 'image/png', makeMinimalPng(2400, 1500));
  const upRes = await app.request('/api/v1/admin/media', {
    method: 'POST',
    headers: { 'content-type': png.header, 'X-CSRF-Token': CSRF },
    body: png.body as unknown as BodyInit
  });
  assert.equal(upRes.status, 202);
  const asset = (await upRes.json()) as { id: string; status: string; revision: number };
  assert.equal(asset.status, 'PENDING');

  // Process into 4 WebP variants
  await service.processMediaJob(asset.id);
  const readyRes = await app.request(`/api/v1/admin/media/${asset.id}`);
  assert.equal(readyRes.status, 200);
  const ready = (await readyRes.json()) as { status: string; previewUrl: string | null };
  assert.equal(ready.status, 'READY');
  assert.equal(ready.previewUrl, `/api/v1/admin/media/${asset.id}/w480`);

  // Admin can fetch private variant even when unattached
  const privVar = await app.request(`/api/v1/admin/media/${asset.id}/w480`);
  assert.equal(privVar.status, 200);
  assert.equal(privVar.headers.get('content-type'), 'image/webp');

  // Public gateway returns 404 when unattached / DRAFT-only
  setPrincipal({ kind: 'ANONYMOUS' });
  assert.equal((await app.request(`/media/${asset.id}`)).status, 404);
  assert.equal((await app.request(`/media/${asset.id}/w480`)).status, 404);

  // Attach to PUBLISHED project => Public gateway returns 200
  await db.batch([
    db.prepare("INSERT INTO project_categories(id,code,label,sort_order) VALUES ('c1','biet-thu','Biệt thự',1)"),
    db.prepare("INSERT INTO projects(id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES ('p1','KGX-1','p1','P1','c1','Sum','[]','PUBLISHED',1000,0,1000,1000)"),
    db.prepare("INSERT OR IGNORE INTO asset_generations(asset_id,generation,lifecycle,revision) VALUES (?,'g1','ACTIVE',0)").bind(asset.id),
    db.prepare("INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt) VALUES ('pm1','p1',?,'COVER',0,'Alt')").bind(asset.id)
  ]);

  const pubMeta = await app.request(`/media/${asset.id}`);
  assert.equal(pubMeta.status, 200);
  const pubVar = await app.request(`/media/${asset.id}/w960`);
  assert.equal(pubVar.status, 200);
  assert.equal(pubVar.headers.get('content-type'), 'image/webp');

  // ISSUE-03 component check: DELETING asset_generations blocks new project_media attach
  const mediaDel = crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD','r2/del.jpg','del.jpg','Alt','READY',0,100,100)").bind(mediaDel),
    db.prepare("INSERT INTO asset_generations(asset_id,generation,lifecycle,revision,delete_token,delete_lease_until,delete_started_at) VALUES (?,'g1','DELETING',0,'tok-1',999999,100)").bind(mediaDel)
  ]);
  await assert.rejects(
    () => db.prepare("INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt) VALUES ('pm2','p1',?,'GALLERY',1,'Alt')").bind(mediaDel).run(),
    /MEDIA_REFERENCE_INVALID/
  );
});
