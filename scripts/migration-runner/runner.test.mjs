// Sandbox migration runner tests on Miniflare D1 local (no Cloudflare). Not WP-02C acceptance evidence.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { splitSqlStatements } from '../../sandbox-lab/readiness/sql-splitter.mjs';
import { runMigrations, snapshot, restore, sha256 } from './runner.mjs';

const read = p => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const CANON = read('docs/contracts/schema.sqlite.sql');
const F = {
  m1: { version: 'M-next-readiness-001', sql: read('sandbox-lab/readiness/migrations/M-next-readiness-001.sql') },
  m1a: { version: 'M-next-readiness-001a-legacy-media-backfill', sql: read('sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill-r2.sql') },
  m2: { version: 'M-next-readiness-002-approved-profile', sql: read('sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql') },
  m3: { version: 'M-next-readiness-003-full-readiness', sql: read('sandbox-lab/readiness/migrations/proposed/M-next-readiness-003-full-readiness-r2.sql') }
};
const file = (f, sql = f.sql) => ({ version: f.version, sql, expectedSha256: sha256(f.sql) });
const MANIFEST = () => [
  { unit: 'U1-readiness-001+001a', files: [file(F.m1), file(F.m1a)] },
  { unit: 'U2-readiness-002', files: [file(F.m2)] },
  { unit: 'U3-readiness-003', files: [file(F.m3)] }
];

