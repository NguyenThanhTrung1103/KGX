// DOD-L3-07 PREPARATION: audit writer — same transaction as the mutation, structurally PII-free summary.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { AppError } from '../src/index.ts';
import { runAtomic, revisionMatches } from '../src/adapters/d1/batch-runner.ts';
import { auditInsert, AUDIT_ACTIONS, validateAuditEntry } from '../src/adapters/d1/audit-writer.ts';
import { splitSqlStatements } from '../src/adapters/d1/sql-splitter.ts';
import type { SqlDatabase } from '../src/ports/index.ts';

const CANON = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const NAMES = Array.from({ length: 8 }, (_, i) => `A${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: NAMES });
after(() => mf.dispose());
let next = 0;
const RID = '11111111-1111-4111-8111-111111111111';
const PID = '22222222-2222-4222-8222-222222222222';
async function db(): Promise<SqlDatabase> {
  const d = (await mf.getD1Database(NAMES[next++]!)) as unknown as SqlDatabase;
  await d.batch(splitSqlStatements(CANON).map(s => d.prepare(s)));
  await d.batch(splitSqlStatements(`INSERT INTO admin_users VALUES('a1','owner@kgx.invalid','iss','sub',1,0,0);
    INSERT INTO projects VALUES('${PID}','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0);`).map(s => d.prepare(s)));
  return d;
}
const ids = { uuid: () => crypto.randomUUID() };
const clock = { now: () => 1000 };
const publish = (d: SqlDatabase, expected: number, adminId = 'a1') => runAtomic(d, `pub-${crypto.randomUUID()}`, {
  assertions: [revisionMatches('projects', PID, expected)],
  statements: [
    d.prepare(`UPDATE projects SET status='PUBLISHED', published_at=1000, revision=revision+1 WHERE id=?`).bind(PID),
    auditInsert(d, { adminId, action: 'PROJECT_PUBLISHED', targetType: 'project', targetId: PID, requestId: RID, summary: { fromStatus: 'DRAFT', toStatus: 'PUBLISHED', revision: expected + 1 } }, ids, clock)
  ]
});
const counts = async (d: SqlDatabase) => ({
  audits: (await d.prepare('SELECT count(*) n FROM audit_entries').first<{ n: number }>())?.n,
  status: (await d.prepare('SELECT status FROM projects').first<{ status: string }>())?.status
});

test('catalog covers every DOD-L3-07 event (incl. contract-named LEAD_NOTIFICATION_SUPPRESSED / LEAD_DELETION_REQUESTED)', () => {
  for (const a of ['ADMIN_LOGIN', 'ADMIN_LOGOUT', 'ADMIN_SESSION_REVOKED', 'ADMIN_RECOVERED', 'CLI_KEY_ROTATED', 'CLI_KEY_REVOKED', 'PROJECT_PUBLISHED', 'PROJECT_UNPUBLISHED', 'PROJECT_SLUG_CHANGED', 'HOMEPAGE_SECTION_UPDATED', 'IMPORT_CONFIRMED', 'LEAD_STATUS_CHANGED', 'NOTIFICATION_RETRY_REQUESTED', 'LEAD_NOTIFICATION_SUPPRESSED', 'LEAD_DELETION_REQUESTED']) {
    assert.ok(AUDIT_ACTIONS.has(a), a);
  }
});

test('business mutation + audit commit together', async () => {
  const d = await db();
  await publish(d, 0);
  assert.deepEqual(await counts(d), { audits: 1, status: 'PUBLISHED' });
  const row = await d.prepare('SELECT action, target_type, request_id, safe_change_summary s FROM audit_entries').first<Record<string, string>>();
  assert.deepEqual(JSON.parse(row!.s!), { fromStatus: 'DRAFT', toStatus: 'PUBLISHED', revision: 1 });
});

test('audit insert failure (FK: unknown admin) rolls back the business mutation too', async () => {
  const d = await db();
  await assert.rejects(publish(d, 0, 'ghost-admin'), /FOREIGN|DB_FOREIGN_KEY/);
  assert.deepEqual(await counts(d), { audits: 0, status: 'DRAFT' });
});

test('failed business assertion writes no audit row', async () => {
  const d = await db();
  await assert.rejects(publish(d, 5), (e: unknown) => e instanceof AppError && e.code === 'REVISION_CONFLICT');
  assert.deepEqual(await counts(d), { audits: 0, status: 'DRAFT' });
});

test('concurrency: two publishes with the same revision => one mutation + one audit row', async () => {
  const d = await db();
  const r = await Promise.allSettled([publish(d, 0), publish(d, 0)]);
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  assert.deepEqual(await counts(d), { audits: 1, status: 'PUBLISHED' });
});

test('PII / token canaries cannot enter safe_change_summary (structural allowlist, size cap)', () => {
  const base = { adminId: 'a1', action: 'LEAD_STATUS_CHANGED', targetType: 'lead', targetId: PID, requestId: RID } as const;
  for (const summary of [
    { phone: '0912345678' }, { email: 'khach@example.com' }, { note: 'Nguyễn Văn A' },
    { fields: ['adminNote', 'phone'] }, { fromStatus: 'Bearer abc.def' }, { reason: 'x'.repeat(2000) }, { revision: 1.5 }
  ]) {
    assert.throws(() => validateAuditEntry({ ...base, summary: summary as never }), /AUDIT_/, JSON.stringify(summary).slice(0, 40));
  }
  assert.throws(() => validateAuditEntry({ ...base, action: 'DROP_TABLE' as never, summary: {} }), /AUDIT_ACTION/);
  assert.throws(() => validateAuditEntry({ ...base, requestId: 'not-a-uuid', summary: {} }), /AUDIT_REQUEST_ID/);
  assert.doesNotThrow(() => validateAuditEntry({ ...base, summary: { fromStatus: 'NEW', toStatus: 'PROCESSED', fields: ['status'] } }));
});

test('append-only by code: no UPDATE of audit_entries anywhere; DELETE only in T3 365d retention purge', () => {
  const files: string[] = [];
  const walk = (dir: URL) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); e.isDirectory() ? walk(u) : files.push(u.pathname); } };
  walk(new URL('../../', import.meta.url));
  const offenders = files.filter(f => {
    if (!/\/src\/.*\.ts$/.test(f)) return false;
    const text = fs.readFileSync(new URL(`file://${f}`), 'utf8');
    if (/UPDATE\s+audit_entries/i.test(text)) return true;
    if (/DELETE\s+FROM\s+audit_entries/i.test(text)) return !f.endsWith('/application/cron-tasks.ts');
    return false;
  });
  assert.deepEqual(offenders, []);
});
