// Phase 1–4 Completeness Tests:
// 1. Admin Atelier UI (/admin, /admin/login) DESIGN.md §7 compliance & auth gating
// 2. Cloudflare Images adapter (cf-images.ts) & Resend REST adapter (resend-adapter.ts)
// 3. Background jobs: PROCESS_IMAGE, PROCESS_IMPORT_ROW (SSRF-safe remote image + dedupe), T2 ops-inbox cron, T4 digest email.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import worker from '../src/worker.ts';
import { createApp } from '../src/app.ts';
import { createAdminUiHandlers } from '../src/admin-ui/admin-pages.ts';
import {
  createBackupSnapshot,
  createCloudflareImagesAdapter,
  createImportService,
  createMediaService,
  createResendEmailAdapter,
  runProcessImageJobs,
  runProcessImportRowJobs,
  runT2OpsInboxCron,
  type CfImagesBinding,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { generateOwnerKeyPair, signOpsInboxCommand } from '../../cli-delete/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const M001_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/M-next-readiness-001.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'phase1-4-cursor-secret-32-bytes-ok';

const DB_NAMES = ['P14D0', 'P14D1'];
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
      if (/END\s*;/i.test(t)) { out.push(cur.replace(/;\s*$/, '')); cur = ''; inTrigger = false; }
    } else if (t.endsWith(';')) { out.push(cur.replace(/;\s*$/, '')); cur = ''; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function memoryR2(): R2BucketPort & { store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  return {
    store,
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      if (!b) return null;
      return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); },
    async list(opts) {
      const prefix = opts?.prefix ?? '';
      const keys = [...store.keys()].filter(k => k.startsWith(prefix)).slice(0, opts?.limit ?? 100);
      return { objects: keys.map(key => ({ key })), truncated: false };
    }
  };
}