const NAMES = Array.from({ length: 30 }, (_, i) => `R${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: NAMES });
after(() => mf.dispose());
let next = 0;
const newDb = () => mf.getD1Database(NAMES[next++]);
const exec = (db, sql) => db.batch(splitSqlStatements(sql).map(s => db.prepare(s)));
const n = async (db, sql) => db.prepare(sql).first('n');
const versions = async db => (await db.prepare('SELECT version FROM readiness_migrations ORDER BY rowid').all()).results.map(r => r.version);

const LEGACY = `INSERT INTO projects VALUES('p1','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0);
INSERT INTO media_assets VALUES('m1','UPLOAD','k1',NULL,'a.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0);
INSERT INTO media_assets VALUES('m2','UPLOAD','k2',NULL,'b.jpg',NULL,NULL,NULL,NULL,NULL,'alt','READY',NULL,0,0,0);
INSERT INTO project_media VALUES('pm1','p1','m1','GALLERY',0,'alt');
INSERT INTO homepage_sections VALUES('hero',1,'{}',0,0);
INSERT INTO homepage_media_refs VALUES('hero','m2','/slides/0');`;
async function canonDb(populated = false) { const db = await newDb(); await exec(db, CANON); if (populated) await exec(db, LEGACY); return db; }

test('fresh DB: units applied in order, checksums + real timestamps recorded', async () => {
  const db = await canonDb();
  const r = await runMigrations(db, MANIFEST(), { now: () => 1234 });
  assert.deepEqual(r.applied, ['U1-readiness-001+001a', 'U2-readiness-002', 'U3-readiness-003']);
  assert.deepEqual(await versions(db), [F.m1.version, F.m1a.version, F.m2.version, F.m3.version]);
  assert.equal(await n(db, 'SELECT count(*) n FROM readiness_migration_checksums WHERE applied_at=1234'), 4);
});

test('re-run is a verified no-op', async () => {
  const db = await canonDb();
  await runMigrations(db, MANIFEST());
  const r = await runMigrations(db, MANIFEST());
  assert.deepEqual(r.applied, []);
  assert.equal(r.skipped.length, 3);
});

test('checksum mismatch of a pending file aborts before any write', async () => {
  const db = await canonDb();
  const m = MANIFEST(); m[1].files[0].sql += '\n-- tampered';
  await assert.rejects(runMigrations(db, m), /CHECKSUM_MISMATCH/);
  assert.equal(await n(db, "SELECT count(*) n FROM sqlite_master WHERE name='readiness_migrations'"), 0);
});

test('drift of an already-applied migration (recorded checksum differs) aborts', async () => {
  const db = await canonDb();
  await runMigrations(db, MANIFEST());
  const m = MANIFEST(); const edited = F.m2.sql + '\n-- edited after apply';
  m[1].files[0] = { version: F.m2.version, sql: edited, expectedSha256: sha256(edited) };
  await assert.rejects(runMigrations(db, m), /APPLIED_CHECKSUM_DRIFT/);
});

test('order drift (applied set not a prefix of manifest) aborts', async () => {
  const db = await canonDb();
  await runMigrations(db, MANIFEST());
  const m = MANIFEST(); [m[1], m[2]] = [m[2], m[1]];
  await assert.rejects(runMigrations(db, m), /ORDER_DRIFT/);
});

test('runner refuses a partially applied unit (e.g. M-001 recorded without M-001a)', async () => {
  const db = await canonDb();
  await runMigrations(db, MANIFEST().slice(0, 1));
  await exec(db, "DELETE FROM readiness_migrations WHERE version='M-next-readiness-001a-legacy-media-backfill'");
  await assert.rejects(runMigrations(db, MANIFEST()), /PARTIAL_UNIT|ORDER_DRIFT/);
});

test('concurrency: two runners racing on a fresh DB => each unit applied exactly once, both end consistent', async () => {
  const db = await canonDb();
  const results = await Promise.allSettled([runMigrations(db, MANIFEST()), runMigrations(db, MANIFEST())]);
  assert.ok(results.every(r => r.status === 'fulfilled'), JSON.stringify(results.map(r => r.reason?.message)));
  const v = await versions(db);
  assert.deepEqual(v, [F.m1.version, F.m1a.version, F.m2.version, F.m3.version]);
  assert.equal(await n(db, 'SELECT count(*) n FROM readiness_migration_checksums'), 4);
});

test('failure in the middle of a unit rolls back the whole unit; fixed re-run succeeds', async () => {
  const db = await canonDb(true);
  const m = MANIFEST();
  const broken = F.m1a.sql.replace('DELETE FROM transaction_assertions', "INSERT INTO transaction_assertions VALUES('boom','k',0);\nDELETE FROM transaction_assertions");
  m[0].files[1] = { version: F.m1a.version, sql: broken, expectedSha256: sha256(broken) };
  await assert.rejects(runMigrations(db, m), /UNIT_FAILED_ROLLED_BACK/);
  assert.equal(await n(db, "SELECT count(*) n FROM sqlite_master WHERE name IN ('readiness_migrations','asset_generations') OR (type='trigger' AND name LIKE 'project_media_%')"), 0);
  await exec(db, "UPDATE project_media SET sort_order=3 WHERE id='pm1'"); // app keeps working on old schema
  const r = await runMigrations(db, MANIFEST());
  assert.equal(r.applied.length, 3);
});

test('populated DB (H-1): canonical data preserved and legacy refs editable at every transition', async () => {
  const db = await canonDb(true);
  const before = await snapshot(db);
  await runMigrations(db, MANIFEST());
  const afterSnap = await snapshot(db);
  for (const t of ['projects', 'media_assets', 'project_media', 'homepage_sections', 'homepage_media_refs']) assert.deepEqual(afterSnap.data[t], before.data[t], t);
  await exec(db, "UPDATE project_media SET sort_order=1 WHERE id='pm1'");
  await exec(db, "UPDATE homepage_media_refs SET media_id='m1' WHERE slot_path='/slides/0'");
  await exec(db, "UPDATE asset_generations SET lifecycle='DELETING', delete_token='t' WHERE asset_id='m2'");
  await assert.rejects(exec(db, "UPDATE homepage_media_refs SET media_id='m2' WHERE slot_path='/slides/0'"), /MEDIA_REFERENCE_INVALID/);
  await assert.rejects(exec(db, "UPDATE asset_generations SET lifecycle='ACTIVE' WHERE asset_id='m2'"), /GENERATION_IMMUTABLE/);
  assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length, 0);
});

test('snapshot/restore rehearsal: restore into a fresh DB reproduces the exact pre-incident data', async () => {
  const db = await canonDb(true);
  await runMigrations(db, MANIFEST());
  const snap = await snapshot(db);
  await exec(db, "DELETE FROM project_media; DELETE FROM homepage_media_refs;"); // simulated incident
  // Restore into a fresh schema so the snapshot supplies the original immutable receipts.
  const fresh = await newDb();
  const schema = await db.prepare("SELECT tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND type IN ('table','index','trigger') ORDER BY rowid").all();
  const userSchema = schema.results.filter(row => snap.tables.includes(row.tbl_name));
  await fresh.batch(userSchema.map(row => fresh.prepare(row.sql)));
  await restore(fresh, snap);
  const restored = await snapshot(fresh);
  assert.equal(restored.digest, snap.digest);
  assert.equal((await runMigrations(fresh, MANIFEST())).skipped.length, 3);
});

test('restore refuses a tampered snapshot', async () => {
  const db = await canonDb(true);
  const snap = await snapshot(db);
  snap.data.projects[0].title = 'tampered';
  await assert.rejects(restore(await canonDb(), snap), /SNAPSHOT_TAMPERED/);
});
