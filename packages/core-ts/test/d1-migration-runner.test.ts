// WP-02C PREPARATION (not acceptance): core-ts migration runner on Miniflare D1 local.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { runMigrations, sha256Hex, type MigrationUnit } from '../src/adapters/d1/migration-runner.ts';
import { splitSqlStatements } from '../src/adapters/d1/sql-splitter.ts';
import type { SqlDatabase } from '../src/ports/index.ts';

const read = (p: string) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const CANON = read('docs/contracts/schema.sqlite.sql');
interface PinnedUnit {
  unit: string;
  unitSha256: string;
  files: { version: string; path: string; expectedSha256: string }[];
}
const pins: { units: PinnedUnit[] } = JSON.parse(read('sandbox-lab/readiness/migrations/proposed/manifest-r2.json'));
async function manifest(): Promise<MigrationUnit[]> {
  return pins.units.map(unit => ({
    unit: unit.unit,
    files: unit.files.map(file => ({ version: file.version, expectedSha256: file.expectedSha256, sql: read(file.path) }))
  }));
}

const NAMES = Array.from({ length: 14 }, (_, i) => `M${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: NAMES });
after(() => mf.dispose());
let next = 0;
const exec = (d: SqlDatabase, sql: string) => d.batch(splitSqlStatements(sql).map(s => d.prepare(s)));
const LEGACY = `INSERT INTO projects VALUES('p1','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0);
INSERT INTO media_assets VALUES('m1','UPLOAD','k1',NULL,'a.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0);
INSERT INTO project_media VALUES('pm1','p1','m1','GALLERY',0,'alt');`;
async function db(populated = false): Promise<SqlDatabase> {
  const d = (await mf.getD1Database(NAMES[next++]!)) as unknown as SqlDatabase;
  await exec(d, CANON);
  if (populated) await exec(d, LEGACY);
  return d;
}
const versions = async (d: SqlDatabase) => (await d.prepare('SELECT version FROM readiness_migrations ORDER BY rowid').all<{ version: string }>()).results.map(r => r.version);

test('fresh DB: ordered units, checksums + real time recorded; re-run is a verified no-op', async () => {
  const d = await db(); const m = await manifest();
  assert.deepEqual((await runMigrations(d, m, { now: () => 42 })).applied, ['U1', 'U2', 'U3']);
  assert.deepEqual(await versions(d), m.flatMap(u => u.files.map(f => f.version)));
  assert.equal((await d.prepare('SELECT count(*) n FROM readiness_migration_checksums WHERE applied_at=42').first<{ n: number }>())?.n, 4);
  const again = await runMigrations(d, m);
  assert.deepEqual([again.applied, again.skipped.length], [[], 3]);
});

test('pending file checksum mismatch aborts before any write', async () => {
  const d = await db(); const m = await manifest();
  m[1]!.files[0]!.sql += '\n-- tampered';
  await assert.rejects(runMigrations(d, m), /CHECKSUM_MISMATCH/);
  assert.equal(await d.prepare("SELECT 1 x FROM sqlite_master WHERE name='readiness_migrations'").first('x'), null);
});

test('applied-checksum drift and order drift abort', async () => {
  const d = await db(); const m = await manifest();
  await runMigrations(d, m);
  const drift = await manifest(); const m2 = drift[1]!.files[0]!; const edited = m2.sql + '\n-- edited';
  drift[1]!.files[0] = { version: m2.version, sql: edited, expectedSha256: await sha256Hex(edited) };
  await assert.rejects(runMigrations(d, drift), /APPLIED_CHECKSUM_DRIFT/);
  const swapped = await manifest(); [swapped[1], swapped[2]] = [swapped[2]!, swapped[1]!];
  await assert.rejects(runMigrations(d, swapped), /ORDER_DRIFT/);
});

test('partially applied unit (M-001 without M-001a) is refused', async () => {
  const d = await db(); const m = await manifest();
  await runMigrations(d, m.slice(0, 1));
  await d.prepare("DELETE FROM readiness_migrations WHERE version='M-next-readiness-001a-legacy-media-backfill'").run();
  await assert.rejects(runMigrations(d, m), /PARTIAL_UNIT|ORDER_DRIFT/);
});

test('concurrent runners: each unit applied exactly once, both finish consistent', async () => {
  const d = await db(); const m = await manifest();
  const r = await Promise.allSettled([runMigrations(d, m), runMigrations(d, m)]);
  assert.ok(r.every(x => x.status === 'fulfilled'));
  assert.equal((await versions(d)).length, 4);
});

test('concurrent different manifests at one version can only acknowledge the SQL that actually committed', async () => {
  const database = await db();
  const original = await manifest();
  const changed = await manifest();
  const variant = changed[0]!.files[0]!;
  variant.sql += '\nCREATE TABLE variant_marker(id INTEGER PRIMARY KEY);';
  variant.expectedSha256 = await sha256Hex(variant.sql);

  // Let both runners observe the fresh DB before either starts its first D1 batch.
  let arrivals = 0;
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  const synchronized: SqlDatabase = {
    prepare: sql => database.prepare(sql),
    async batch(statements) {
      if (++arrivals === 2) release();
      await ready;
      return database.batch(statements);
    }
  };
  const outcomes = await Promise.allSettled([runMigrations(synchronized, original), runMigrations(synchronized, changed)]);
  const changedWon = await database.prepare("SELECT 1 FROM sqlite_master WHERE name='variant_marker'").first() !== null;
  const winner = outcomes[changedWon ? 1 : 0]!;
  const loser = outcomes[changedWon ? 0 : 1]!;
  assert.equal(winner.status, 'fulfilled');
  assert.equal(loser.status, 'rejected');
  assert.match(String(loser.reason), /APPLIED_CHECKSUM_DRIFT/);
  const stored = await database.prepare('SELECT sha256 FROM readiness_migration_checksums WHERE version=?').bind(variant.version).first('sha256');
  assert.equal(stored, changedWon ? variant.expectedSha256 : original[0]!.files[0]!.expectedSha256);
});

test('mid-unit failure rolls back the whole unit (no triggers left); fixed re-run succeeds; legacy data preserved', async () => {
  const d = await db(true); const m = await manifest();
  const m1a = m[0]!.files[1]!;
  const broken = m1a.sql.replace('DELETE FROM transaction_assertions', "INSERT INTO transaction_assertions VALUES('boom','k',0);\nDELETE FROM transaction_assertions");
  m[0]!.files[1] = { version: m1a.version, sql: broken, expectedSha256: await sha256Hex(broken) };
  await assert.rejects(runMigrations(d, m), /UNIT_FAILED_ROLLED_BACK/);
  assert.equal((await d.prepare("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name LIKE 'project_media_%'").first<{ n: number }>())?.n, 0);
  assert.equal(await d.prepare("SELECT name FROM sqlite_master WHERE name='readiness_migration_checksums'").first(), null);
  await d.prepare("UPDATE project_media SET sort_order=2 WHERE id='pm1'").run();
  assert.equal((await runMigrations(d, await manifest())).applied.length, 3);
  await d.prepare("UPDATE project_media SET sort_order=3 WHERE id='pm1'").run();
  assert.equal((await d.prepare("SELECT count(*) n FROM projects").first<{ n: number }>())?.n, 1);
});

test('an applied legacy unit without trustworthy receipts blocks all forward progress', async () => {
  const d = await db(true);
  const m = await manifest();
  await exec(d, 'CREATE TABLE readiness_migrations(version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  for (const file of m[0]!.files) {
    await d.prepare('INSERT INTO readiness_migrations VALUES(?,0)').bind(file.version).run();
  }
  await assert.rejects(runMigrations(d, m), /LEGACY_CHECKSUM_UNVERIFIED/);
  assert.deepEqual(await versions(d), m[0]!.files.map(f => f.version));
  assert.equal(await d.prepare("SELECT name FROM sqlite_master WHERE name='readiness_migration_checksums'").first(), null);
  assert.equal(await d.prepare("SELECT id FROM projects WHERE id='p1'").first('id'), 'p1');
});

test('legacy three-column checksums cannot attest a committed unit', async () => {
  const d = await db();
  const m = await manifest();
  await exec(d, 'CREATE TABLE readiness_migrations(version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL); CREATE TABLE readiness_migration_checksums(version TEXT PRIMARY KEY,sha256 TEXT NOT NULL,applied_at INTEGER NOT NULL);');
  for (const file of m[0]!.files) {
    await d.prepare('INSERT INTO readiness_migrations VALUES(?,0)').bind(file.version).run();
    await d.prepare('INSERT INTO readiness_migration_checksums VALUES(?,?,0)').bind(file.version, file.expectedSha256).run();
  }
  await assert.rejects(runMigrations(d, m), /LEGACY_CHECKSUM_UNVERIFIED/);
  assert.deepEqual(await versions(d), m[0]!.files.map(f => f.version));
});

test('U1 cannot be split into separately committed files', async () => {
  const d = await db();
  const [u1] = await manifest();
  const split = u1!.files.map((file, index) => ({ unit: 'part-' + index, files: [file] }));
  await assert.rejects(runMigrations(d, split), /ORDER_DRIFT|INVALID_MANIFEST|PARTIAL_UNIT/);
  assert.equal(await d.prepare("SELECT name FROM sqlite_master WHERE name='readiness_migrations'").first(), null);
});

test('receipt write failure rolls back both SQL files and the ledger', async () => {
  const d = await db(true);
  const m = await manifest();
  await assert.rejects(runMigrations(d, m, { now: () => -1 }), /UNIT_FAILED_ROLLED_BACK/);
  const created = await d.prepare("SELECT name FROM sqlite_master WHERE name IN ('readiness_migrations','readiness_migration_checksums','asset_generations')").all();
  assert.deepEqual(created.results, []);
  assert.equal(await d.prepare("SELECT id FROM project_media WHERE id='pm1'").first('id'), 'pm1');
});

test('lost acknowledgement after U1 leaves complete immutable receipts and can safely resume', async () => {
  const d = await db();
  const m = await manifest();
  const unit = m[0]!;
  const lostAcknowledgement: SqlDatabase = {
    prepare: sql => d.prepare(sql),
    async batch(statements) {
      await d.batch(statements);
      throw new Error('local acknowledgement lost');
    }
  };
  await runMigrations(lostAcknowledgement, [unit]);
  const receipts = (await d.prepare('SELECT version,sha256,unit_sha256 FROM readiness_migration_checksums ORDER BY rowid')
    .all<{ version: string; sha256: string; unit_sha256: string }>()).results;
  assert.deepEqual(receipts.map(r => [r.version, r.sha256]), unit.files.map(f => [f.version, f.expectedSha256]));
  assert.equal(receipts[0]!.unit_sha256, pins.units[0]!.unitSha256);
  assert.equal(receipts[0]!.unit_sha256, receipts[1]!.unit_sha256);
  await assert.rejects(d.prepare('UPDATE readiness_migration_checksums SET applied_at=1').run());
  await assert.rejects(d.prepare('DELETE FROM readiness_migration_checksums').run());
  await assert.rejects(d.prepare('INSERT OR REPLACE INTO readiness_migration_checksums(version,sha256,unit_sha256,applied_at) VALUES(?,?,?,1)')
    .bind(receipts[0]!.version, '0'.repeat(64), receipts[0]!.unit_sha256).run());
  await assert.rejects(d.prepare('INSERT INTO readiness_migration_checksums(version,sha256,unit_sha256,applied_at) VALUES(?,?,?,1) ON CONFLICT(version) DO UPDATE SET sha256=excluded.sha256')
    .bind(receipts[0]!.version, '0'.repeat(64), receipts[0]!.unit_sha256).run());
  assert.deepEqual((await runMigrations(d, m)).skipped, [unit.unit]);
  assert.deepEqual(await versions(d), m.flatMap(u => u.files.map(f => f.version)));
});
