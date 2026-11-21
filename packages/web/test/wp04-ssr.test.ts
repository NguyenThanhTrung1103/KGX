// WP-04 Public SSR Routes RED/GREEN: 5 SSR routes (/, /gioi-thieu, /dich-vu, /lien-he, /du-an/:slug),
// 404 on DRAFT & /dich-vu/:slug, XSS escaping, comparator completeness, and DESIGN.md Hard Gates.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import { createPublicReadService, type SqlDatabase } from '../../core-ts/src/index.ts';
import { createSsrHandlers } from '../src/ssr/public-pages.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp04-ssr-cursor-secret-32-bytes-ok';

const DB_NAMES = ['WP04SSR0'];
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

const CAT_VILLA = '10000000-0000-4000-8000-000000000001';
const MEDIA_1 = '20000000-0000-4000-8000-000000000001';
const MEDIA_2 = '20000000-0000-4000-8000-000000000002';
const PROJ_PUB = '30000000-0000-4000-8000-000000000001';
const PROJ_DRAFT = '30000000-0000-4000-8000-000000000099';

async function setupSsrApp() {
  const db = (await mf.getD1Database(DB_NAMES[0]!)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

  const heroDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Không Gian Xanh <script>xss()</script>',
    description: 'Kiến trúc bền vững',
    featuredProjectIds: [PROJ_PUB],
    pillars: [{ label: 'Kinh nghiệm', value: '10 năm' }],
    slides: [{ mediaId: MEDIA_1, alt: 'Hero Slide' }]
  });
  const aboutDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Về Không Gian Xanh',
    description: 'Triết lý thiết kế',
    philosophies: [{ title: 'Ánh sáng tự nhiên', description: 'Tối ưu thông gió', mediaId: null }],
    testimonials: [{ name: 'Anh Minh', quote: 'Rất hài lòng', context: 'Biệt thự Nha Trang', mediaId: null }]
  });
  const servicesDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Dịch vụ cốt lõi',
    description: 'Thiết kế và thi công trọn gói',
    items: [{ title: 'Thiết kế kiến trúc', description: 'Hồ sơ kỹ thuật đầy đủ', mediaId: null }]
  });
  const factoryDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Xưởng nội thất 2.500m²',
    description: 'Sản xuất trực tiếp',
    beforeMediaId: null,
    afterMediaId: null,
    beforeAlt: 'Trước',
    afterAlt: 'Sau',
    specifications: [{ label: 'Quy mô', value: '2.500 m²' }]
  });
  const contactDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Liên hệ tư vấn',
    description: 'Đặt lịch trao đổi',
    hotline: '+84901234567',
    email: 'hello@kgx.vn',
    offices: [{ name: 'Văn phòng Nha Trang', address: '123 Trần Phú', phone: '+84901234567', mapUrl: 'https://maps.example.com/1' }],
    privacyNotice: 'Cam kết bảo mật thông tin.',
    zaloUrl: 'https://zalo.me/kgx'
  });

  const seed = [
    `INSERT INTO project_categories(id, code, label, sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1)`,
    `INSERT INTO media_assets(id, source_kind, private_source_key, original_filename, detected_type, byte_size, width, height, default_alt, status, revision, created_at, updated_at)
     VALUES ('${MEDIA_1}','UPLOAD','r2/1.jpg','1.jpg','image/jpeg',10000,1600,1000,'Alt 1','READY',0,100,100),
            ('${MEDIA_2}','UPLOAD','r2/2.jpg','2.jpg','image/jpeg',10000,1600,1000,'Alt 2','READY',0,100,100)`,
    `INSERT INTO media_variants(id, media_id, profile, storage_key, format, width, height, byte_size, checksum)
     VALUES ('v1','${MEDIA_1}','w960','r2/v1.webp','webp',960,600,12000,'a'),
            ('v2','${MEDIA_2}','w960','r2/v2.webp','webp',960,600,12000,'b')`,
    `INSERT INTO projects(id, project_code, slug, title, category_id, location, area_m2, completion_year, condition_label, summary, body_document, status, published_at, revision, created_at, updated_at)
     VALUES ('${PROJ_PUB}','KGX-01','biet-thu-vuon','Biệt thự vườn','${CAT_VILLA}','Nha Trang',320,2025,'Xây mới','Tóm tắt biệt thự','{"schemaVersion":1,"blocks":[{"type":"paragraph","text":"Nội dung chi tiết"}]}','PUBLISHED',3000,1,1000,3000),
            ('${PROJ_DRAFT}','KGX-99','du-an-nhap','Dự án nháp','${CAT_VILLA}','Nha Trang',200,2025,'Xây mới','Nháp','{"schemaVersion":1,"blocks":[]}','DRAFT',NULL,0,1000,1000)`,
    `INSERT INTO project_services(project_id, service_code) VALUES ('${PROJ_PUB}','thiet-ke-kien-truc'),('${PROJ_DRAFT}','thiet-ke-kien-truc')`,
    `INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt)
     VALUES ('pm1','${PROJ_PUB}','${MEDIA_1}','COVER',0,'Cover 1'),
            ('pm2','${PROJ_PUB}','${MEDIA_2}','GALLERY',1,'Gallery 1'),
            ('pm3','${PROJ_PUB}','${MEDIA_1}','BEFORE',0,'Trước (thiếu AFTER)'),
            ('pm4','${PROJ_DRAFT}','${MEDIA_1}','COVER',0,'Cover nháp')`,
    `INSERT INTO homepage_sections(section_key, schema_version, content_document, revision, updated_at)
     VALUES ('hero',1,'${heroDoc}',1,1000),
            ('services',1,'${servicesDoc}',1,1000),
            ('about',1,'${aboutDoc}',1,1000),
            ('factory',1,'${factoryDoc}',1,1000),
            ('contact',1,'${contactDoc}',1,1000)`
  ];
  await db.batch(seed.map(s => db.prepare(s)));

  const service = createPublicReadService({ db, cursorSecret: CURSOR_SECRET });
  return createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers(service)
  });
}

