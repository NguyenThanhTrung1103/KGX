import type { SqlDatabase, SqlStatement } from '../../ports/index.ts';
import { splitSqlStatements } from './sql-splitter.ts';

export interface MigrationFile { version: string; sql: string; expectedSha256: string }
export interface MigrationUnit { unit: string; unitSha256?: string; files: MigrationFile[] }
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

// Only complete prefixes of the approved local unit layout can run. Labels are display names.
const readinessUnits = [
  ['M-next-readiness-001', 'M-next-readiness-001a-legacy-media-backfill'],
  ['M-next-readiness-002-approved-profile'],
  ['M-next-readiness-003-full-readiness']
] as const;

interface VerifiedUnit extends MigrationUnit {
  digest: string;
  end: number;
}

async function verifyManifest(manifest: MigrationUnit[]): Promise<VerifiedUnit[]> {
  // Copy the input before the first await; hash exactly the bytes later submitted to D1.
  const units = manifest.map(unit => ({ ...unit, files: unit.files.map(file => ({ ...file })) }));
  const verified: VerifiedUnit[] = [];
  let end = 0;
  for (const [index, unit] of units.entries()) {
    const expected = readinessUnits[index];
    if (!expected || unit.files.length !== expected.length || unit.files.some((file, i) => file.version !== expected[i])) {
      throw new MigrationError('ORDER_DRIFT', 'invalid migration unit layout');
    }
    for (const file of unit.files) {
      if (await sha256Hex(file.sql) !== file.expectedSha256) throw new MigrationError('CHECKSUM_MISMATCH', file.version);
    }
    const identity = unit.files.map(file => [file.version, file.expectedSha256]);
    const digest = await sha256Hex(JSON.stringify(identity));
    if (unit.unitSha256 !== undefined && unit.unitSha256 !== digest) throw new MigrationError('CHECKSUM_MISMATCH', unit.unit);
    end += unit.files.length;
    verified.push({ ...unit, end, digest });
  }
  return verified;
}

interface AppliedRow {
  version: string | null;
  sha256: string | null;
  unit_sha256: string | null;
}

async function readApplied(db: SqlDatabase): Promise<AppliedRow[]> {
  try {
    const tables = await db.prepare(
      "SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('readiness_migrations','readiness_migration_checksums')"
    ).first<number>('count(*)');
    if (tables === 0) return [];
    if (tables !== 2) throw new MigrationError('LEGACY_CHECKSUM_UNVERIFIED', 'incomplete ledger schema');
    const columns = await db.prepare('PRAGMA table_info(readiness_migration_checksums)').all<{ name: string }>();
    if (!columns.results.some(column => column.name === 'unit_sha256')) {
      throw new MigrationError('LEGACY_CHECKSUM_UNVERIFIED', 'missing atomic unit provenance');
    }
    // Both sides of the journal must come from the same SQLite snapshot, even during another commit.
    return (await db.prepare(
      'SELECT m.version, c.sha256, c.unit_sha256 FROM readiness_migrations m ' +
      'FULL OUTER JOIN readiness_migration_checksums c ON m.version=c.version ORDER BY m.rowid'
    ).all<AppliedRow>()).results;
  } catch (error) {
    if (error instanceof MigrationError) throw error;
    throw new MigrationError('MIGRATION_STATE_UNAVAILABLE', 'cannot verify journal');
  }
}

function verifyApplied(rows: AppliedRow[], units: VerifiedUnit[]): number {
  let index = 0;
  for (const unit of units) {
    if (index === rows.length) break;
    if (rows.length < unit.end) throw new MigrationError('PARTIAL_UNIT', unit.unit);
    for (const file of unit.files) {
      const row = rows[index++]!;
      if (row.version !== file.version) throw new MigrationError('ORDER_DRIFT', 'unexpected version or orphan receipt');
      if (!row.sha256 || !row.unit_sha256) throw new MigrationError('LEGACY_CHECKSUM_UNVERIFIED', file.version);
      if (row.sha256 !== file.expectedSha256 || row.unit_sha256 !== unit.digest) {
        throw new MigrationError('APPLIED_CHECKSUM_DRIFT', file.version);
      }
    }
  }
  if (index !== rows.length) throw new MigrationError('ORDER_DRIFT', 'journal exceeds manifest');
  return rows.length;
}

export async function runMigrations(db: SqlDatabase, manifest: MigrationUnit[], opts: { now?: () => number } = {}): Promise<MigrationReport> {
  const units = await verifyManifest(manifest);
  const applied = verifyApplied(await readApplied(db), units);
  const report: MigrationReport = { applied: [], skipped: [], lostRace: [] };
  const expectedVersions: string[] = [];
  for (const unit of units) {
    expectedVersions.push(...unit.files.map(file => file.version));
    if (unit.end <= applied) {
      report.skipped.push(unit.unit);
      continue;
    }

    const statements: SqlStatement[] = [];
    for (const file of unit.files) {
      for (const sql of splitSqlStatements(file.sql)) statements.push(db.prepare(sql));
    }
    // Assert the exact post-unit version prefix inside the transaction before issuing its receipts.
    const assertion = 'migration:' + unit.end;
    statements.push(db.prepare(
      "INSERT INTO transaction_assertions SELECT ?, 'migration_order', " +
      "(SELECT json_group_array(version) FROM (SELECT version FROM readiness_migrations ORDER BY rowid)) = ?"
    ).bind(assertion, JSON.stringify(expectedVersions)));
    statements.push(db.prepare("DELETE FROM transaction_assertions WHERE operation_id=? AND assertion_key='migration_order'").bind(assertion));
    const timestamp = (opts.now ?? Date.now)();
    for (const file of unit.files) {
      statements.push(db.prepare(
        'INSERT INTO readiness_migration_checksums(version, sha256, unit_sha256, applied_at) VALUES(?,?,?,?)'
      ).bind(file.version, file.expectedSha256, unit.digest, timestamp));
    }

    try {
      await db.batch(statements);
      report.applied.push(unit.unit);
    } catch {
      // A competing commit or a lost acknowledgement is successful only when its durable evidence matches.
      const committed = verifyApplied(await readApplied(db), units);
      if (committed < unit.end) throw new MigrationError('UNIT_FAILED_ROLLED_BACK', unit.unit);
      report.lostRace.push(unit.unit);
    }
  }
  return report;
}
