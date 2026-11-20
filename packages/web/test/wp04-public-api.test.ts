// WP-04 Public Read APIs RED/GREEN: categories, homepage, listPublicProjects (signed cursor + filters),
// publicProject (404 on DRAFT, zero storage key leakage, comparator safety).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import { createPublicReadService, type SqlDatabase } from '../../core-ts/src/index.ts';
import { createPublicHandlers } from '../src/handlers/public.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp04-test-cursor-hmac-secret-32-bytes';

const DB_NAMES = Array.from({ length: 3 }, (_, i) => `WP04P${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());
let dbIdx = 0;

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

const CAT_VILLA = '10000000-0000-4000-8000-000000000001';
const CAT_HOUSE = '10000000-0000-4000-8000-000000000002';
const MEDIA_1 = '20000000-0000-4000-8000-000000000001';
const MEDIA_2 = '20000000-0000-4000-8000-000000000002';
const MEDIA_BEFORE = '20000000-0000-4000-8000-000000000003';
const PROJ_1 = '30000000-0000-4000-8000-000000000001';
const PROJ_2 = '30000000-0000-4000-8000-000000000002';
const PROJ_3 = '30000000-0000-4000-8000-000000000003';
const PROJ_DRAFT = '30000000-0000-4000-8000-000000000099';

async function seededDb(): Promise<SqlDatabase> {
  const db = (await mf.getD1Database(DB_NAMES[dbIdx++]!)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

  const seed = [
    `INSERT INTO project_categories(id, code, label, sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1),('${CAT_HOUSE}','nha-pho','Nhà phố',2)`,
    `INSERT INTO media_assets(id, source_kind, private_source_key, original_filename, detected_type, byte_size, width, height, default_alt, status, revision, created_at, updated_at)
     VALUES ('${MEDIA_1}','UPLOAD','r2-secret/private/orig-1.jpg','orig1.jpg','image/jpeg',100000,2400,1600,'Mặt tiền biệt thự','READY',0,100,100),
            ('${MEDIA_2}','UPLOAD','r2-secret/private/orig-2.jpg','orig2.jpg','image/jpeg',100000,1600,1200,'Nội thất nhà phố','READY',0,100,100),
            ('${MEDIA_BEFORE}','UPLOAD','r2-secret/private/orig-3.jpg','orig3.jpg','image/jpeg',90000,1600,1200,'Hiện trạng cũ','READY',0,100,100)`,
    `INSERT INTO media_variants(id, media_id, profile, storage_key, format, width, height, byte_size, checksum)
     VALUES ('v1','${MEDIA_1}','w480','r2-secret/var/m1-480.webp','webp',480,320,12000,'abc'),
            ('v2','${MEDIA_1}','w960','r2-secret/var/m1-960.webp','webp',960,640,24000,'def'),
            ('v3','${MEDIA_2}','w480','r2-secret/var/m2-480.webp','webp',480,360,11000,'ghi'),
            ('v4','${MEDIA_BEFORE}','w480','r2-secret/var/m3-480.webp','webp',480,360,10000,'jkl')`,
    `INSERT INTO projects(id, project_code, slug, title, category_id, location, area_m2, completion_year, condition_label, summary, body_document, status, published_at, revision, created_at, updated_at)
     VALUES ('${PROJ_1}','KGX-01','biet-thu-vuon-nha-trang','Biệt thự vườn Nha Trang','${CAT_VILLA}','Nha Trang',320.5,2025,'Xây mới','Tóm tắt 1','[]','PUBLISHED',3000,1,1000,3000),
            ('${PROJ_2}','KGX-02','nha-pho-hai-mat-tien','Nhà phố hai mặt tiền','${CAT_HOUSE}','Khánh Hòa',140,2025,'Cải tạo','Tóm tắt 2','[]','PUBLISHED',2000,1,1000,2000),
            ('${PROJ_3}','KGX-03','biet-thu-doi-bien','Biệt thự đồi biển','${CAT_VILLA}','Cam Ranh',410,2026,'Xây mới','Tóm tắt 3','[]','PUBLISHED',1000,1,1000,1000),
            ('${PROJ_DRAFT}','KGX-99','du-an-nhap-bi-mat','Dự án nháp bí mật','${CAT_VILLA}','Nha Trang',500,2026,'Xây mới','Nháp','[]','DRAFT',NULL,0,1000,1000)`,
    `INSERT INTO project_services(project_id, service_code)
     VALUES ('${PROJ_1}','thiet-ke-kien-truc'),('${PROJ_1}','thi-cong'),
            ('${PROJ_2}','thiet-ke-noi-that'),
            ('${PROJ_3}','thiet-ke-kien-truc'),
            ('${PROJ_DRAFT}','thiet-ke-kien-truc')`,
    `INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt)
     VALUES ('pm1','${PROJ_1}','${MEDIA_1}','COVER',0,'Ảnh bìa biệt thự 1'),
            ('pm2','${PROJ_1}','${MEDIA_2}','GALLERY',1,'Phòng khách 1'),
            ('pm3','${PROJ_1}','${MEDIA_BEFORE}','BEFORE',0,'Trước cải tạo (thiếu AFTER)'),
            ('pm4','${PROJ_2}','${MEDIA_2}','COVER',0,'Ảnh bìa nhà phố 2'),
            ('pm5','${PROJ_3}','${MEDIA_1}','COVER',0,'Ảnh bìa biệt thự 3'),
            ('pm6','${PROJ_DRAFT}','${MEDIA_1}','COVER',0,'Ảnh bìa nháp')`,
    `INSERT INTO homepage_sections(section_key, schema_version, content_document, revision, updated_at)
     VALUES ('hero',1,'{"headline":"Không Gian Xanh","slides":[{"mediaId":"${MEDIA_1}","alt":"Hero 1"}]}',1,1000)`,
    `INSERT INTO homepage_project_refs(section_key, project_id, slot_path)
     VALUES ('hero','${PROJ_1}','/featured/0'),('hero','${PROJ_DRAFT}','/featured/1')`
  ];
  await db.batch(seed.map(s => db.prepare(s)));
  return db;
}

async function setupPublicApp() {
  const db = await seededDb();
  const service = createPublicReadService({ db, cursorSecret: CURSOR_SECRET });
  const app = createApp({
    logSink: { write: () => {} },
    handlers: createPublicHandlers(service)
  });
  return { db, app };
}

test('WP-04: categories and homepage return contract data, estimatorEnabled=false, zero DRAFT or storage key leaks', async () => {
  const { app } = await setupPublicApp();

  const catRes = await app.request('/api/v1/public/categories');
  assert.equal(catRes.status, 200);
  const catBody = await catRes.json() as { items: { code: string; label: string }[]; nextCursor: string | null };
  assert.deepEqual(catBody, {
    items: [
      { code: 'biet-thu', label: 'Biệt thự' },
      { code: 'nha-pho', label: 'Nhà phố' }
    ],
    nextCursor: null
  });

  const hpRes = await app.request('/api/v1/public/homepage');
  assert.equal(hpRes.status, 200);
  const hpText = await hpRes.text();
  assert.ok(!hpText.includes('r2-secret'), 'storage key must never leak in public response');
  assert.ok(!hpText.includes('du-an-nhap-bi-mat'), 'DRAFT project must never leak in homepage');
  const hp = JSON.parse(hpText) as {
    sections: { key: string; revision: number }[];
    featuredProjects: { slug: string; cover: { variants: { url: string }[] } }[];
    estimatorEnabled: boolean;
  };
  assert.equal(hp.estimatorEnabled, false);
  assert.equal(hp.sections.length, 1);
  assert.equal(hp.sections[0]!.key, 'hero');
  assert.equal(hp.featuredProjects.length, 1);
  assert.equal(hp.featuredProjects[0]!.slug, 'biet-thu-vuon-nha-trang');
  assert.equal(hp.featuredProjects[0]!.cover.variants[0]!.url, `/media/${MEDIA_1}/w480`);
});

test('WP-04: listPublicProjects filters category+service, paginates with signed cursor, rejects tampered/mismatched cursor 400', async () => {
  const { app } = await setupPublicApp();

  // Page 1 (limit=2) -> PROJ_1 (published 3000), PROJ_2 (published 2000), excludes DRAFT
  const p1 = await app.request('/api/v1/public/projects?limit=2');
  assert.equal(p1.status, 200);
  const b1 = await p1.json() as { items: { slug: string }[]; nextCursor: string | null };
  assert.deepEqual(b1.items.map(i => i.slug), ['biet-thu-vuon-nha-trang', 'nha-pho-hai-mat-tien']);
  assert.ok(b1.nextCursor);

  // Page 2 with signed cursor -> PROJ_3 (published 1000)
  const p2 = await app.request(`/api/v1/public/projects?limit=2&cursor=${encodeURIComponent(b1.nextCursor!)}`);
  assert.equal(p2.status, 200);
  const b2 = await p2.json() as { items: { slug: string }[]; nextCursor: string | null };
  assert.deepEqual(b2.items.map(i => i.slug), ['biet-thu-doi-bien']);
  assert.equal(b2.nextCursor, null);

  // Filter intersection: category=biet-thu & service=thi-cong -> only PROJ_1
  const filtered = await app.request('/api/v1/public/projects?category=biet-thu&service=thi-cong');
  assert.equal(filtered.status, 200);
  const fb = await filtered.json() as { items: { slug: string; services: string[] }[] };
  assert.deepEqual(fb.items.map(i => i.slug), ['biet-thu-vuon-nha-trang']);

  // Negative: tampered cursor -> 400 INVALID_CURSOR
  const badSig = await app.request(`/api/v1/public/projects?cursor=${encodeURIComponent(b1.nextCursor! + 'x')}`);
  assert.equal(badSig.status, 400);
  assert.equal((await badSig.json() as { error: { code: string } }).error.code, 'INVALID_CURSOR');

  // Negative: valid cursor reused under a different filter -> 400 INVALID_CURSOR
  const wrongFilter = await app.request(`/api/v1/public/projects?category=biet-thu&cursor=${encodeURIComponent(b1.nextCursor!)}`);
  assert.equal(wrongFilter.status, 400);
  assert.equal((await wrongFilter.json() as { error: { code: string } }).error.code, 'INVALID_CURSOR');
});

test('WP-04: publicProject returns published detail (hiding incomplete BEFORE/AFTER) and 404 on DRAFT', async () => {
  const { app } = await setupPublicApp();

  const res = await app.request('/api/v1/public/projects/biet-thu-vuon-nha-trang');
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(!text.includes('r2-secret'), 'storage key must never leak in publicProject');
  const proj = JSON.parse(text) as {
    slug: string;
    services: string[];
    media: { usage: string }[];
    related: { slug: string }[];
  };
  assert.equal(proj.slug, 'biet-thu-vuon-nha-trang');
  assert.deepEqual(proj.services.sort(), ['thi-cong', 'thiet-ke-kien-truc']);
  // Incomplete comparator (BEFORE without AFTER) must be omitted
  assert.ok(!proj.media.some(m => m.usage === 'BEFORE' || m.usage === 'AFTER'));
  assert.deepEqual(proj.media.map(m => m.usage), ['COVER', 'GALLERY']);
  // Related includes PROJ_3 (same category, published), excludes self and DRAFT
  assert.deepEqual(proj.related.map(r => r.slug), ['biet-thu-doi-bien']);

  // Security negative: DRAFT slug -> 404 NOT_FOUND (same as nonexistent)
  const draftRes = await app.request('/api/v1/public/projects/du-an-nhap-bi-mat');
  assert.equal(draftRes.status, 404);
  assert.equal((await draftRes.json() as { error: { code: string } }).error.code, 'NOT_FOUND');

  const missingRes = await app.request('/api/v1/public/projects/khong-ton-tai');
  assert.equal(missingRes.status, 404);
});
