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
const SRC = {
  m1: ['M-next-readiness-001', read('sandbox-lab/readiness/migrations/M-next-readiness-001.sql')],
  m1a: ['M-next-readiness-001a-legacy-media-backfill', read('sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill.sql')],
  m2: ['M-next-readiness-002-approved-profile', read('sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql')],
  m3: ['M-next-readiness-003-full-readiness', read('sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql')]
} as const;

async function manifest(): Promise<MigrationUnit[]> {
  const f = async (k: keyof typeof SRC) => ({ version: SRC[k][0], sql: SRC[k][1], expectedSha256: await sha256Hex(SRC[k][1]) });
  return [
    { unit: 'U1', files: [await f('m1'), await f('m1a')] },
    { unit: 'U2', files: [await f('m2')] },
    { unit: 'U3', files: [await f('m3')] }
  ];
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
  const drift = await manifest(); const edited = SRC.m2[1] + '\n-- edited';
  drift[1]!.files[0] = { version: SRC.m2[0], sql: edited, expectedSha256: await sha256Hex(edited) };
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

test('mid-unit failure rolls back the whole unit (no triggers left); fixed re-run succeeds; legacy data preserved', async () => {
  const d = await db(true); const m = await manifest();
  const broken = SRC.m1a[1].replace('DELETE FROM transaction_assertions', "INSERT INTO transaction_assertions VALUES('boom','k',0);\nDELETE FROM transaction_assertions");
  m[0]!.files[1] = { version: SRC.m1a[0], sql: broken, expectedSha256: await sha256Hex(broken) };
  await assert.rejects(runMigrations(d, m), /UNIT_FAILED_ROLLED_BACK/);
  assert.equal((await d.prepare("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name LIKE 'project_media_%'").first<{ n: number }>())?.n, 0);
  await d.prepare("UPDATE project_media SET sort_order=2 WHERE id='pm1'").run();
  assert.equal((await runMigrations(d, await manifest())).applied.length, 3);
  await d.prepare("UPDATE project_media SET sort_order=3 WHERE id='pm1'").run();
  assert.equal((await d.prepare("SELECT count(*) n FROM projects").first<{ n: number }>())?.n, 1);
});
