// Verification suite for Mockup v2 SSR Redesign, Facebook Fanpage Importer (CSV v2 + Bulk API), and UAT Demo Seed SQL.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../packages/web/src/app.ts';
import { createSsrHandlers } from '../packages/web/src/ssr/public-pages.ts';
import {
  CSV_V2_HEADERS,
  convertFacebookPosts,
  toBulkImportPayload,
  toCsvV2
} from './import-facebook-posts.mjs';
import { generateUatSeedSql } from './seed-uat-demo.mjs';

function makeMockPublicService() {
  const media1 = {
    id: '20000000-0000-4000-8000-000000000001',
    alt: 'Biệt thự Lavida',
    width: 1600,
    height: 1000,
    variants: [{ profile: 'w960', url: '/media/v1.webp', width: 960, height: 600 }]
  };
  const media2 = {
    id: '20000000-0000-4000-8000-000000000002',
    alt: 'Nội thất phòng khách',
    width: 1600,
    height: 1000,
    variants: [{ profile: 'w960', url: '/media/v2.webp', width: 960, height: 600 }]
  };
  const card1 = {
    id: '30000000-0000-4000-8000-000000000001',
    slug: 'lavida-residences',
    projectCode: 'KGX-01',
    title: 'Lavida Residences',
    category: { code: 'biet-thu', label: 'Biệt thự' },
    summary: 'Biệt thự nghỉ dưỡng nhiệt đới tại Vũng Tàu.',
    cover: media1,
    services: ['thiet-ke-kien-truc', 'thiet-ke-noi-that']
  };
  const card2 = {
    id: '30000000-0000-4000-8000-000000000002',
    slug: 'the-river-penthouse',
    projectCode: 'KGX-02',
    title: 'The River Penthouse',
    category: { code: 'can-ho', label: 'Căn hộ' },
    summary: 'Không gian penthouse ven sông Sài Gòn.',
    cover: media2,
    services: ['thiet-ke-noi-that', 'thi-cong']
  };

  return {
    async listCategories() {
      return { items: [{ code: 'biet-thu', label: 'Biệt thự' }, { code: 'can-ho', label: 'Căn hộ' }], nextCursor: null };
    },
    async getHomepage() {
      return {
        sections: [
          {
            key: 'hero',
            revision: 1,
            content: {
              title: 'Không Gian Xanh <script>xss()</script>',
              description: 'Kiến trúc bền vững & xưởng chế tác riêng.'
            }
          },
          {
            key: 'contact',
            revision: 1,
            content: {
              title: 'Liên hệ tư vấn',
              description: 'Đặt lịch trao đổi',
              hotline: '0909 888 234',
              email: 'hello@kgx.vn',
              zaloUrl: 'https://zalo.me/kgx',
              offices: [{ name: 'VP HCM', address: 'Q1, TP.HCM', phone: '028 3553 2468', mapUrl: 'javascript:alert(1)' }]
            }
          }
        ],
        featuredProjects: [card1, card2],
        estimatorEnabled: false
      };
    },
    async listPublicProjects() {
      return { items: [card1, card2], nextCursor: null };
    },
    async getPublicProjectBySlug(slug) {
      if (slug === 'lavida-residences') {
        return {
          ...card1,
          location: 'TP. Vũng Tàu',
          areaM2: 360,
          completionYear: 2025,
          conditionLabel: 'Đã bàn giao',
          body: { schemaVersion: 1, blocks: [{ type: 'paragraph', text: 'Nội dung hồ sơ chi tiết.' }] },
          climateConcept: 'Thông gió tự nhiên.',
          materials: ['Gỗ Óc Chó', 'Đá Marble'],
          seoTitle: null,
          seoDescription: null,
          media: [
            { usage: 'COVER', sortOrder: 0, asset: media1 },
            { usage: 'GALLERY', sortOrder: 1, asset: media2 },
            { usage: 'BEFORE', sortOrder: 0, asset: media1 }
          ],
          related: [card2]
        };
      }
      if (slug === 'with-comparator') {
        return {
          ...card2,
          location: 'TP.HCM',
          areaM2: 295,
          completionYear: 2025,
          conditionLabel: 'Cải tạo',
          body: { schemaVersion: 1, blocks: [] },
          climateConcept: null,
          materials: null,
          seoTitle: null,
          seoDescription: null,
          media: [
            { usage: 'COVER', sortOrder: 0, asset: media2 },
            { usage: 'BEFORE', sortOrder: 0, asset: media1 },
            { usage: 'AFTER', sortOrder: 1, asset: media2 }
          ],
          related: []
        };
      }
      return null;
    }
  };
}

