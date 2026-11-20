// The local rehearsal exercises the same migration runner as the D1 adapter.
import crypto from 'node:crypto';
import { MigrationError } from '../../packages/core-ts/src/adapters/d1/migration-runner.ts';
export { MigrationError, runMigrations } from '../../packages/core-ts/src/adapters/d1/migration-runner.ts';

export const sha256 = text => crypto.createHash('sha256').update(text).digest('hex');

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