test('WP-04 SSR: 5 public routes render valid DESIGN.md HTML, escape XSS, and return 404 for DRAFT & /dich-vu/:slug', async () => {
  const app = await setupSsrApp();

  for (const route of ['/', '/gioi-thieu', '/dich-vu', '/lien-he', `/du-an/biet-thu-vuon`]) {
    const res = await app.request(route);
    assert.equal(res.status, 200, `${route} should return 200`);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const html = await res.text();
    assert.ok(html.includes('Be Vietnam Pro'), `${route} must use Be Vietnam Pro`);
    assert.ok(!html.includes('<script>xss()</script>'), `${route} must escape XSS`);
    assert.ok(!/Khái toán/i.test(html), `${route} must not include deferred Khái toán (OD-01=C)`);
  }

  // Homepage checks
  const homeHtml = await (await app.request('/')).text();
  assert.ok(homeHtml.includes('Biệt thự vườn'));
  assert.ok(!homeHtml.includes('Dự án nháp'));
  assert.ok(homeHtml.includes('&lt;script&gt;xss()&lt;/script&gt;'));

  // Detail page checks: incomplete BEFORE without AFTER must NOT render comparator
  const detailHtml = await (await app.request('/du-an/biet-thu-vuon')).text();
  assert.ok(detailHtml.includes('Nội dung chi tiết'));
  assert.ok(!detailHtml.includes('data-comparator="true"'));

  // DRAFT slug => 404
  assert.equal((await app.request('/du-an/du-an-nhap')).status, 404);
  // Forbidden /dich-vu/:slug => 404
  assert.equal((await app.request('/dich-vu/thiet-ke-kien-truc')).status, 404);
});

test('WP-04 DESIGN.md Hard Gate: zero forbidden fonts in packages/web/src', () => {
  const srcDir = path.resolve(import.meta.dirname, '../src');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'generated') walk(full);
      } else if (/\.(ts|js|css|html)$/.test(e.name)) {
        files.push(full);
      }
    }
  };
  walk(srcDir);
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/font-mono|font-serif|JetBrains|Cormorant|monospace/i.test(content), `Forbidden font in ${f}`);
  }
});
