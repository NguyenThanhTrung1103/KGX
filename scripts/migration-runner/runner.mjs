// SANDBOX migration runner (preparation for WP-02C; NOT WP-02C, NOT applied to any real D1).
// Works on any D1-compatible binding (Miniflare locally). Guarantees:
//  - fixed order (manifest units), checksum verification before apply and for already-applied units,
//  - one atomic D1 batch per unit (a unit may hold several files, e.g. M-001 + M-001a),
//  - optimistic single-runner control: the unit's own version row (PK) and a predecessor assertion are written
//    inside the same batch, so a racing runner's batch aborts and nothing is applied twice,
//  - fail-closed: unknown applied versions, gaps or checksum drift abort before any write.
import crypto from 'node:crypto';
import { splitSqlStatements } from '../../sandbox-lab/readiness/sql-splitter.mjs';

export const sha256 = text => crypto.createHash('sha256').update(text).digest('hex');

export class MigrationError extends Error {
  constructor(code, detail) {
    super(`${code}: ${detail}`);
    this.code = code;
  }
}

async function tableExists(db, name) {
  return Boolean(await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name=?").bind(name).first('x'));
}

async function appliedVersions(db) {
  if (!(await tableExists(db, 'readiness_migrations'))) return [];
  return (await db.prepare('SELECT version FROM readiness_migrations ORDER BY rowid').all()).results.map(r => r.version);
}

async function recordedChecksums(db) {
  if (!(await tableExists(db, 'readiness_migration_checksums'))) return new Map();
  return new Map((await db.prepare('SELECT version, sha256 FROM readiness_migration_checksums').all()).results.map(r => [r.version, r.sha256]));
}

/**
 * @param db       D1Database-like binding
 * @param manifest [{ unit: string, files: [{ version, sql, expectedSha256 }] }] in apply order
 * @param opts     { now: () => number }
 */
export async function runMigrations(db, manifest, { now = () => Date.now() } = {}) {
  // 1. Static checksum gate (before any DB access that writes).
  for (const unit of manifest) {
    for (const f of unit.files) {
      const actual = sha256(f.sql);
      if (actual !== f.expectedSha256) throw new MigrationError('CHECKSUM_MISMATCH', `${f.version} file=${actual.slice(0, 12)} expected=${f.expectedSha256.slice(0, 12)}`);
    }
  }
  const allVersions = manifest.flatMap(u => u.files.map(f => f.version));

  // 2. State gate: applied versions must be a prefix of the manifest order, with matching recorded checksums.
  const applied = await appliedVersions(db);
  for (let i = 0; i < applied.length; i++) {
    if (applied[i] !== allVersions[i]) throw new MigrationError('ORDER_DRIFT', `applied[${i}]=${applied[i]} expected=${allVersions[i] ?? '<none>'}`);
  }
  const recorded = await recordedChecksums(db);
  for (const unit of manifest) for (const f of unit.files) {
    if (recorded.has(f.version) && recorded.get(f.version) !== f.expectedSha256) throw new MigrationError('APPLIED_CHECKSUM_DRIFT', f.version);
  }

  // 3. Apply each pending unit as ONE atomic batch.
  const report = { applied: [], skipped: [], lostRace: [] };
  let previous = null;
  for (const unit of manifest) {
    const versions = unit.files.map(f => f.version);
    const done = versions.filter(v => applied.includes(v));
    if (done.length === versions.length) { report.skipped.push(unit.unit); previous = versions.at(-1); continue; }
    if (done.length) throw new MigrationError('PARTIAL_UNIT', `${unit.unit}: ${done.join(',')} applied without the rest`);

    const statements = [];
    if (previous) {
      // Predecessor assertion inside the batch: protects order even if two runners interleave.
      statements.push(db.prepare(`INSERT INTO transaction_assertions SELECT ?1,'predecessor_applied', CASE WHEN EXISTS(SELECT 1 FROM readiness_migrations WHERE version=?2) THEN 1 ELSE 0 END`).bind(`runner:${unit.unit}`, previous));
      statements.push(db.prepare('DELETE FROM transaction_assertions WHERE operation_id=?').bind(`runner:${unit.unit}`));
    }
    for (const f of unit.files) for (const s of splitSqlStatements(f.sql)) statements.push(db.prepare(s));
    try {
      await db.batch(statements);
    } catch (e) {
      // Another runner may have applied this unit concurrently: re-read and accept only an identical outcome.
      const after = await appliedVersions(db);
      if (versions.every(v => after.includes(v))) { report.lostRace.push(unit.unit); previous = versions.at(-1); continue; }
      throw new MigrationError('UNIT_FAILED_ROLLED_BACK', `${unit.unit}: ${String(e.message).slice(0, 160)}`);
    }
    report.applied.push(unit.unit);
    previous = versions.at(-1);
  }

  // 4. Record real timestamps + checksums once the checksum table exists (created by M-003).
  if (await tableExists(db, 'readiness_migration_checksums')) {
    const rec = await recordedChecksums(db);
    const missing = manifest.flatMap(u => u.files).filter(f => !rec.has(f.version));
    if (missing.length) {
      await db.batch(missing.map(f => db.prepare('INSERT OR IGNORE INTO readiness_migration_checksums(version, sha256, applied_at) VALUES(?,?,?)').bind(f.version, f.expectedSha256, now())));
    }
  }
  return report;
}

// ---------------- snapshot / restore rehearsal (local stand-in for `wrangler d1 export` / Time Travel) ----------------
const SYSTEM = /^(sqlite_|_cf_|d1_)/;

export async function snapshot(db) {
  const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()).results.map(r => r.name).filter(n => !SYSTEM.test(n));
  const data = {};
  for (const t of tables) data[t] = (await db.prepare(`SELECT * FROM "${t}" ORDER BY rowid`).all()).results;
  const digest = sha256(JSON.stringify(data));
  return { takenAt: new Date().toISOString(), tables, data, digest };
}

/** Restores rows into a database that already has the target schema (fresh DB + same migrations). */
export async function restore(db, snap) {
  if (sha256(JSON.stringify(snap.data)) !== snap.digest) throw new MigrationError('SNAPSHOT_TAMPERED', 'digest mismatch');
  const statements = [db.prepare('PRAGMA defer_foreign_keys = ON')];
  for (const t of snap.tables) {
    for (const row of snap.data[t]) {
      const cols = Object.keys(row);
      statements.push(db.prepare(`INSERT INTO "${t}"(${cols.map(c => `"${c}"`).join(',')}) VALUES(${cols.map(() => '?').join(',')})`).bind(...cols.map(c => row[c])));
    }
  }
  await db.batch(statements);
}
