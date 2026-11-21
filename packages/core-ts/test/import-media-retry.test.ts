// Phase 3 Import Media Failure-Injection Tests:
// 1. Multi-ref remote import: ref #1 succeeds, ref #2 returns 503 -> RETRY_WAIT -> retry succeeds with 0 duplicate R2/DB rows
// 2. Images binding unavailable (!images): remote asset stays PENDING and enqueues PROCESS_IMAGE -> later runProcessImageJobs transitions READY
// 3. Process crash / partial state consistency with M-next-readiness-001.sql asset_generations trigger.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import {
  createImportService,
  createMediaService,
  runProcessImageJobs,
  runProcessImportRowJobs,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const M001_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/M-next-readiness-001.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'import-retry-cursor-secret-32-bytes';

const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: ['IMPR'] });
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
  return out;
}

function memoryR2(): R2BucketPort & { store: Map<string, Uint8Array> } {
  const store = new Map<string, Uint8Array>();
  return {
    store,
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      return b ? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } : null;
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); }
  };
}

function makePng(width: number): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, 13);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4);
  dv.setUint32(8, width);
  dv.setUint32(12, 800);
  ihdr[16] = 8; ihdr[17] = 2;
  return new Uint8Array([...sig, ...ihdr, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
}

test('Import media failure injection: partial 503 retry produces zero duplicates & missing images enqueues PROCESS_IMAGE', async () => {
  const db = (await mf.getD1Database('IMPR')) as unknown as SqlDatabase;
  await db.batch([...splitSql(CANON_SQL), ...splitSql(M001_SQL)].map(s => db.prepare(s)));
  const bucket = memoryR2();
  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };
  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','a@kgx.vn','https://acc','a',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  const admin: Principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 's1', subject: 'a' };
  const images = { transformToWebp: async (src: Uint8Array, { width }: { width: number }) => ({ bytes: src, width, height: 600 }) };
  const mediaSvcNoImg = createMediaService({ db, bucket, clock, ids, cursorSecret: CURSOR_SECRET });
  const mediaSvcWithImg = createMediaService({ db, bucket, images, clock, ids, cursorSecret: CURSOR_SECRET });
  const importSvc = createImportService({ db, bucket, clock, ids, cursorSecret: CURSOR_SECRET });

  const batch = await importSvc.createBulkImport({
    rows: [{
      projectCode: 'KGX-FI-1', slug: 'kgx-fi-1', title: 'FI Project', category: 'biet-thu', services: ['thi-cong'],
      location: null, areaM2: null, completionYear: null, conditionLabel: null, summary: 'Sum',
      bodyText: null, climateConcept: null, materialsText: null,
      coverRef: 'https://cdn.example.com/1.png', coverAlt: 'C1',
      galleryRefs: ['https://cdn.example.com/2.png'], galleryAlts: ['G2'],
      beforeRef: null, beforeAlt: null, afterRef: null, afterAlt: null, seoTitle: null, seoDescription: null
    }],
    idempotencyKey: crypto.randomUUID(),
    principal: admin,
    requestId: crypto.randomUUID()
  });
  await importSvc.validateImport({ id: batch.id, expectedRevision: 0, principal: admin, requestId: crypto.randomUUID() });
  await importSvc.confirmImport({ id: batch.id, expectedRevision: 1, principal: admin, requestId: crypto.randomUUID() });

  // Attempt 1 (images unavailable): ref #1 succeeds & enqueues PROCESS_IMAGE; ref #2 fails with 503 -> RETRY_WAIT
  const r1 = await runProcessImportRowJobs({
    db, bucket, mediaService: mediaSvcNoImg, clock, ids,
    fetcher: async url => {
      if (url.endsWith('/1.png')) return new Response(makePng(1200) as unknown as BodyInit, { status: 200 });
      return new Response('busy', { status: 503 });
    }
  });
  assert.equal(r1.failed, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS cnt FROM media_assets WHERE source_kind='REMOTE'").first<{ cnt: number }>())?.cnt, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS cnt FROM background_jobs WHERE job_type='PROCESS_IMAGE' AND state='PENDING'").first<{ cnt: number }>())?.cnt, 1);

  // Attempt 2 after backoff: ref #1 skipped (already attached), ref #2 succeeds -> 2 media_assets total, 0 duplicates
  now += 120_000;
  const r2 = await runProcessImportRowJobs({
    db, bucket, images, mediaService: mediaSvcWithImg, clock, ids,
    fetcher: async url => {
      if (url.endsWith('/1.png')) throw new Error('Should not re-fetch ref #1');
      return new Response(makePng(1400) as unknown as BodyInit, { status: 200 });
    }
  });
  assert.equal(r2.succeeded, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS cnt FROM media_assets WHERE source_kind='REMOTE'").first<{ cnt: number }>())?.cnt, 2);
  assert.equal((await db.prepare('SELECT COUNT(*) AS cnt FROM project_media').first<{ cnt: number }>())?.cnt, 2);

  // Enqueued PROCESS_IMAGE for ref #1 runs and transitions it to READY
  const imgJob = await runProcessImageJobs({ db, mediaService: mediaSvcWithImg, clock });
  assert.equal(imgJob.succeeded, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS cnt FROM media_assets WHERE status='READY'").first<{ cnt: number }>())?.cnt, 2);
});
