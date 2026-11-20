// Database error handling: unknown/infra DB errors must stay non-business, never leak SQL/table names to clients,
// keep only a safe diagnostic code for logs; transient DB pressure maps to the contract code DATABASE_BUSY (503).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError, InfrastructureError, toErrorBody } from '../src/index.ts';
import { classifyDbError } from '../src/adapters/d1/batch-runner.ts';

const SQLISH = 'D1_ERROR: FOREIGN KEY constraint failed: INSERT INTO audit_entries(admin_id) VALUES(?) -- leads.phone=0912345678';

test('constraint errors become InfrastructureError with a safe diagnostic code, cause kept internally', () => {
  const cases: Array<[string, string]> = [
    [SQLISH, 'DB_FOREIGN_KEY'],
    ['D1_ERROR: UNIQUE constraint failed: projects.slug: SQLITE_CONSTRAINT', 'DB_UNIQUE'],
    ['D1_ERROR: NOT NULL constraint failed: projects.title', 'DB_NOT_NULL'],
    ['D1_ERROR: CHECK constraint failed: counter>=0', 'DB_CHECK'],
    ['D1_ERROR: near "SELEC": syntax error', 'DB_UNKNOWN']
  ];
  for (const [msg, code] of cases) {
    const e = classifyDbError(new Error(msg));
    assert.ok(e instanceof InfrastructureError, msg);
    assert.equal(e.diagnosticCode, code);
    assert.doesNotMatch(e.message, /INSERT|audit_entries|projects|0912345678/);
    assert.equal((e.cause as Error).message, msg);
  }
});

test('transient D1 pressure maps to AppError DATABASE_BUSY (503)', () => {
  for (const msg of ['D1_ERROR: database is locked', 'D1_ERROR: SQLITE_BUSY', 'D1 DB is overloaded. Requests queued for too long.', 'D1_ERROR: Network connection lost.']) {
    const e = classifyDbError(new Error(msg));
    assert.ok(e instanceof AppError && e.code === 'DATABASE_BUSY' && e.status === 503, msg);
  }
});

test('client envelope for an infrastructure error is generic INTERNAL_ERROR (no SQL, table, PII)', () => {
  const body = toErrorBody(classifyDbError(new Error(SQLISH)), '11111111-1111-4111-8111-111111111111');
  assert.equal(body.error.code, 'INTERNAL_ERROR');
  assert.doesNotMatch(JSON.stringify(body), /INSERT|audit_entries|FOREIGN|0912345678|D1_ERROR/);
});

// ---------------- retry policy: no automatic retry of writes ----------------
import { runAtomic } from '../src/adapters/d1/batch-runner.ts';
import type { SqlDatabase, SqlStatement } from '../src/ports/index.ts';

test('runAtomic never retries a write batch on DATABASE_BUSY (non-idempotent writes are not replayed)', async () => {
  let batchCalls = 0;
  const stmt = { bind() { return stmt; }, async first() { return null; }, async run() { return null; }, async all() { return { results: [] }; } } as unknown as SqlStatement;
  const db: SqlDatabase = { prepare: () => stmt, batch: async () => { batchCalls++; throw new Error('D1_ERROR: database is locked'); } };
  await assert.rejects(runAtomic(db, 'op', { assertions: [], statements: [stmt] }), (e: unknown) => e instanceof AppError && e.code === 'DATABASE_BUSY');
  assert.equal(batchCalls, 1);
});
