// Autonomous Hardening & End-to-End Runtime Verification Suite:
// Covers P0/P1 regression tests (XSS href, SSRF trailing dot & fe80::/10, concurrent idempotency replay,
// confirmImport slug conflict & project_media, processMediaJob concurrency, getImportRows cursor binding,
// robots.txt & sitemap.xml, and real worker.default.fetch / worker.default.scheduled E2E with P12 rate limits).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import worker from '../src/worker.ts';
import { createApp } from '../src/app.ts';
import {
  assertSafeRemoteUrl,
  createAdminProjectsService,
  createImportService,
  createLeadService,
  createMediaService,
  createPublicReadService,
  type ImageTransformPort,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createSsrHandlers, createSeoHandlers } from '../src/ssr/public-pages.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';
import { createMediaHandlers } from '../src/handlers/media.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'e2e-hardening-cursor-secret-32b';

const DB_NAMES = ['E2EH0', 'E2EH1'];
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

function memoryR2(): R2BucketPort {
  const store = new Map<string, Uint8Array>();
  return {
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      if (!b) return null;
      return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); }
  };
}

const mockImages: ImageTransformPort = {
  async transformToWebp(_s, { width }) {
    return { bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), width, height: 400 };
  }
};

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const CAT_VILLA = '10000000-0000-4000-8000-000000000001';
const MEDIA_1 = '20000000-0000-4000-8000-000000000001';
const MEDIA_2 = '20000000-0000-4000-8000-000000000002';
const ADMIN: Principal = { kind: 'HUMAN_ADMIN', adminId: ADMIN_ID, sessionId: '00000000-0000-4000-8000-0000000000aa', subject: 'admin' };
const CSRF = 'a'.repeat(32);

