// WP-02C PREPARATION: readiness migration runner (port of scripts/migration-runner). NOT WP-02C acceptance.
// Fixed manifest order, SHA-256 verification (pending + applied), one atomic D1 batch per unit, optimistic
// single-runner control (unit version PK + predecessor assertion in the same batch), fail-closed on drift.
import type { SqlDatabase, SqlStatement } from '../../ports/index.ts';
import { splitSqlStatements } from './sql-splitter.ts';

export interface MigrationFile { version: string; sql: string; expectedSha256: string }
export interface MigrationUnit { unit: string; files: MigrationFile[] }
export interface MigrationReport { applied: string[]; skipped: string[]; lostRace: string[] }

export class MigrationError extends Error {
  readonly code: string;
  constructor(code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.name = 'MigrationError';
    this.code = code;
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function tableExists(db: SqlDatabase, name: string): Promise<boolean> {
  return (await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name=?").bind(name).first('x')) !== null;
}

async function appliedVersions(db: SqlDatabase): Promise<string[]> {
  if (!(await tableExists(db, 'readiness_migrations'))) return [];
  return (await db.prepare('SELECT version FROM readiness_migrations ORDER BY rowid').all<{ version: string }>()).results.map(r => r.version);
}

async function recordedChecksums(db: SqlDatabase): Promise<Map<string, string>> {
  if (!(await tableExists(db, 'readiness_migration_checksums'))) return new Map();
  const rows = (await db.prepare('SELECT version, sha256 FROM readiness_migration_checksums').all<{ version: string; sha256: string }>()).results;
  return new Map(rows.map(r => [r.version, r.sha256]));
}

export async function runMigrations(db: SqlDatabase, manifest: MigrationUnit[], opts: { now?: () => number } = {}): Promise<MigrationReport> {
  const now = opts.now ?? (() => Date.now());
  for (const u of manifest) for (const f of u.files) {
    const actual = await sha256Hex(f.sql);
    if (actual !== f.expectedSha256) throw new MigrationError('CHECKSUM_MISMATCH', `${f.version} file=${actual.slice(0, 12)} expected=${f.expectedSha256.slice(0, 12)}`);
  }
  const order = manifest.flatMap(u => u.files.map(f => f.version));
  const applied = await appliedVersions(db);
  applied.forEach((v, i) => { if (v !== order[i]) throw new MigrationError('ORDER_DRIFT', `applied[${i}]=${v} expected=${order[i] ?? '<none>'}`); });
  const recorded = await recordedChecksums(db);
  for (const u of manifest) for (const f of u.files) {
    if (recorded.has(f.version) && recorded.get(f.version) !== f.expectedSha256) throw new MigrationError('APPLIED_CHECKSUM_DRIFT', f.version);
  }

  const report: MigrationReport = { applied: [], skipped: [], lostRace: [] };
  let previous: string | null = null;
  for (const u of manifest) {
    const versions = u.files.map(f => f.version);
    const done = versions.filter(v => applied.includes(v));
    if (done.length === versions.length) { report.skipped.push(u.unit); previous = versions.at(-1)!; continue; }
    if (done.length) throw new MigrationError('PARTIAL_UNIT', `${u.unit}: ${done.join(',')} applied without the rest`);

    const statements: SqlStatement[] = [];
    if (previous) {
      const op = `runner:${u.unit}`;
      statements.push(db.prepare("INSERT INTO transaction_assertions SELECT ?1,'predecessor_applied', CASE WHEN EXISTS(SELECT 1 FROM readiness_migrations WHERE version=?2) THEN 1 ELSE 0 END").bind(op, previous));
      statements.push(db.prepare('DELETE FROM transaction_assertions WHERE operation_id=?').bind(op));
    }
    for (const f of u.files) for (const s of splitSqlStatements(f.sql)) statements.push(db.prepare(s));
    try {
      await db.batch(statements);
      report.applied.push(u.unit);
    } catch (e) {
      const after = await appliedVersions(db);
      if (!versions.every(v => after.includes(v))) throw new MigrationError('UNIT_FAILED_ROLLED_BACK', `${u.unit}: ${String((e as Error).message).slice(0, 160)}`);
      report.lostRace.push(u.unit); // a concurrent runner applied the identical unit
    }
    previous = versions.at(-1)!;
  }

  if (await tableExists(db, 'readiness_migration_checksums')) {
    const rec = await recordedChecksums(db);
    const missing = manifest.flatMap(u => u.files).filter(f => !rec.has(f.version));
    if (missing.length) {
      await db.batch(missing.map(f => db.prepare('INSERT OR IGNORE INTO readiness_migration_checksums(version, sha256, applied_at) VALUES(?,?,?)').bind(f.version, f.expectedSha256, now())));
    }
  }
  return report;
}
