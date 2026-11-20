// WP-02C PREPARATION: atomic D1 batch with constraint-backed assertions (TDD §D.3, schema `transaction_assertions`).
// A false predicate inserts ok=0 -> CHECK(ok=1) fails -> D1 rolls back the WHOLE batch. Nothing is pre-checked
// outside the transaction. Identifiers come only from a server-side allowlist (TDD §OWASP #1).
import { AppError, InfrastructureError, type SafeErrorCode } from '../../domain/errors.ts';
import type { SqlDatabase, SqlStatement } from '../../ports/index.ts';

export interface Assertion {
  key: string;
  sql: string; // boolean SQL expression, evaluated inside the batch
  binds: unknown[];
  onFail: SafeErrorCode;
}

export interface AtomicPlan {
  assertions: Assertion[];
  statements: SqlStatement[];
}

const REVISIONED_TABLES = new Set(['projects', 'media_assets', 'homepage_sections', 'leads', 'import_batches']);
export type RevisionedTable = 'projects' | 'media_assets' | 'homepage_sections' | 'leads' | 'import_batches';

export function revisionMatches(table: RevisionedTable, id: string, expectedRevision: number): Assertion {
  if (!REVISIONED_TABLES.has(table)) throw new Error(`table not allowed: ${String(table)}`);
  const keyColumn = table === 'homepage_sections' ? 'section_key' : 'id';
  return {
    key: `revision:${table}`,
    sql: `EXISTS(SELECT 1 FROM ${table} WHERE ${keyColumn}=? AND revision=?)`,
    binds: [id, expectedRevision],
    onFail: 'REVISION_CONFLICT'
  };
}

function isAssertionFailure(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return /CHECK constraint failed/i.test(m) && /ok\s*=\s*1|transaction_assertions/i.test(m);
}

// Maps raw D1/SQLite errors to contract-safe errors. Transient pressure -> AppError DATABASE_BUSY (503, §C.3);
// everything else -> InfrastructureError (client sees INTERNAL_ERROR; logs only the diagnostic code).
export function classifyDbError(e: unknown): AppError | InfrastructureError {
  if (e instanceof AppError || e instanceof InfrastructureError) return e;
  const m = String((e as Error)?.message ?? e);
  if (/SQLITE_BUSY|database is locked|overloaded|queued for too long|Network connection lost|storage.*reset/i.test(m)) return new AppError('DATABASE_BUSY');
  const code = /FOREIGN KEY constraint failed/i.test(m) ? 'DB_FOREIGN_KEY'
    : /UNIQUE constraint failed/i.test(m) ? 'DB_UNIQUE'
    : /NOT NULL constraint failed/i.test(m) ? 'DB_NOT_NULL'
    : /CHECK constraint failed/i.test(m) ? 'DB_CHECK'
    : 'DB_UNKNOWN';
  return new InfrastructureError(code, { cause: e });
}

export async function runAtomic(db: SqlDatabase, operationId: string, plan: AtomicPlan): Promise<void> {
  const statements: SqlStatement[] = plan.assertions.map(a =>
    db.prepare(`INSERT INTO transaction_assertions(operation_id, assertion_key, ok) SELECT ?, ?, CASE WHEN ${a.sql} THEN 1 ELSE 0 END`)
      .bind(operationId, a.key, ...a.binds)
  );
  statements.push(...plan.statements);
  statements.push(db.prepare('DELETE FROM transaction_assertions WHERE operation_id=?').bind(operationId));
  try {
    await db.batch(statements);
  } catch (e) {
    if (!isAssertionFailure(e)) throw classifyDbError(e); // genuine DB error: never disguised as business error
    // Batch already rolled back. Diagnose which assertion is false now (read-only) to pick the safe code.
    for (const a of plan.assertions) {
      const row = await db.prepare(`SELECT CASE WHEN ${a.sql} THEN 1 ELSE 0 END AS ok`).bind(...a.binds).first<{ ok: number }>();
      if (row?.ok !== 1) throw new AppError(a.onFail);
    }
    throw new AppError(plan.assertions[0]?.onFail ?? 'REVISION_CONFLICT'); // state changed between rollback and diagnosis
  }
}
