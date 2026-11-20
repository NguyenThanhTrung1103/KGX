// D1-local evidence (Miniflare/workerd D1, not SQLite in-memory) for: canonical + M-001..003 apply,
// H-1 legacy-media backfill (PROPOSED 001a), M-1 explicit 5-code allowlist, RT-01A' with C1–C4.
// Evidence only: no contract/migration file is modified; nothing touches Cloudflare.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Miniflare } from 'miniflare';
import { splitSqlStatements } from '../../sandbox-lab/readiness/sql-splitter.mjs';

const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const CANON = read('docs/contracts/schema.sqlite.sql');
const M1 = read('sandbox-lab/readiness/migrations/M-next-readiness-001.sql');
const M2 = read('sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql');
const M3 = read('sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql');
const M1A = read('sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill.sql');

const NAMES = Array.from({ length: 40 }, (_, i) => `DB${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: NAMES });
after(() => mf.dispose());
let next = 0;
async function newDb() { return mf.getD1Database(NAMES[next++]); }
const stmts = (db, sql) => splitSqlStatements(sql).map(s => db.prepare(s));
const batch = (db, ...sqls) => db.batch(sqls.flatMap(s => (typeof s === 'string' ? stmts(db, s) : [s])));
const n = async (db, sql, ...b) => (await db.prepare(sql).bind(...b).first('n'));
async function readyDb() { const db = await newDb(); await batch(db, CANON); await batch(db, M1); await batch(db, M2); await batch(db, M3); return db; }

const LEGACY = `INSERT INTO projects VALUES('p1','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0);
INSERT INTO media_assets VALUES('m1','UPLOAD','k1',NULL,'a.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0);
INSERT INTO media_assets VALUES('m2','UPLOAD','k2',NULL,'b.jpg',NULL,NULL,NULL,NULL,NULL,'alt','FAILED',NULL,0,0,0);
INSERT INTO project_media VALUES('pm1','p1','m1','GALLERY',0,'alt');`;

// ---------------- canonical + readiness on D1 local ----------------
test('D1 local: canonical v2.1.0 + M-001..003 apply as atomic batches; FK enforced', async () => {
  const db = await readyDb();
  assert.equal(await n(db, "SELECT count(*) n FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'"), 46);
  await assert.rejects(db.prepare("INSERT INTO sessions VALUES('s','missing-admin','t','c',0,0,NULL,0)").run(), /FOREIGN KEY/);
});

test('D1 local: a failing statement inside a batch rolls back the whole batch', async () => {
  const db = await readyDb();
  await assert.rejects(batch(db, "INSERT INTO rate_limit_windows VALUES('b',0,1,0)", "INSERT INTO transaction_assertions VALUES('op','k',0)"), /CHECK/);
  assert.equal(await n(db, 'SELECT count(*) n FROM rate_limit_windows'), 0);
});

// ---------------- H-1: populated-DB upgrade ----------------
test('H-1 reproduced on D1 local: M-001 alone blocks a legacy sort_order edit', async () => {
  const db = await newDb(); await batch(db, CANON); await batch(db, LEGACY); await batch(db, M1);
  await assert.rejects(db.prepare("UPDATE project_media SET sort_order=1 WHERE id='pm1'").run(), /MEDIA_REFERENCE_INVALID/);
});

test('H-1 fixed: M-001 + 001a in ONE batch => legacy edits and new placements work, integrity kept', async () => {
  const db = await newDb(); await batch(db, CANON); await batch(db, LEGACY);
  await batch(db, M1, M1A);
  await db.prepare("UPDATE project_media SET sort_order=1 WHERE id='pm1'").run();
  await db.prepare("INSERT INTO project_media VALUES('pm2','p1','m2','GALLERY',2,'alt')").run();
  assert.equal(await n(db, "SELECT count(*) n FROM asset_generations WHERE generation='legacy-v1' AND lifecycle='ACTIVE' AND unreferenced_since IS NULL"), 2);
  assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length, 0);
  // lifecycle protection still active for genuinely unknown/deleting media
  await assert.rejects(db.prepare("INSERT INTO project_media VALUES('pm3','p1','ghost','GALLERY',3,'alt')").run(), /MEDIA_REFERENCE_INVALID|FOREIGN KEY/);
  await db.prepare("UPDATE asset_generations SET lifecycle='DELETING', delete_token='t' WHERE asset_id='m2'").run();
  await assert.rejects(db.prepare("UPDATE project_media SET sort_order=5 WHERE id='pm2'").run(), /MEDIA_REFERENCE_INVALID/);
});

test('H-1: 001a is a no-op on a fresh DB and does not duplicate rows when re-evaluated', async () => {
  const db = await newDb(); await batch(db, CANON); await batch(db, M1, M1A);
  assert.equal(await n(db, 'SELECT count(*) n FROM asset_generations'), 0);
  await batch(db, "INSERT INTO media_assets VALUES('m9','UPLOAD','k9',NULL,'c.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0)");
  await batch(db, M1A.replace(/INSERT INTO readiness_migrations[^;]+;/, ''));
  await batch(db, M1A.replace(/INSERT INTO readiness_migrations[^;]+;/, ''));
  assert.equal(await n(db, "SELECT count(*) n FROM asset_generations WHERE asset_id='m9'"), 1);
});

// ---------------- M-1: explicit 5-code allowlist (G2/G3) ----------------
const ALLOWED = ['PROVIDER_REJECTED_400', 'PROVIDER_REJECTED_401', 'PROVIDER_REJECTED_403', 'PROVIDER_REJECTED_404', 'PROVIDER_REJECTED_422'];
const DENIED = ['PROVIDER_REJECTED_408', 'PROVIDER_REJECTED_409', 'PROVIDER_REJECTED_429', 'PROVIDER_REJECTED_4', 'PROVIDER_REJECTED_500', 'NOTIFICATION_SUPPRESSED', null];
async function permanentAttempt(db, lastError) {
  await batch(db,
    db.prepare("INSERT INTO background_jobs(id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,last_error,created_at) VALUES('j1','CONTACT_EMAIL','l1','d1','{}','FAILED',1,0,?,0)").bind(lastError),
    db.prepare("INSERT INTO provider_intents(intent_id,job_id,provider,operation_kind,aggregate_id,operation_key,payload_version,payload_digest,template_version,state,first_attempt_at,auto_retry_until,attempt_count) VALUES('i1','j1','RESEND','CONTACT_EMAIL','l1','ok1',1,'dg','t1','PERMANENT_FAILURE',1000,82801000,1)"),
    db.prepare("INSERT INTO provider_attempts VALUES('i1',1,1000,2000,1500,'PERMANENT','tok',NULL)"));
}

test('M-1: each of the 5 allowlisted PROVIDER_REJECTED codes lets G2 purge a PERMANENT attempt and G3 the intent', async () => {
  for (const code of ALLOWED) {
    const db = await readyDb(); await permanentAttempt(db, code);
    await db.prepare("DELETE FROM provider_attempts WHERE intent_id='i1'").run();
    await db.prepare("DELETE FROM provider_intents WHERE intent_id='i1'").run();
    assert.equal(await n(db, 'SELECT count(*) n FROM provider_intents'), 0, code);
  }
});

test('M-1: 408/409/429/malformed/5xx/other codes are rejected (LIKE would wrongly accept 408/409/429)', async () => {
  const db0 = await newDb();
  assert.equal(await n(db0, "SELECT ('PROVIDER_REJECTED_409' LIKE 'PROVIDER_REJECTED_4%') AS n"), 1, 'LIKE accepts ambiguous 409');
  for (const code of DENIED) {
    const db = await readyDb(); await permanentAttempt(db, code);
    await assert.rejects(db.prepare("DELETE FROM provider_attempts WHERE intent_id='i1'").run(), /ATTEMPT_OUTCOME_NOT_CARRIED/, String(code));
  }
});

// ---------------- RT-01A' (C1–C4) on D1 local ----------------
// Refinement of RT-01A to avoid overloading created_at (C2): created_at = real creation time of every cli-* row;
// plan validity = created_at + PLAN_TTL_MS (TDD §E.12: signed request expiresAt ≤ 15 min).
const PLAN_TTL_MS = 15 * 60 * 1000;
const PURGE_MARGIN_MS = 24 * 60 * 60 * 1000;
const LEAD = '22222222-2222-4222-8222-222222222222';
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
function newConfirmCode() { // C4: 128-bit CSPRNG, only its SHA-256 is stored
  return crypto.randomBytes(16).toString('base64url');
}
async function rtDb() {
  const db = await readyDb();
  await batch(db, `INSERT INTO admin_users VALUES('a1','owner@kgx.invalid','iss','sub',1,0,0);
    INSERT INTO leads(id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at)
    VALUES('${LEAD}','RC-1','idem-1','fp','Khach','+84900000000','NEW',0,0);`);
  return db;
}
async function plan(db, { planId = 'plan-1', nonce = 'np1', now = 1000 } = {}) {
  const code = newConfirmCode();
  await batch(db,
    db.prepare("INSERT INTO command_receipts VALUES('cli-plan',?,?,?,?)").bind(planId, sha(code), LEAD, now),
    db.prepare("INSERT INTO command_receipts VALUES('cli-nonce',?,?,?,?)").bind(nonce, planId, planId, now));
  return code;
}
function applyStatements(db, { planId = 'plan-1', code, nonce, now, requestId }) {
  return [
    db.prepare(`INSERT INTO transaction_assertions SELECT ?1,'plan_valid', CASE WHEN EXISTS(
        SELECT 1 FROM command_receipts WHERE scope='cli-plan' AND idempotency_key=?2 AND request_fingerprint=?3 AND created_at>?4-${PLAN_TTL_MS})
      AND NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-plan-used' AND idempotency_key=?2)
      AND EXISTS(SELECT 1 FROM leads WHERE id=?5) THEN 1 ELSE 0 END`).bind(requestId, planId, sha(code), now, LEAD),
    db.prepare("INSERT INTO command_receipts VALUES('cli-nonce',?,?,?,?)").bind(nonce, planId, requestId, now),
    db.prepare("INSERT INTO command_receipts VALUES('cli-plan-used',?,?,?,?)").bind(planId, requestId, LEAD, now),
    db.prepare("INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase) VALUES(?,?,?,?,'TOMBSTONED')").bind(LEAD, crypto.randomUUID(), now, now + 604800000),
    db.prepare("INSERT INTO lead_suppressions(lead_id,event_id,effective_at) VALUES(?,?,?)").bind(LEAD, crypto.randomUUID(), now),
    db.prepare("INSERT INTO audit_entries VALUES(?,?,'LEAD_DELETION_REQUESTED','lead',?,?,'{}',?)").bind(crypto.randomUUID(), 'a1', LEAD, requestId, now),
    db.prepare('DELETE FROM transaction_assertions WHERE operation_id=?').bind(requestId)
  ];
}
// C1: T2 handler semantics — a rejected re-apply of an already-applied plan is reported as idempotent success.
async function t2Apply(db, args) {
  try {
    await db.batch(applyStatements(db, args));
    return 'APPLIED';
  } catch (e) {
    const used = await n(db, "SELECT count(*) n FROM command_receipts WHERE scope='cli-plan-used' AND idempotency_key=?", args.planId ?? 'plan-1');
    const deleted = await n(db, 'SELECT count(*) n FROM lead_deletion_requests WHERE lead_id=?', LEAD);
    if (used === 1 && deleted === 1) return 'ALREADY_APPLIED';
    return `REJECTED:${/UNIQUE|PRIMARY/.test(e.message) ? 'REPLAY' : /CHECK/.test(e.message) ? 'ASSERTION' : 'ERROR'}`;
  }
}
const deletions = db => n(db, 'SELECT count(*) n FROM lead_deletion_requests');

test("RT-01A' C4: confirm code has 128-bit entropy and only its SHA-256 is persisted", async () => {
  const db = await rtDb(); const code = await plan(db);
  assert.equal(Buffer.from(code, 'base64url').length, 16);
  const row = await db.prepare("SELECT request_fingerprint f FROM command_receipts WHERE scope='cli-plan'").first();
  assert.equal(row.f, sha(code)); assert.ok(!row.f.includes(code));
});

test("RT-01A' valid apply => APPLIED atomically; C1 second apply => ALREADY_APPLIED, no re-execution", async () => {
  const db = await rtDb(); const code = await plan(db);
  assert.equal(await t2Apply(db, { code, nonce: 'n1', now: 2000, requestId: 'r1' }), 'APPLIED');
  assert.equal(await t2Apply(db, { code, nonce: 'n2', now: 3000, requestId: 'r2' }), 'ALREADY_APPLIED');
  assert.equal(await deletions(db), 1);
  assert.equal(await n(db, "SELECT count(*) n FROM audit_entries WHERE action='LEAD_DELETION_REQUESTED'"), 1);
});

test("RT-01A' replayed nonce / wrong code / expired TTL / unknown plan => rejected, D1 unchanged", async () => {
  const cases = [
    async (db, code) => t2Apply(db, { code, nonce: 'np1', now: 2000, requestId: 'r1' }),                 // plan nonce replay
    async (db) => t2Apply(db, { code: newConfirmCode(), nonce: 'n1', now: 2000, requestId: 'r1' }),      // wrong code
    async (db, code) => t2Apply(db, { code, nonce: 'n1', now: 1000 + PLAN_TTL_MS, requestId: 'r1' }),   // expired
    async (db, code) => t2Apply(db, { planId: 'nope', code, nonce: 'n1', now: 2000, requestId: 'r1' })  // unknown
  ];
  for (const run of cases) {
    const db = await rtDb(); const code = await plan(db);
    assert.match(await run(db, code), /^REJECTED:/);
    assert.equal(await deletions(db), 0);
  }
});

test("RT-01A' concurrency: two T2 ticks with the same plan => one APPLIED, one ALREADY_APPLIED, one deletion", async () => {
  const db = await rtDb(); const code = await plan(db);
  const results = await Promise.all([
    t2Apply(db, { code, nonce: 'n1', now: 2000, requestId: 'r1' }),
    t2Apply(db, { code, nonce: 'n2', now: 2000, requestId: 'r2' })
  ]);
  assert.deepEqual(results.sort(), ['ALREADY_APPLIED', 'APPLIED']);
  assert.equal(await deletions(db), 1);
});

test("RT-01A' failure mid-batch (audit FK) => whole batch rolled back incl. nonce and plan-used", async () => {
  const db = await rtDb(); const code = await plan(db);
  await db.prepare('DELETE FROM admin_users').run();
  assert.equal(await t2Apply(db, { code, nonce: 'n1', now: 2000, requestId: 'r1' }), 'REJECTED:ERROR');
  assert.equal(await deletions(db), 0);
  assert.equal(await n(db, "SELECT count(*) n FROM command_receipts WHERE scope='cli-plan-used' OR idempotency_key='n1'"), 0);
});

test("RT-01A' C2/C3: T3 purge removes only expired cli-* rows, never other scopes or live plans", async () => {
  const db = await rtDb();
  await plan(db, { planId: 'old', nonce: 'nold', now: 0 });
  await plan(db, { planId: 'live', nonce: 'nlive', now: 10 * PURGE_MARGIN_MS });
  await batch(db, "INSERT INTO command_receipts VALUES('bulk-import:token:t1','k1','fp','b1',0)", "INSERT INTO command_receipts VALUES('lead-submit','k2','fp','l1',0)");
  const now = 10 * PURGE_MARGIN_MS + 1000;
  const r = await db.prepare(`DELETE FROM command_receipts WHERE scope IN ('cli-plan','cli-plan-used','cli-nonce') AND created_at <= ?1 - ${PLAN_TTL_MS + PURGE_MARGIN_MS}`).bind(now).run();
  assert.equal(r.meta.changes, 2);
  assert.equal(await n(db, "SELECT count(*) n FROM command_receipts WHERE idempotency_key IN ('live','nlive','k1','k2')"), 4);
});

test("RT-01A' TTL boundary: created_at+TTL-1 accepted, created_at+TTL rejected; stored hash never equals raw code", async () => {
  const dbOk = await rtDb(); const c1 = await plan(dbOk, { now: 5000 });
  assert.equal(await t2Apply(dbOk, { code: c1, nonce: 'n1', now: 5000 + PLAN_TTL_MS - 1, requestId: 'r1' }), 'APPLIED');
  const dbLate = await rtDb(); const c2 = await plan(dbLate, { now: 5000 });
  assert.equal(await t2Apply(dbLate, { code: c2, nonce: 'n1', now: 5000 + PLAN_TTL_MS, requestId: 'r1' }), 'REJECTED:ASSERTION');
  const codes = new Set(Array.from({ length: 1000 }, newConfirmCode));
  assert.equal(codes.size, 1000, 'CSPRNG codes are unique across 1000 draws');
});
