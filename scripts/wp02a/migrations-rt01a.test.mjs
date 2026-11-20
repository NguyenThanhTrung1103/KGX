// WP-02A evidence (READ-ONLY review harness): applies canonical schema + PROPOSED readiness migrations to
// throw-away in-memory SQLite DBs and simulates the RT-01A T2 apply batch on `command_receipts`.
// Does NOT modify any contract or migration file. SQLite != D1: results are "VERIFIED ON COPY (SQLite)".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const CANON = read('docs/contracts/schema.sqlite.sql');
const M1 = read('sandbox-lab/readiness/migrations/M-next-readiness-001.sql');
const M2 = read('sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql');
const M3 = read('sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql');

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON;');
  db.exec(CANON);
  return db;
}
const tx = (db, sql) => { db.exec('BEGIN IMMEDIATE;'); try { db.exec(sql); db.exec('COMMIT;'); } catch (e) { db.exec('ROLLBACK;'); throw e; } };
const count = (db, sql, ...a) => db.prepare(sql).get(...a).n;

test('point 1/4: fresh install canonical + M-001..003 succeeds atomically with foreign_keys=ON, 0 FK violations', () => {
  const db = freshDb();
  tx(db, M1); tx(db, M2); tx(db, M3);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(count(db, 'SELECT count(*) n FROM readiness_migrations'), 3);
  assert.equal(count(db, "SELECT count(*) n FROM sqlite_master WHERE type='table'"), 22 + 17 + 7);
  assert.doesNotMatch(M1 + M2 + M3, /PRAGMA/i, 'no PRAGMA in migrations (D1-safe)');
});

test('point 1: readiness migrations create no table/trigger name that collides with canonical v2.1.0', () => {
  const canon = new Set([...CANON.matchAll(/CREATE (?:TABLE|INDEX|UNIQUE INDEX|TRIGGER)\s+([a-z_]+)/g)].map(m => m[1]));
  const ready = [...(M1 + M2 + M3).matchAll(/CREATE (?:TABLE|INDEX|UNIQUE INDEX|TRIGGER)\s+([a-z_]+)/g)].map(m => m[1]);
  assert.deepEqual(ready.filter(n => canon.has(n)), []);
});

test('point 2 (RT-04): maintenance_checkpoints accepts exactly 5 task_kind values', () => {
  const db = freshDb(); tx(db, M1);
  for (const k of ['LEDGER_EXPORT', 'LEAD_DELETE', 'GC_MARK', 'GC_SWEEP', 'LEASE_RECLAIM']) {
    db.prepare('INSERT INTO maintenance_checkpoints(task_kind,schema_version,updated_at) VALUES(?,1,0)').run(k);
  }
  assert.throws(() => db.prepare("INSERT INTO maintenance_checkpoints(task_kind,schema_version,updated_at) VALUES('RETENTION_PURGE',1,0)").run(), /CHECK/);
});

test('point 5: migrations are NOT re-runnable on their own (second apply fails, rolled back cleanly)', () => {
  const db = freshDb(); tx(db, M1);
  assert.throws(() => tx(db, M1), /already exists/);
  assert.equal(count(db, 'SELECT count(*) n FROM readiness_migrations'), 1);
});

test('point 5: M-002 fail-closed on pre-existing oversized ledger (assertion aborts whole transaction)', () => {
  const db = freshDb(); tx(db, M1);
  db.prepare('DROP TRIGGER ledger_allowlist_insert').run(); // simulate a legacy row written before the allowlist
  const id = '11111111-1111-4111-8111-111111111111';
  db.prepare("INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) VALUES(?,?, 'PENDING', ?, 0)").run(id, id, JSON.stringify({ pad: 'x'.repeat(1100) }));
  assert.throws(() => tx(db, M2), /CHECK/);
  assert.equal(count(db, "SELECT count(*) n FROM readiness_migrations WHERE version LIKE 'M-next-readiness-002%'"), 0);
});

test('point 5 (FINDING): on a populated DB, M-001 lifecycle triggers block edits of legacy media refs until backfill', () => {
  const db = freshDb();
  db.exec(`INSERT INTO projects VALUES('p1','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0);
           INSERT INTO media_assets VALUES('m1','UPLOAD','k1',NULL,'a.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0);
           INSERT INTO project_media VALUES('pm1','p1','m1','GALLERY',0,'alt');`);
  tx(db, M1);
  assert.throws(() => db.prepare("UPDATE project_media SET sort_order=1 WHERE id='pm1'").run(), /MEDIA_REFERENCE_INVALID/);
  assert.throws(() => db.prepare("INSERT INTO project_media VALUES('pm2','p1','m1','GALLERY',2,'alt')").run(), /MEDIA_REFERENCE_INVALID/);
});

