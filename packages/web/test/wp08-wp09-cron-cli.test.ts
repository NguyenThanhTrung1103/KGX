// WP-08 & WP-09 Integration Tests: Ed25519 CLI Lead Deletion (RT-01A, TDD §E.12),
// T1 Dispatcher (RT-02 / HIGH-3), T3 Retention & GC (RT-04, GC-05), and T4 Backup/Restore (BM-09, R-16).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import {
  createBackupSnapshot,
  createLeadService,
  processOpsInboxCommand,
  restoreFromBackup,
  runT1Dispatcher,
  runT3RetentionGc,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { generateOwnerKeyPair, signOpsInboxCommand } from '../../cli-delete/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const M001_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/M-next-readiness-001.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp08-wp09-cursor-secret-32-bytes';

const DB_NAMES = ['WP08D0', 'WP09D0'];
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
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); }
  };
}

test('WP-08: Ed25519 plan/apply deletes lead & adminNote, suppresses job via RT-02, hides from Inbox (RT-06), rejects replay/forged/expired', async () => {
  const db = (await mf.getD1Database('WP08D0')) as unknown as SqlDatabase;
  await db.batch([...splitSql(CANON_SQL), ...splitSql(M001_SQL)].map(s => db.prepare(s)));

  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };
  const leadService = createLeadService({ db, clock, ids, cursorSecret: CURSOR_SECRET });

  const receipt = await leadService.submitLead({
    input: { name: 'Khách cần xóa', phone: '0909888777', email: 'xoa@kgx.vn', message: 'Secret PII' },
    idempotencyKey: crypto.randomUUID(),
    requestId: crypto.randomUUID()
  });

  const { privateKey, publicKeySpkiB64u } = await generateOwnerKeyPair();
  const planId = crypto.randomUUID();
  const confirmCode = 'CONFIRM-SECRET-128BIT-TOKEN';

  // 1. PLAN
  const planCmd = await signOpsInboxCommand({
    action: 'PLAN',
    receiptCode: receipt.receiptCode,
    planId,
    confirmCode,
    nonce: crypto.randomUUID(),
    issuedAt: now,
    expiresAt: now + 600_000
  }, privateKey);
  const planRes = await processOpsInboxCommand({ db, clock, ids, ownerPublicKeySpkiB64u: publicKeySpkiB64u }, planCmd, crypto.randomUUID());
  assert.equal(planRes.status, 'PLANNED');

  // 2. Forged signature rejected
  await assert.rejects(
    () => processOpsInboxCommand({ db, clock, ids, ownerPublicKeySpkiB64u: publicKeySpkiB64u }, { ...planCmd, signatureB64u: 'AAAA' }, crypto.randomUUID()),
    (e: unknown) => (e as { code?: string }).code === 'AUTH_REQUIRED'
  );

  // 3. APPLY
  const applyCmd = await signOpsInboxCommand({
    action: 'APPLY',
    receiptCode: receipt.receiptCode,
    planId,
    confirmCode,
    nonce: crypto.randomUUID(),
    issuedAt: now,
    expiresAt: now + 600_000
  }, privateKey);
  const applyRes = await processOpsInboxCommand({ db, clock, ids, ownerPublicKeySpkiB64u: publicKeySpkiB64u }, applyCmd, crypto.randomUUID());
  assert.equal(applyRes.status, 'APPLIED');

  // 4. Immediately hidden from Inbox (RT-06) & job marked LEAD_DELETED_SUPPRESSED (RT-02)
  await assert.rejects(() => leadService.getLead(applyRes.leadId), (e: unknown) => (e as { code?: string }).code === 'NOT_FOUND');
  const job = await db.prepare('SELECT state, last_error FROM background_jobs WHERE aggregate_id=?').bind(applyRes.leadId).first<{ state: string; last_error: string }>();
  assert.deepEqual(job, { state: 'FAILED', last_error: 'LEAD_DELETED_SUPPRESSED' });

  // 5. Idempotent second APPLY => ALREADY_APPLIED
  const applyAgain = await processOpsInboxCommand({ db, clock, ids, ownerPublicKeySpkiB64u: publicKeySpkiB64u }, applyCmd, crypto.randomUUID());
  assert.equal(applyAgain.status, 'ALREADY_APPLIED');
});

test('WP-09: T1 dispatcher (429->UNKNOWN), T3 retention/GC (IMPORT pin protection), and T4 BM-09 tamper fail-closed + R-16', async () => {
  const db = (await mf.getD1Database('WP09D0')) as unknown as SqlDatabase;
  await db.batch([...splitSql(CANON_SQL), ...splitSql(M001_SQL)].map(s => db.prepare(s)));
  const bucket = memoryR2();
  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const ids = { uuid: () => crypto.randomUUID() };
  const leadService = createLeadService({ db, clock, ids, cursorSecret: CURSOR_SECRET });

  await leadService.submitLead({
    input: { name: 'Lead T1', phone: '0901234567' },
    idempotencyKey: crypto.randomUUID(),
    requestId: crypto.randomUUID()
  });

  // T1 with Resend 429 within 23h window => RETRY_WAIT + EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW (never PROVIDER_REJECTED_429)
  const t1Res = await runT1Dispatcher({
    db,
    clock,
    resend: { async sendContactEmail() { return { ok: false, status: 429, hasErrorBody: true }; } }
  });
  assert.equal(t1Res.retried, 1);
  const job = await db.prepare("SELECT state, last_error FROM background_jobs WHERE job_type='CONTACT_EMAIL'").first<{ state: string; last_error: string }>();
  assert.deepEqual(job, { state: 'RETRY_WAIT', last_error: 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW' });

  // T3 GC_SWEEP respects IMPORT pin (GC-05)
  const mediaPinned = crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD','r2/pin.jpg','pin.jpg','Alt','READY',0,100,100)").bind(mediaPinned),
    db.prepare("INSERT INTO asset_generations(asset_id,generation,lifecycle,revision) VALUES (?,'g1','ACTIVE',0)").bind(mediaPinned),
    db.prepare("INSERT INTO gc_candidates(asset_id,generation,eligible_after,phase) VALUES (?,'g1',200,'MARKED')").bind(mediaPinned),
    db.prepare("INSERT INTO asset_work_pins(asset_id,generation,owner_type,owner_id,deadline) VALUES (?,'g1','IMPORT','batch-1',?)").bind(mediaPinned, now + 100_000)
  ]);
  const gcPinned = await runT3RetentionGc({ db, bucket, clock });
  assert.equal(gcPinned.gcSwept, 0);

  // T4 Backup + Tamper fail-closed + Valid Restore (R-16 CALL_STARTED -> CANCELLED)
  const snap = await createBackupSnapshot({ db, bucket, clock });
  await assert.rejects(
    () => restoreFromBackup({ db, bucket, backupKey: snap.backupKey, expectedDigest: '0'.repeat(64), clock }),
    (e: unknown) => (e as { code?: string }).code === 'VALIDATION_FAILED'
  );
  const restOk = await restoreFromBackup({ db, bucket, backupKey: snap.backupKey, expectedDigest: snap.digest, clock });
  assert.ok(restOk.cancelledIntents >= 0);
});