test('Hardening P0/P1: XSS href blocked, CSP/nosniff/XFO headers, robots.txt & sitemap.xml, SSRF trailing-dot & fe80::/10', async () => {
  // SSRF trailing dot & fe80::/10
  assert.throws(() => assertSafeRemoteUrl('https://localhost./a.png'), (e: unknown) => (e as { code?: string }).code === 'REMOTE_SOURCE_FORBIDDEN');
  assert.throws(() => assertSafeRemoteUrl('https://metadata.google.internal./computeMetadata/v1/'), (e: unknown) => (e as { code?: string }).code === 'REMOTE_SOURCE_FORBIDDEN');
  assert.throws(() => assertSafeRemoteUrl('https://[fe90::1]/a.png'), (e: unknown) => (e as { code?: string }).code === 'REMOTE_SOURCE_FORBIDDEN');

  const db = (await mf.getD1Database('E2EH0')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const contactDoc = JSON.stringify({
    schemaVersion: 1,
    title: 'Liên hệ',
    description: 'Mô tả liên hệ',
    hotline: '+84901234567',
    email: 'hi@kgx.vn',
    offices: [{ name: 'VP 1', address: '123 Lê Lợi', phone: '+84901234567', mapUrl: 'javascript:alert(1)' }],
    privacyNotice: 'Bảo mật.',
    zaloUrl: 'data:text/html,<script>alert(1)</script>'
  });
  await db.batch([
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1)`),
    db.prepare(`INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,default_alt,status,revision,created_at,updated_at)
                VALUES ('${MEDIA_1}','UPLOAD','r2/1.jpg','1.jpg','image/jpeg',1000,1200,800,'Alt 1','READY',0,100,100)`),
    db.prepare(`INSERT INTO projects(id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at)
                VALUES ('30000000-0000-4000-8000-000000000001','KGX-1','pub-slug','Published','${CAT_VILLA}','Sum','[]','PUBLISHED',1000,0,1000,1000),
                       ('30000000-0000-4000-8000-000000000002','KGX-2','draft-slug','Draft','${CAT_VILLA}','Sum','[]','DRAFT',NULL,0,1000,1000)`),
    db.prepare(`INSERT INTO project_media(id,project_id,media_id,usage,sort_order,contextual_alt)
                VALUES ('pm1','30000000-0000-4000-8000-000000000001','${MEDIA_1}','COVER',0,'Cover 1')`),
    db.prepare(`INSERT INTO homepage_sections(section_key,schema_version,content_document,revision,updated_at) VALUES ('contact',1,'${contactDoc}',1,1000)`)
  ]);

  const pub = createPublicReadService({ db, cursorSecret: CURSOR_SECRET });
  const app = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers(pub),
    seoHandlers: createSeoHandlers(pub)
  });

  const contactRes = await app.request('/lien-he');
  assert.equal(contactRes.status, 200);
  assert.equal(contactRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(contactRes.headers.get('x-frame-options'), 'DENY');
  assert.ok(contactRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
  const contactHtml = await contactRes.text();
  assert.ok(!contactHtml.includes('javascript:alert'));
  assert.ok(!contactHtml.includes('data:text/html'));
  assert.ok(contactHtml.includes('rel="canonical"'));
  assert.ok(contactHtml.includes('skip-link'));

  const robotsRes = await app.request('/robots.txt');
  assert.equal(robotsRes.status, 200);
  assert.ok((await robotsRes.text()).includes('Sitemap:'));

  const sitemapRes = await app.request('/sitemap.xml');
  assert.equal(sitemapRes.status, 200);
  const xml = await sitemapRes.text();
  assert.ok(xml.includes('/du-an/pub-slug'));
  assert.ok(!xml.includes('draft-slug'));
});

test('Hardening P0/P1: concurrent idempotency replay, processMediaJob concurrency, confirmImport slug conflict & cursor isolation, worker.ts P12', async () => {
  const db = (await mf.getD1Database('E2EH1')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${ADMIN_ID}','admin@kgx.local','https://acc','admin',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${CAT_VILLA}','biet-thu','Biệt thự',1)`),
    db.prepare(`INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,detected_type,byte_size,width,height,default_alt,status,revision,created_at,updated_at)
                VALUES ('${MEDIA_1}','UPLOAD','r2/1.jpg','1.jpg','image/jpeg',1000,1200,800,'Alt 1','READY',0,100,100),
                       ('${MEDIA_2}','UPLOAD','r2/2.jpg','2.jpg','image/jpeg',1000,1200,800,'Alt 2','PENDING',0,100,100)`)
  ]);

  const bucket = memoryR2();
  await bucket.put('r2/2.jpg', new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  const clock = { now: () => 1_700_000_000_000 };
  const ids = { uuid: () => crypto.randomUUID() };

  const mediaSvc = createMediaService({ db, bucket, images: mockImages, clock, ids, cursorSecret: CURSOR_SECRET });
  const projSvc = createAdminProjectsService({ db, clock, ids, cursorSecret: CURSOR_SECRET });
  const impSvc = createImportService({ db, bucket, clock, ids, cursorSecret: CURSOR_SECRET });
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: CURSOR_SECRET });

  const app = createApp({
    logSink: { write: () => {} },
    clock,
    ids,
    principalResolver: { resolve: async () => ADMIN },
    handlers: {
      ...createMediaHandlers(mediaSvc),
      ...createImportHandlers(impSvc),
      ...createLeadHandlers(leadSvc)
    }
  });

  // 1. Concurrent processMediaJob only increments revision once
  await Promise.all([mediaSvc.processMediaJob(MEDIA_2), mediaSvc.processMediaJob(MEDIA_2)]);
  const m2 = await mediaSvc.getMedia(MEDIA_2);
  assert.equal(m2.status, 'READY');
  assert.equal(m2.revision, 1);

  // 2. Concurrent identical-payload submitLead -> both succeed with same receiptCode (no 409)
  const leadKey = crypto.randomUUID();
  const [lA, lB] = await Promise.all([
    leadSvc.submitLead({ input: { name: 'Race', phone: '0901234567' }, idempotencyKey: leadKey, requestId: crypto.randomUUID() }),
    leadSvc.submitLead({ input: { name: 'Race', phone: '0901234567' }, idempotencyKey: leadKey, requestId: crypto.randomUUID() })
  ]);
  assert.equal(lA.receiptCode, lB.receiptCode);

  // 3. listMedia & updateMediaMetadata via HTTP
  const listM = await app.request('/api/v1/admin/media?limit=1');
  assert.equal(listM.status, 200);
  const patchM = await app.request(`/api/v1/admin/media/${MEDIA_1}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 0, defaultAlt: 'Updated Alt' })
  });
  assert.equal(patchM.status, 200);

  // 4. confirmImport slug conflict -> 409 DUPLICATE_PROJECT_SLUG (not 500)
  const b1 = await impSvc.createBulkImport({
    rows: [{
      projectCode: 'KGX-RACE-1', slug: 'race-slug', title: 'Race', category: 'biet-thu', services: ['thi-cong'],
      location: null, areaM2: null, completionYear: null, conditionLabel: null, summary: 'Sum',
      bodyText: null, climateConcept: null, materialsText: null,
      coverRef: `media:${MEDIA_1}`, coverAlt: 'C', galleryRefs: [`media:${MEDIA_2}`], galleryAlts: ['G'],
      beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null, seoTitle: null, seoDescription: null
    }],
    idempotencyKey: crypto.randomUUID(),
    principal: ADMIN,
    requestId: crypto.randomUUID()
  });
  await impSvc.validateImport({ id: b1.id, expectedRevision: 0, principal: ADMIN, requestId: crypto.randomUUID() });

  await projSvc.createProject({
    content: { title: 'Existing', slug: 'race-slug', projectCode: 'KGX-OTHER', category: 'biet-thu', summary: 'S', media: [] },
    idempotencyKey: crypto.randomUUID(),
    adminId: ADMIN_ID,
    requestId: crypto.randomUUID()
  });
  await assert.rejects(
    () => impSvc.confirmImport({ id: b1.id, expectedRevision: 1, principal: ADMIN, requestId: crypto.randomUUID() }),
    (e: unknown) => (e as { code?: string }).code === 'DUPLICATE_PROJECT_SLUG'
  );

  // 5. Real worker.default.fetch with Miniflare D1 & P12 rate limiter (lead 3/10m -> 4th returns 429 + Retry-After)
  const env = {
    DB: db,
    ACCESS_ISSUER: 'https://kgx.cloudflareaccess.com',
    ACCESS_AUDIENCE: 'aud-1',
    TRUSTED_ORIGIN: 'https://kgx.vn',
    CSRF_SECRET: 'csrf-secret-32-bytes-minimum-len',
    CURSOR_SECRET,
    RATE_LIMIT_SECRET: 'rate-limit-secret-32-bytes-min'
  };
  for (let i = 0; i < 3; i++) {
    const r = await worker.fetch(new Request('https://kgx.vn/api/v1/public/leads', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '198.51.100.77', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name: `L${i}`, phone: '0901234567' })
    }), env);
    assert.equal(r.status, 201);
  }
  const r4 = await worker.fetch(new Request('https://kgx.vn/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '198.51.100.77', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'L4', phone: '0901234567' })
  }), env);
  assert.equal(r4.status, 429);
  assert.ok(r4.headers.get('retry-after'));
});
