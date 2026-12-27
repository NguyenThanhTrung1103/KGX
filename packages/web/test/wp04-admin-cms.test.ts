// WP-04 Admin CMS RED/GREEN: Admin Homepage (GET/PUT), Admin Projects (list/create/get/update/publish/unpublish/preview),
// DR-P02, expectedRevision, acknowledgeUrlChange, HOMEPAGE_REFERENCE_CONFLICT, idempotency, atomic audit_entries.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  createAdminHomepageService,
  createAdminProjectsService,
  type Principal,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createAdminHomepageHandlers } from '../src/handlers/admin-homepage.ts';
import { createAdminProjectsHandlers } from '../src/handlers/admin-projects.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp04-admin-cursor-hmac-secret-32b';

const DB_NAMES = Array.from({ length: 4 }, (_, i) => `WP04A${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());
let dbIdx = 0;

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const CAT_VILLA = '10000000-0000-4000-8000-000000000001';
const CAT_HOUSE = '10000000-0000-4000-8000-000000000002';
const MEDIA_1 = '20000000-0000-4000-8000-000000000001';
const MEDIA_2 = '20000000-0000-4000-8000-000000000002';
const MEDIA_PENDING = '20000000-0000-4000-8000-000000000003';
const PROJ_PUB = '30000000-0000-4000-8000-000000000001';
const PROJ_PUB_2 = '30000000-0000-4000-8000-000000000002';

const ADMIN_PRINCIPAL: Principal = {
  kind: 'HUMAN_ADMIN',
  adminId: ADMIN_ID,
  sessionId: '00000000-0000-4000-8000-0000000000aa',
  subject: 'sub-admin-1'
};

const CSRF = 'a'.repeat(32);

async function seededDb(): Promise<SqlDatabase> {
  const db = (await mf.getD1Database(DB_NAMES[dbIdx++]!)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));

  const heroDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Không Gian Xanh',
    description: 'Studio kiến trúc',
    featuredProjectIds: [PROJ_PUB],
    pillars: [{ label: 'Kinh nghiệm', value: '10 năm' }],
    slides: [{ mediaId: MEDIA_1, alt: 'Hero 1' }]
  });

  const seed = [
    `INSERT INTO admin_users(id, normalized_email, identity_issuer, identity_subject, active, created_at, updated_at)
     VALUES ('${ADMIN_ID}','admin@kgx.local','https://kgx.cloudflareaccess.com','sub-admin-1',1,100,100)`,
    `INSERT INTO project_categories(id, code, label, sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1),('${CAT_HOUSE}','nha-pho','Nhà phố',2)`,
    `INSERT INTO media_assets(id, source_kind, private_source_key, original_filename, detected_type, byte_size, width, height, default_alt, status, revision, created_at, updated_at)
     VALUES ('${MEDIA_1}','UPLOAD','r2/1.jpg','1.jpg','image/jpeg',10000,1600,1000,'Alt 1','READY',0,100,100),
            ('${MEDIA_2}','UPLOAD','r2/2.jpg','2.jpg','image/jpeg',10000,1600,1000,'Alt 2','READY',0,100,100),
            ('${MEDIA_PENDING}','UPLOAD','r2/3.jpg','3.jpg','image/jpeg',10000,1600,1000,'Alt 3','PENDING',0,100,100)`,
    `INSERT INTO projects(id, project_code, slug, title, category_id, location, area_m2, completion_year, condition_label, summary, body_document, status, published_at, revision, created_at, updated_at)
     VALUES ('${PROJ_PUB}','KGX-01','biet-thu-1','Biệt thự 1','${CAT_VILLA}','Nha Trang',300,2025,'Xây mới','Tóm tắt 1','{"schemaVersion":1,"blocks":[]}','PUBLISHED',1000,1,100,1000),
            ('${PROJ_PUB_2}','KGX-02','nha-pho-2','Nhà phố 2','${CAT_HOUSE}','Cam Ranh',150,2025,'Cải tạo','Tóm tắt 2','{"schemaVersion":1,"blocks":[]}','PUBLISHED',2000,1,100,2000)`,
    `INSERT INTO project_services(project_id, service_code)
     VALUES ('${PROJ_PUB}','thiet-ke-kien-truc'),('${PROJ_PUB_2}','thiet-ke-noi-that')`,
    `INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt)
     VALUES ('pm1','${PROJ_PUB}','${MEDIA_1}','COVER',0,'Cover 1'),
            ('pm2','${PROJ_PUB}','${MEDIA_2}','GALLERY',1,'Gallery 1'),
            ('pm3','${PROJ_PUB_2}','${MEDIA_1}','COVER',0,'Cover 2'),
            ('pm4','${PROJ_PUB_2}','${MEDIA_2}','GALLERY',1,'Gallery 2')`,
    `INSERT INTO homepage_sections(section_key, schema_version, content_document, revision, updated_at)
     VALUES ('hero',1,'${heroDoc}',1,1000)`,
    `INSERT INTO homepage_media_refs(section_key, media_id, slot_path) VALUES ('hero','${MEDIA_1}','slides:0')`,
    `INSERT INTO homepage_project_refs(section_key, project_id, slot_path) VALUES ('hero','${PROJ_PUB}','featuredProjectIds:0')`
  ];
  await db.batch(seed.map(s => db.prepare(s)));
  return db;
}

async function setupAdminApp() {
  const db = await seededDb();
  let now = 5000;
  const clock = { now: () => ++now };
  const ids = { uuid: () => crypto.randomUUID() };
  const homepageService = createAdminHomepageService({ db, clock, ids });
  const projectsService = createAdminProjectsService({ db, clock, ids, cursorSecret: CURSOR_SECRET });
  const app = createApp({
    logSink: { write: () => {} },
    clock,
    ids,
    principalResolver: { resolve: async () => ADMIN_PRINCIPAL },
    handlers: {
      ...createAdminHomepageHandlers(homepageService),
      ...createAdminProjectsHandlers(projectsService)
    }
  });
  return { db, app };
}

test('WP-04 Admin Homepage: get, update with atomic refs + audit, revision conflict, wrong section shape, and non-READY media', async () => {
  const { db, app } = await setupAdminApp();

  const getRes = await app.request('/api/v1/admin/homepage/hero');
  assert.equal(getRes.status, 200);
  const hero = (await getRes.json()) as { key: string; revision: number; content: { title: string } };
  assert.equal(hero.key, 'hero');
  assert.equal(hero.revision, 1);

  const missingRes = await app.request('/api/v1/admin/homepage/contact');
  assert.equal(missingRes.status, 404);

  // Update hero with new slide + new featuredProjectIds
  const putRes = await app.request('/api/v1/admin/homepage/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 1,
      content: {
        schemaVersion: 1,
        title: 'KGX Updated',
        description: 'Mô tả mới',
        featuredProjectIds: [PROJ_PUB, PROJ_PUB_2],
        pillars: [{ label: 'Chất lượng', value: '100%' }],
        slides: [{ mediaId: MEDIA_2, alt: 'Slide mới' }]
      }
    })
  });
  assert.equal(putRes.status, 200);
  const updated = (await putRes.json()) as { revision: number; content: { title: string } };
  assert.equal(updated.revision, 2);
  assert.equal(updated.content.title, 'KGX Updated');

  // Verify refs + audit_entries
  const mediaRefs = (await db.prepare('SELECT media_id, slot_path FROM homepage_media_refs WHERE section_key=?').bind('hero').all<{ media_id: string; slot_path: string }>()).results;
  assert.deepEqual(mediaRefs, [{ media_id: MEDIA_2, slot_path: 'slides:0' }]);
  const audit = await db.prepare('SELECT action, target_id FROM audit_entries WHERE target_type=?').bind('homepage_section').first<{ action: string; target_id: string }>();
  assert.deepEqual(audit, { action: 'HOMEPAGE_SECTION_UPDATED', target_id: 'hero' });

  // Stale expectedRevision => 409 REVISION_CONFLICT
  const staleRes = await app.request('/api/v1/admin/homepage/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 1,
      content: {
        schemaVersion: 1,
        title: 'Stale',
        description: 'Stale',
        featuredProjectIds: [],
        pillars: []
      }
    })
  });
  assert.equal(staleRes.status, 409);

  // Wrong section shape for 'hero' (ServicesSection shape) => 422 VALIDATION_FAILED
  const wrongShapeRes = await app.request('/api/v1/admin/homepage/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 2,
      content: { schemaVersion: 1, title: 'Svc', description: 'Desc', items: [] }
    })
  });
  assert.equal(wrongShapeRes.status, 422);

  // Non-READY media => 422 MEDIA_NOT_READY
  const pendingMediaRes = await app.request('/api/v1/admin/homepage/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 2,
      content: {
        schemaVersion: 1,
        title: 'Pending Media',
        description: 'Desc',
        featuredProjectIds: [],
        pillars: [],
        slides: [{ mediaId: MEDIA_PENDING, alt: 'Pending' }]
      }
    })
  });
  assert.equal(pendingMediaRes.status, 422);
  assert.equal(((await pendingMediaRes.json()) as { error: { code: string } }).error.code, 'MEDIA_NOT_READY');
});

test('WP-04 Admin Projects: create (idempotency + duplicates), list (filters + cursor), get, update (acknowledgeUrlChange)', async () => {
  const { db, app } = await setupAdminApp();
  const idemKey = crypto.randomUUID();
  const createPayload = {
    title: 'Dự án mới <script>alert(1)</script>',
    slug: 'du-an-moi',
    projectCode: 'KGX-NEW-01',
    category: 'biet-thu',
    summary: 'Tóm tắt dự án mới',
    media: [
      { mediaId: MEDIA_1, usage: 'COVER', sortOrder: 0, alt: 'Cover' }
    ],
    services: ['thiet-ke-kien-truc']
  };

  // Create
  const c1 = await app.request('/api/v1/admin/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF, 'Idempotency-Key': idemKey },
    body: JSON.stringify(createPayload)
  });
  assert.equal(c1.status, 201);
  const created = (await c1.json()) as { id: string; status: string; revision: number; content: { slug: string } };
  assert.equal(created.status, 'DRAFT');
  assert.equal(created.revision, 0);
  assert.equal(created.content.slug, 'du-an-moi');

  // Idempotent replay with same payload => returns same project
  const c2 = await app.request('/api/v1/admin/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF, 'Idempotency-Key': idemKey },
    body: JSON.stringify(createPayload)
  });
  assert.equal(c2.status, 201);
  assert.equal(((await c2.json()) as { id: string }).id, created.id);

  // Idempotency payload conflict => 409 IDEMPOTENCY_PAYLOAD_CONFLICT
  const c3 = await app.request('/api/v1/admin/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF, 'Idempotency-Key': idemKey },
    body: JSON.stringify({ ...createPayload, title: 'Khác' })
  });
  assert.equal(c3.status, 409);
  assert.equal(((await c3.json()) as { error: { code: string } }).error.code, 'IDEMPOTENCY_PAYLOAD_CONFLICT');

  // Duplicate slug => 409 DUPLICATE_PROJECT_SLUG
  const dupSlug = await app.request('/api/v1/admin/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF, 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ ...createPayload, projectCode: 'KGX-OTHER' })
  });
  assert.equal(dupSlug.status, 409);
  assert.equal(((await dupSlug.json()) as { error: { code: string } }).error.code, 'DUPLICATE_PROJECT_SLUG');

  // List with filter + cursor
  const list1 = await app.request('/api/v1/admin/projects?limit=1&status=PUBLISHED');
  assert.equal(list1.status, 200);
  const page1 = (await list1.json()) as { items: { id: string }[]; nextCursor: string | null };
  assert.equal(page1.items.length, 1);
  assert.ok(page1.nextCursor);

  const list2 = await app.request(`/api/v1/admin/projects?limit=1&status=PUBLISHED&cursor=${encodeURIComponent(page1.nextCursor!)}`);
  assert.equal(list2.status, 200);
  const page2 = (await list2.json()) as { items: { id: string }[]; nextCursor: string | null };
  assert.equal(page2.items.length, 1);
  assert.notEqual(page2.items[0]!.id, page1.items[0]!.id);

  // Preview DRAFT => 200 text/html, noindex, XSS escaped
  const prevRes = await app.request(`/admin/projects/${created.id}/preview`);
  assert.equal(prevRes.status, 200);
  assert.match(prevRes.headers.get('content-type') ?? '', /text\/html/);
  assert.equal(prevRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  const html = await prevRes.text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(createPayload.media.length > 0);
  for (const m of createPayload.media) {
    assert.ok(html.includes(`src="/api/v1/admin/media/${m.mediaId}/`), `preview shows ${m.usage} photo`);
  }

  // Update PUBLISHED project slug without acknowledgeUrlChange => 422 URL_CHANGE_ACK_REQUIRED
  const noAck = await app.request(`/api/v1/admin/projects/${PROJ_PUB}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 1,
      content: {
        title: 'Biệt thự 1',
        slug: 'biet-thu-1-renamed',
        projectCode: 'KGX-01',
        category: 'biet-thu',
        summary: 'Tóm tắt 1',
        media: [
          { mediaId: MEDIA_1, usage: 'COVER', sortOrder: 0, alt: 'Cover 1' },
          { mediaId: MEDIA_2, usage: 'GALLERY', sortOrder: 1, alt: 'Gallery 1' }
        ],
        services: ['thiet-ke-kien-truc']
      }
    })
  });
  assert.equal(noAck.status, 422);
  assert.equal(((await noAck.json()) as { error: { code: string } }).error.code, 'URL_CHANGE_ACK_REQUIRED');

  // With acknowledgeUrlChange: true => 200 + PROJECT_SLUG_CHANGED audit
  const withAck = await app.request(`/api/v1/admin/projects/${PROJ_PUB}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 1,
      acknowledgeUrlChange: true,
      content: {
        title: 'Biệt thự 1',
        slug: 'biet-thu-1-renamed',
        projectCode: 'KGX-01',
        category: 'biet-thu',
        summary: 'Tóm tắt 1',
        media: [
          { mediaId: MEDIA_1, usage: 'COVER', sortOrder: 0, alt: 'Cover 1' },
          { mediaId: MEDIA_2, usage: 'GALLERY', sortOrder: 1, alt: 'Gallery 1' }
        ],
        services: ['thiet-ke-kien-truc']
      }
    })
  });
  assert.equal(withAck.status, 200);
  const slugAudit = await db.prepare('SELECT action FROM audit_entries WHERE target_id=? AND action=?').bind(PROJ_PUB, 'PROJECT_SLUG_CHANGED').first();
  assert.ok(slugAudit);
});

