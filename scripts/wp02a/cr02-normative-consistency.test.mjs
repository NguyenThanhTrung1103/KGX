// CR-2026-11-20-02 normative consistency: TDD §C.3 / §M and M-001 must use the same explicit 5-code allowlist,
// no LIKE pattern may remain, and the normative retryNotification predicate (executed verbatim) must reject
// ambiguous PROVIDER_REJECTED_408/409/429.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const TDD = read('docs/TDD.md');
const M1 = read('sandbox-lab/readiness/migrations/M-next-readiness-001.sql');
const ALLOW = ['PROVIDER_REJECTED_400', 'PROVIDER_REJECTED_401', 'PROVIDER_REJECTED_403', 'PROVIDER_REJECTED_404', 'PROVIDER_REJECTED_422'];
const H2 = ['EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW', ...ALLOW, 'NOTIFICATION_NOT_STARTED', 'LEAD_DELETED_SUPPRESSED'];
const sectionM = TDD.slice(TDD.indexOf('### C1.2 ISSUE-02'), TDD.indexOf('### C1.3'));

test('M-1: no LIKE PROVIDER_REJECTED pattern remains in TDD or readiness migrations', () => {
  assert.doesNotMatch(TDD, /LIKE\s+'PROVIDER_REJECTED_/);
  assert.doesNotMatch(M1, /LIKE\s+'PROVIDER_REJECTED_/);
});

test('M-1: every explicit PROVIDER_REJECTED list in TDD §M equals the M-001 list (exact 5 codes)', () => {
  const lists = [...(sectionM + M1).matchAll(/IN\s*\(((?:'PROVIDER_REJECTED_\d{3}',?\s*)+)\)/g)].map(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).sort());
  assert.ok(lists.length >= 5, `found ${lists.length} lists`);
  for (const l of lists) assert.deepEqual(l, [...ALLOW].sort());
});

test('H-2: TDD §C.3 lists every approved job/notification safe code', () => {
  const c3 = TDD.slice(TDD.indexOf('### C.3 Error Codes chung'), TDD.indexOf('### C.4'));
  for (const code of H2) assert.ok(c3.includes(code), `${code} missing from §C.3`);
  assert.doesNotMatch(TDD, /Mã an toàn mới cần duyệt/);
});

test('M-1: the normative retryNotification predicate (verbatim from TDD §M) rejects 408/409/429 and accepts the 5 codes', () => {
  const sql = sectionM.match(/```sql\n(SELECT CASE WHEN j\.job_type='CONTACT_EMAIL'[\s\S]*?)\n```/)[1];
  const db = new DatabaseSync(':memory:');
  db.exec(read('docs/contracts/schema.sqlite.sql'));
  db.exec(M1);
  const eligible = code => {
    db.exec('DELETE FROM background_jobs');
    db.prepare("INSERT INTO background_jobs(id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,last_error,created_at) VALUES('j','CONTACT_EMAIL','l','d','{}','FAILED',1,0,?,0)").run(code);
    return db.prepare(sql).get('j').eligible;
  };
  for (const c of ALLOW) assert.equal(eligible(c), 1, c);
  for (const c of ['PROVIDER_REJECTED_408', 'PROVIDER_REJECTED_409', 'PROVIDER_REJECTED_429', 'PROVIDER_REJECTED_4', 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW', 'LEAD_DELETED_SUPPRESSED', 'NOTIFICATION_SUPPRESSED']) assert.equal(eligible(c), 0, c);
  assert.equal(eligible('NOTIFICATION_NOT_STARTED'), 1);
});