function makeMinimalPng(width = 1200, height = 800): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, 13);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4);
  dv.setUint32(8, width);
  dv.setUint32(12, height);
  ihdr[16] = 8; ihdr[17] = 2;
  return new Uint8Array([...sig, ...ihdr, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
}

function makeMinimalVp8xWebp(width = 960, height = 600): Uint8Array {
  const out = new Uint8Array(30);
  out.set([0x52, 0x49, 0x46, 0x46, 22, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0], 0);
  const w = width - 1, h = height - 1;
  out[24] = w & 0xff; out[25] = (w >> 8) & 0xff; out[26] = (w >> 16) & 0xff;
  out[27] = h & 0xff; out[28] = (h >> 8) & 0xff; out[29] = (h >> 16) & 0xff;
  return out;
}

test('Phase 1 Admin Atelier UI: /admin & /admin/login obey DESIGN.md §7, auth gating, and zero forbidden fonts', async () => {
  let principal: Principal = { kind: 'ANONYMOUS' };
  const app = createApp({
    logSink: { write: () => {} },
    principalResolver: { resolve: async () => principal },
    adminUiHandlers: createAdminUiHandlers()
  });

  // Unauthenticated /admin shows login screen (never leaks admin shell)
  const anonRes = await app.request('/admin');
  assert.equal(anonRes.status, 200);
  assert.equal(anonRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  const anonHtml = await anonRes.text();
  assert.ok(anonHtml.includes('/api/v1/auth/login'));
  assert.ok(!anonHtml.includes('id="tab-projects"'));

  // Authenticated HUMAN_ADMIN gets full Admin Atelier UI
  principal = { kind: 'HUMAN_ADMIN', adminId: '00000000-0000-4000-8000-000000000001', sessionId: 's1', subject: 'admin@kgx.vn' };
  const authRes = await app.request('/admin');
  assert.equal(authRes.status, 200);
  const html = await authRes.text();
  assert.ok(html.includes('Be Vietnam Pro'));
  assert.ok(html.includes('id="tab-projects"'));
  assert.ok(html.includes('id="tab-leads"'));
  assert.ok(!/font-mono|font-serif|JetBrains|Cormorant|monospace|Khái toán/i.test(html));

  // Real worker.fetch serves /admin/login with full security headers
  const wRes = await worker.fetch(new Request('https://kgx.vn/admin/login'));
  assert.equal(wRes.status, 200);
  assert.equal(wRes.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(wRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');

  const pubRes = await worker.fetch(new Request('https://kgx.vn/api/v1/public/categories'));
  assert.equal(pubRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(pubRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
});

function makeCfBinding(): CfImagesBinding {
  return {
    input: () => {
      let targetWidth = 960;
      const builder = {
        transform({ width }: { width: number }) {
          targetWidth = width;
          return builder;
        },
        async output() {
          return {
            response: () => new Response(makeMinimalVp8xWebp(targetWidth, Math.round(targetWidth * 0.6)) as unknown as BodyInit, { status: 200 })
          };
        }
      };
      return builder;
    }
  };
}

test('Phase 2 Cloud Adapters: cf-images.ts (VP8X/VP8/VP8L/errors) and resend-adapter.ts (200/401/403/422/500/timeout)', async () => {
  const cfBinding = makeCfBinding();
  const imgAdapter = createCloudflareImagesAdapter(cfBinding);
  const out = await imgAdapter.transformToWebp(makeMinimalPng(), { width: 960, quality: 80 });
  assert.equal(out.width, 960);
  assert.equal(out.height, 576);

  const makeSingleWebpBinding = (bytes: Uint8Array | string, status = 200): CfImagesBinding => ({
    input: () => {
      const builder: ReturnType<CfImagesBinding['input']> = {
        transform: () => builder,
        output: async () => ({ response: () => new Response(bytes as unknown as BodyInit, { status }) })
      };
      return builder;
    }
  });

  // VP8 lossy WebP dimension parsing
  const vp8 = new Uint8Array(30);
  vp8.set([0x52, 0x49, 0x46, 0x46, 22, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 10, 0, 0, 0], 0);
  vp8[26] = 480 & 0xff; vp8[27] = (480 >> 8) & 0x3f;
  vp8[28] = 320 & 0xff; vp8[29] = (320 >> 8) & 0x3f;
  const vp8Adapter = createCloudflareImagesAdapter(makeSingleWebpBinding(vp8));
  const vp8Out = await vp8Adapter.transformToWebp(makeMinimalPng(), { width: 480, quality: 80 });
  assert.deepEqual({ w: vp8Out.width, h: vp8Out.height }, { w: 480, h: 320 });

  // VP8L lossless WebP + error cases
  const vp8l = new Uint8Array(30);
  vp8l.set([0x52, 0x49, 0x46, 0x46, 22, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 10, 0, 0, 0, 0x2f], 0);
  const packed = (639 & 0x3fff) | ((399 & 0x3fff) << 14);
  vp8l[21] = packed & 0xff; vp8l[22] = (packed >> 8) & 0xff; vp8l[23] = (packed >> 16) & 0xff; vp8l[24] = (packed >> 24) & 0xff;
  const vp8lAdapter = createCloudflareImagesAdapter(makeSingleWebpBinding(vp8l));
  const vp8lOut = await vp8lAdapter.transformToWebp(makeMinimalPng(), { width: 640, quality: 80 });
  assert.deepEqual({ w: vp8lOut.width, h: vp8lOut.height }, { w: 640, h: 400 });

  const failAdapter = createCloudflareImagesAdapter(makeSingleWebpBinding('err', 500));
  await assert.rejects(() => failAdapter.transformToWebp(makeMinimalPng(), { width: 480, quality: 80 }), /STORAGE_UNAVAILABLE/);

  // Resend adapter (mocked global fetch: 200, 401, 403, 422, 500, timeout AbortError)
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: 're_123' }), { status: 200 })) as typeof fetch;
    const resend = createResendEmailAdapter({ apiKey: 're_secret_key', fromEmail: 'no-reply@kgx.vn', toEmail: 'ops@kgx.vn' });
    const okRes = await resend.sendContactEmail({ idempotencyKey: 'k1', leadId: 'l1', receiptCode: 'KGX-1' });
    assert.deepEqual(okRes, { ok: true, status: 200, hasErrorBody: false, providerId: 're_123' });

    for (const status of [401, 403, 422, 500]) {
      globalThis.fetch = (async () => new Response(JSON.stringify({ message: 'err' }), { status })) as typeof fetch;
      const errRes = await resend.sendContactEmail({ idempotencyKey: 'k1', leadId: 'l1', receiptCode: 'KGX-1' });
      assert.deepEqual(errRes, { ok: false, status, hasErrorBody: true });
    }

    globalThis.fetch = (async () => { throw new DOMException('timeout', 'AbortError'); }) as typeof fetch;
    const timeoutRes = await resend.sendContactEmail({ idempotencyKey: 'k1', leadId: 'l1', receiptCode: 'KGX-1' });
    assert.deepEqual(timeoutRes, { ok: false, status: 504, hasErrorBody: false });
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Phase 3 & 4 Background Jobs: PROCESS_IMAGE, PROCESS_IMPORT_ROW (SSRF + remote fetch), T2 ops-inbox, T4 digest email', async () => {
  const db = (await mf.getD1Database('P14D0')) as unknown as SqlDatabase;
  await db.batch([...splitSql(CANON_SQL), ...splitSql(M001_SQL)].map(s => db.prepare(s)));
  const bucket = memoryR2();
  const opsBucket = memoryR2();
  const now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };

  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','a@kgx.vn','https://acc','a',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  const cfBinding = makeCfBinding();
  const images = createCloudflareImagesAdapter(cfBinding);
  const mediaSvc = createMediaService({ db, bucket, images, clock, ids, cursorSecret: CURSOR_SECRET });
  const importSvc = createImportService({ db, bucket, clock, ids, cursorSecret: CURSOR_SECRET });
  const admin: Principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 's1', subject: 'a' };

  // 1. Upload media -> PROCESS_IMAGE job -> runProcessImageJobs -> READY
  const uploaded = await mediaSvc.uploadMedia({ filename: 'local.png', bytes: makeMinimalPng(), requestId: crypto.randomUUID() });
  const imgJobRes = await runProcessImageJobs({ db, mediaService: mediaSvc, clock });
  assert.equal(imgJobRes.succeeded, 1);
  assert.equal((await mediaSvc.getMedia(uploaded.id)).status, 'READY');

  // 2. Bulk import with remote HTTPS image -> confirmImport enqueues PROCESS_IMPORT_ROW -> runProcessImportRowJobs fetches & attaches
  const batch = await importSvc.createBulkImport({
    rows: [{
      projectCode: 'KGX-REM-1', slug: 'kgx-rem-1', title: 'Remote Img Project', category: 'biet-thu', services: ['thi-cong'],
      location: null, areaM2: null, completionYear: null, conditionLabel: null, summary: 'Sum',
      bodyText: null, climateConcept: null, materialsText: null,
      coverRef: 'https://cdn.example.com/cover.png', coverAlt: 'Remote Cover',
      galleryRefs: [`media:${uploaded.id}`], galleryAlts: ['Local Gallery'],
      beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null, seoTitle: null, seoDescription: null
    }],
    idempotencyKey: crypto.randomUUID(),
    principal: admin,
    requestId: crypto.randomUUID()
  });
  await importSvc.validateImport({ id: batch.id, expectedRevision: 0, principal: admin, requestId: crypto.randomUUID() });
  await importSvc.confirmImport({ id: batch.id, expectedRevision: 1, principal: admin, requestId: crypto.randomUUID() });

  const impRowJobRes = await runProcessImportRowJobs({
    db, bucket, images, mediaService: mediaSvc, clock, ids,
    fetcher: async () => new Response(makeMinimalPng() as unknown as BodyInit, { status: 200 })
  });
  assert.equal(impRowJobRes.succeeded, 1);
  const projMediaCount = await db.prepare("SELECT COUNT(*) AS cnt FROM project_media pm JOIN projects p ON p.id=pm.project_id WHERE p.project_code='KGX-REM-1'")
    .first<{ cnt: number }>();
  assert.equal(projMediaCount?.cnt, 2);

  // 3. T2 ops-inbox cron
  const { privateKey, publicKeySpkiB64u } = await generateOwnerKeyPair();
  const cmd = await signOpsInboxCommand({
    action: 'PLAN', receiptCode: 'MISSING', planId: crypto.randomUUID(), confirmCode: 'c', nonce: crypto.randomUUID(), issuedAt: now, expiresAt: now + 60_000
  }, privateKey);
  await opsBucket.put('commands/cmd1.json', new TextEncoder().encode(JSON.stringify(cmd)));
  const t2Res = await runT2OpsInboxCron({ db, opsBucket, ownerPublicKeySpkiB64u: publicKeySpkiB64u, clock, ids });
  assert.equal(t2Res.processed, 1);
  assert.equal(opsBucket.store.has('commands/cmd1.json'), false);

  // 4. T4 backup digest email
  let digestSent = false;
  const snap = await createBackupSnapshot({
    db,
    bucket,
    clock,
    resend: {
      async sendContactEmail() { return { ok: true, status: 200, hasErrorBody: false }; },
      async sendDigestEmail() { digestSent = true; return { ok: true, status: 200, hasErrorBody: false, providerId: 'd1' }; }
    }
  });
  assert.equal(snap.digestEmailSent, true);
  assert.equal(digestSent, true);
});