test('WP-04 Admin Projects: DR-P02 publishProject & unpublishProject with HOMEPAGE_REFERENCE_CONFLICT atomic resolution', async () => {
  const { db, app } = await setupAdminApp();

  // Create DRAFT with COVER only (missing GALLERY => violates DR-P02)
  const cRes = await app.request('/api/v1/admin/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF, 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      title: 'Thiếu Gallery',
      slug: 'thieu-gallery',
      projectCode: 'KGX-NO-GAL',
      category: 'biet-thu',
      summary: 'Tóm tắt',
      media: [{ mediaId: MEDIA_1, usage: 'COVER', sortOrder: 0, alt: 'Cover' }],
      services: ['thiet-ke-kien-truc']
    })
  });
  assert.equal(cRes.status, 201);
  const draft = (await cRes.json()) as { id: string; revision: number };

  // Publish without GALLERY => 422 PUBLICATION_REQUIREMENTS_NOT_MET
  const failPub = await app.request(`/api/v1/admin/projects/${draft.id}/publish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 0 })
  });
  assert.equal(failPub.status, 422);
  assert.equal(((await failPub.json()) as { error: { code: string } }).error.code, 'PUBLICATION_REQUIREMENTS_NOT_MET');

  // Add GALLERY (body still omitted — DR-P02 says body is optional!)
  const updRes = await app.request(`/api/v1/admin/projects/${draft.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 0,
      content: {
        title: 'Đủ Cover + Gallery',
        slug: 'thieu-gallery',
        projectCode: 'KGX-NO-GAL',
        category: 'biet-thu',
        summary: 'Tóm tắt',
        media: [
          { mediaId: MEDIA_1, usage: 'COVER', sortOrder: 0, alt: 'Cover' },
          { mediaId: MEDIA_2, usage: 'GALLERY', sortOrder: 1, alt: 'Gallery' }
        ],
        services: ['thiet-ke-kien-truc']
      }
    })
  });
  assert.equal(updRes.status, 200);

  // Publish => 200 PUBLISHED
  const okPub = await app.request(`/api/v1/admin/projects/${draft.id}/publish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 1 })
  });
  assert.equal(okPub.status, 200);
  const published = (await okPub.json()) as { status: string; publishedAt: string | null; revision: number };
  assert.equal(published.status, 'PUBLISHED');
  assert.ok(published.publishedAt);
  assert.equal(published.revision, 2);

  // Unpublish PROJ_PUB (referenced on hero) without homepageUpdates => 409 HOMEPAGE_REFERENCE_CONFLICT
  const conflictUnpub = await app.request(`/api/v1/admin/projects/${PROJ_PUB}/unpublish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 1 })
  });
  assert.equal(conflictUnpub.status, 409);
  assert.equal(((await conflictUnpub.json()) as { error: { code: string } }).error.code, 'HOMEPAGE_REFERENCE_CONFLICT');

  // Unpublish PROJ_PUB with atomic homepageUpdates removing PROJ_PUB => 200 DRAFT + both audit rows
  const okUnpub = await app.request(`/api/v1/admin/projects/${PROJ_PUB}/unpublish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({
      expectedRevision: 1,
      homepageUpdates: [{
        sectionKey: 'hero',
        expectedRevision: 1,
        content: {
          schemaVersion: 1,
          title: 'Không Gian Xanh',
          description: 'Studio kiến trúc',
          featuredProjectIds: [PROJ_PUB_2],
          pillars: [{ label: 'Kinh nghiệm', value: '10 năm' }],
          slides: [{ mediaId: MEDIA_1, alt: 'Hero 1' }]
        }
      }]
    })
  });
  assert.equal(okUnpub.status, 200);
  assert.equal(((await okUnpub.json()) as { status: string }).status, 'DRAFT');

  const refs = (await db.prepare('SELECT project_id FROM homepage_project_refs WHERE section_key=?').bind('hero').all<{ project_id: string }>()).results;
  assert.deepEqual(refs, [{ project_id: PROJ_PUB_2 }]);
  const audits = (await db.prepare('SELECT action FROM audit_entries ORDER BY created_at ASC').all<{ action: string }>()).results;
  assert.deepEqual(audits.map(a => a.action).sort(), ['HOMEPAGE_SECTION_UPDATED', 'PROJECT_PUBLISHED', 'PROJECT_UNPUBLISHED'].sort());
});