// ---------------- RT-01A on canonical command_receipts (no schema change) ----------------
const LEAD = '22222222-2222-4222-8222-222222222222';
function rt01aDb() {
  const db = freshDb(); tx(db, M1); tx(db, M2); tx(db, M3);
  db.exec(`INSERT INTO admin_users VALUES('a1','owner@kgx.invalid','iss','sub',1,0,0);
           INSERT INTO leads(id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at)
           VALUES('${LEAD}','RC-1','idem-1','fp','Khach','+84900000000','NEW',0,0);`);
  // plan step (T2 after verifying the signed plan request): plan + plan nonce, created_at = expiresAt
  db.exec(`INSERT INTO command_receipts VALUES('cli-plan','plan-1','fp(confirm-ok|900000|RC-1)','${LEAD}',900000);
           INSERT INTO command_receipts VALUES('cli-nonce','nonce-plan-1','plan-1','plan-1',900000);`);
  return db;
}
function applyBatch(db, { planId = 'plan-1', fingerprint = 'fp(confirm-ok|900000|RC-1)', nonce, now = 1000 }) {
  tx(db, `
    INSERT INTO transaction_assertions SELECT 'apply-${nonce}','plan_valid_unused_confirm_ok', CASE WHEN EXISTS(
      SELECT 1 FROM command_receipts WHERE scope='cli-plan' AND idempotency_key='${planId}' AND request_fingerprint='${fingerprint}' AND created_at>${now})
      AND NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-plan-used' AND idempotency_key='${planId}')
      AND EXISTS(SELECT 1 FROM leads WHERE id='${LEAD}') THEN 1 ELSE 0 END;
    INSERT INTO command_receipts VALUES('cli-nonce','${nonce}','${planId}','${planId}',900000);
    INSERT INTO command_receipts VALUES('cli-plan-used','${planId}','${nonce}','${LEAD}',900000);
    INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase) VALUES('${LEAD}','33333333-3333-4333-8333-33333333333${nonce.length % 10}',${now},${now}+604800000,'TOMBSTONED');
    INSERT INTO lead_suppressions(lead_id,event_id,effective_at) VALUES('${LEAD}','44444444-4444-4444-8444-44444444444${nonce.length % 10}',${now});
    INSERT INTO audit_entries VALUES('au-${nonce}','a1','LEAD_DELETION_REQUESTED','lead','${LEAD}','req-${nonce}','{}',${now});
    DELETE FROM transaction_assertions WHERE operation_id='apply-${nonce}';`);
}
const deletions = db => count(db, 'SELECT count(*) n FROM lead_deletion_requests');

test('RT-01A valid apply commits atomically (deletion + suppression + audit + plan-used + nonce)', () => {
  const db = rt01aDb();
  applyBatch(db, { nonce: 'n1' });
  assert.equal(deletions(db), 1);
  assert.equal(count(db, "SELECT count(*) n FROM command_receipts WHERE scope LIKE 'cli-%'"), 4);
  assert.equal(count(db, 'SELECT count(*) n FROM transaction_assertions'), 0);
});

test('RT-01A replayed nonce => whole batch aborts, D1 unchanged', () => {
  const db = rt01aDb();
  db.exec("INSERT INTO command_receipts VALUES('cli-nonce','n1','x','x',900000)");
  assert.throws(() => applyBatch(db, { nonce: 'n1' }), /UNIQUE|PRIMARY/);
  assert.equal(deletions(db), 0);
});

test('RT-01A plan reuse (second apply, new nonce) => aborts; first result preserved (app must report idempotent)', () => {
  const db = rt01aDb();
  applyBatch(db, { nonce: 'n1' });
  assert.throws(() => applyBatch(db, { nonce: 'n22' }), /CHECK/);
  assert.equal(deletions(db), 1);
});

test('RT-01A wrong confirm code / expired plan / unknown plan => assertion aborts', () => {
  for (const args of [{ fingerprint: 'fp(confirm-BAD|900000|RC-1)' }, { now: 900001 }, { planId: 'plan-x' }]) {
    const db = rt01aDb();
    assert.throws(() => applyBatch(db, { nonce: 'n1', ...args }), /CHECK/);
    assert.equal(deletions(db), 0);
  }
});

test('RT-01A concurrency: two T2 ticks with the same plan => exactly one commits', () => {
  const db = rt01aDb();
  const results = ['n1', 'n333'].map(nonce => { try { applyBatch(db, { nonce }); return 'ok'; } catch { return 'aborted'; } });
  assert.deepEqual(results.sort(), ['aborted', 'ok']);
  assert.equal(deletions(db), 1);
});

test('RT-01A failure mid-batch (audit FK violation) rolls back everything incl. nonce and plan-used', () => {
  const db = rt01aDb();
  db.exec("DELETE FROM admin_users"); // audit_entries.admin_id FK now fails
  assert.throws(() => applyBatch(db, { nonce: 'n1' }), /FOREIGN KEY/);
  assert.equal(deletions(db), 0);
  assert.equal(count(db, "SELECT count(*) n FROM command_receipts WHERE scope IN ('cli-plan-used') OR idempotency_key='n1'"), 0);
});