test('SSR Redesign: renders full mockup v2 editorial sections, CSP nonce, XSS protection, and DESIGN.md compliance', async () => {
  const app = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers(makeMockPublicService())
  });

  for (const route of ['/', '/gioi-thieu', '/dich-vu', '/lien-he', '/du-an/lavida-residences']) {
    const res = await app.request(route);
    assert.equal(res.status, 200, `${route} must return 200`);
    const csp = res.headers.get('content-security-policy') ?? '';
    assert.match(csp, /script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/, `${route} must include CSP nonce`);
    assert.match(csp, /object-src 'none'/);
    const html = await res.text();
    assert.ok(html.includes('Be Vietnam Pro'), `${route} must use Be Vietnam Pro`);
    assert.ok(!html.includes('<script>xss()</script>'), `${route} must escape XSS`);
    assert.ok(!/Khái toán/i.test(html), `${route} must exclude deferred Khái toán (OD-01=C)`);
    assert.ok(!/javascript:alert/i.test(html), `${route} must block javascript: href`);
    assert.ok(html.includes('class="brand-logo"'), `${route} must render KGX SVG brand mark`);
  }

  const homeHtml = await (await app.request('/')).text();
  assert.ok(homeHtml.includes('hero-grid'), 'Homepage must render 2-col editorial hero');
  assert.ok(homeHtml.includes('hero-pillars'), 'Homepage must render 3-col hero pillars');
  assert.ok(homeHtml.includes('slide-switcher'), 'Homepage must render hero slide switcher');
  assert.ok(homeHtml.includes('span-7') && homeHtml.includes('span-5'), 'Homepage must render asymmetric 12-col portfolio grid');
  assert.ok(homeHtml.includes('services-sticky-card'), 'Homepage must render sticky services layout');
  assert.ok(homeHtml.includes('philosophy-ledger'), 'Homepage must render philosophy ledger');
  assert.ok(homeHtml.includes('voices-ledger'), 'Homepage must render client testimonials');
  assert.ok(homeHtml.includes('materials-strip'), 'Homepage must render charcoal factory specs');
  assert.ok(homeHtml.includes('kgxLeadForm'), 'Homepage must render consultation lead form');

  // Comparator invariant: only rendered when BOTH BEFORE & AFTER exist
  const noCompHtml = await (await app.request('/du-an/lavida-residences')).text();
  assert.ok(!noCompHtml.includes('data-comparator="true"'), 'Incomplete BEFORE without AFTER must not render comparator');

  const withCompHtml = await (await app.request('/du-an/with-comparator')).text();
  assert.ok(withCompHtml.includes('data-comparator="true"'), 'Complete BEFORE+AFTER must render comparator');

  // Hard Gate: zero forbidden fonts in packages/web/src
  const publicPagesSrc = fs.readFileSync(path.resolve(import.meta.dirname, '../packages/web/src/ssr/public-pages.ts'), 'utf8');
  assert.ok(!/font-mono|font-serif|JetBrains|Cormorant|monospace/i.test(publicPagesSrc), 'Forbidden font detected in public-pages.ts');
});

test('Facebook Fanpage Importer: converts exported posts into canonical 24-col CSV v2 and Bulk Import JSON', () => {
  const sampleExport = [
    {
      text: '🏡 BIỆT THỰ VƯỜN NHIỆT ĐỚI VŨNG TÀU 360m² ✨\nThiết kế kiến trúc & thi công nội thất gỗ óc chó trọn gói 2025.\n#khonggianxanh #bietthu',
      images: ['https://cdn.example.com/cover.jpg', 'https://cdn.example.com/living.jpg', 'https://cdn.example.com/kitchen.jpg']
    },
    {
      text: 'BIỆT THỰ VƯỜN NHIỆT ĐỚI VŨNG TÀU 360m²\nPhiên bản cải tạo mặt tiền nhà phố Đà Nẵng 180 m2.',
      media: [{ photo_image: { uri: 'https://cdn.example.com/p2.jpg' } }]
    }
  ];

  const rows = convertFacebookPosts(sampleExport);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].project_code, 'KGX-FB-001');
  assert.equal(rows[0].category, 'biet-thu');
  assert.equal(rows[0].area_m2, 360);
  assert.equal(rows[0].location, 'Bà Rịa — Vũng Tàu');
  assert.equal(rows[0].completion_year, 2025);
  assert.ok(rows[0].services.includes('thiet-ke-kien-truc'));
  assert.ok(rows[0].services.includes('thiet-ke-noi-that'));
  assert.ok(rows[0].services.includes('thi-cong'));
  assert.equal(rows[0].cover_ref, 'https://cdn.example.com/cover.jpg');
  assert.equal(rows[0].gallery_refs.length, 2);
  assert.notEqual(rows[0].slug, rows[1].slug, 'Duplicate titles must receive unique slugs');

  const csv = toCsvV2(rows);
  const headerLine = csv.split('\n')[0];
  const canonicalHeader = fs
    .readFileSync(path.resolve(import.meta.dirname, '../docs/contracts/projects-import-v1.csv'), 'utf8')
    .split(/\r?\n/)[0];
  assert.equal(headerLine, canonicalHeader, 'CSV v2 header must match docs/contracts/projects-import-v1.csv exactly');
  assert.equal(CSV_V2_HEADERS.length, 24);

  const bulk = toBulkImportPayload(rows);
  assert.equal(bulk.rows.length, 2);
  assert.equal(bulk.rows[0].projectCode, 'KGX-FB-001');
});

test('UAT Demo Seed SQL: executes cleanly and idempotently against canonical schema.sqlite.sql', () => {
  const schemaSql = fs.readFileSync(path.resolve(import.meta.dirname, '../docs/contracts/schema.sqlite.sql'), 'utf8');
  const seedSql = generateUatSeedSql(1735689600000);
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);
  db.exec(seedSql);
  db.exec(seedSql); // idempotency check

  const catCount = db.prepare('SELECT COUNT(*) AS c FROM project_categories').get().c;
  const secCount = db.prepare('SELECT COUNT(*) AS c FROM homepage_sections').get().c;
  const projCount = db.prepare("SELECT COUNT(*) AS c FROM projects WHERE status='PUBLISHED'").get().c;
  const svcCount = db.prepare('SELECT COUNT(*) AS c FROM project_services').get().c;
  const groupCount = db.prepare('SELECT COUNT(*) AS c FROM site_menus WHERE parent_id IS NULL').get().c;
  const subCount = db.prepare('SELECT COUNT(*) AS c FROM site_menus WHERE parent_id IS NOT NULL').get().c;

  assert.equal(catCount, 5);
  assert.equal(secCount, 5);
  assert.equal(projCount, 4);
  assert.ok(svcCount >= 9);
  assert.equal(groupCount, 4, 'Must seed 4 top-level menu groups');
  assert.equal(subCount, 9, 'Must seed 9 submenus');
  db.close();
});
