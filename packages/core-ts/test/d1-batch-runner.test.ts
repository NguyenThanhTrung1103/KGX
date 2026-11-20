// WP-02C PREPARATION (not acceptance): D1 atomic batch runner with transaction_assertions + expectedRevision.
// Runs on Miniflare D1 local only.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { AppError, InfrastructureError } from '../src/index.ts';
import { runAtomic, revisionMatches } from '../src/adapters/d1/batch-runner.ts';
import type { SqlDatabase } from '../src/ports/index.ts';

const CANON = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const NAMES = Array.from({ length: 10 }, (_, i) => `B${i}`);
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: NAMES });
after(() => mf.dispose());
let next = 0;

function split(sql: string): string[] {
  const noComments = sql.replace(/--[^\n]*/g, '');
  const triggers = noComments.match(/CREATE TRIGGER[\s\S]*?END;/g) ?? [];
  const rest = triggers.reduce((s, t) => s.replace(t, ''), noComments);
  return [...rest.split(';').map(s => s.trim()).filter(Boolean), ...triggers];
}
async function db(): Promise<SqlDatabase> {
  const d = (await mf.getD1Database(NAMES[next++]!)) as unknown as SqlDatabase;
  await d.batch(split(CANON).map(s => d.prepare(s)));
  await d.prepare("INSERT INTO projects VALUES('p1','P-1','du-an-1','T',NULL,NULL,NULL,NULL,NULL,'s','[]',NULL,NULL,NULL,NULL,'DRAFT',NULL,0,0,0)").run();
  return d;
}
const title = async (d: SqlDatabase) => (await d.prepare("SELECT title, revision FROM projects WHERE id='p1'").first()) as { title: string; revision: number };
const update = (d: SqlDatabase, t: string, expected: number) =>
  runAtomic(d, `op-${t}`, {
    assertions: [revisionMatches('projects', 'p1', expected)],
    statements: [d.prepare("UPDATE projects SET title=?, revision=revision+1 WHERE id='p1'").bind(t)]
  });

test('valid expectedRevision commits statements and leaves no assertion rows', async () => {
  const d = await db();
  await update(d, 'A', 0);
  assert.deepEqual(await title(d), { title: 'A', revision: 1 });
  assert.equal((await d.prepare('SELECT count(*) n FROM transaction_assertions').first()) ?.n, 0);
});

test('stale expectedRevision => AppError REVISION_CONFLICT (409) and nothing written', async () => {
  const d = await db();
  await update(d, 'A', 0);
  await assert.rejects(update(d, 'B', 0), (e: unknown) => e instanceof AppError && e.code === 'REVISION_CONFLICT' && e.status === 409);
  assert.deepEqual(await title(d), { title: 'A', revision: 1 });
});

test('two tabs editing the same project concurrently => exactly one wins, the other gets 409', async () => {
  const d = await db();
  const r = await Promise.allSettled([update(d, 'tab1', 0), update(d, 'tab2', 0)]);
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  const rejected = r.find(x => x.status === 'rejected') as PromiseRejectedResult;
  assert.equal((rejected.reason as AppError).code, 'REVISION_CONFLICT');
  assert.equal((await title(d)).revision, 1);
});

test('custom assertion maps to its own safe code; first failing assertion is reported', async () => {
  const d = await db();
  await assert.rejects(
    runAtomic(d, 'op-x', {
      assertions: [
        revisionMatches('projects', 'p1', 0),
        { key: 'slug_free', sql: "NOT EXISTS(SELECT 1 FROM projects WHERE slug='du-an-1')", binds: [], onFail: 'DUPLICATE_PROJECT_SLUG' }
      ],
      statements: [d.prepare("UPDATE projects SET slug='du-an-1' WHERE id='p1'")]
    }),
    (e: unknown) => e instanceof AppError && e.code === 'DUPLICATE_PROJECT_SLUG'
  );
});

test('non-assertion DB failure (FK) rolls back the whole batch and is not disguised as a business error', async () => {
  const d = await db();
  await assert.rejects(
    runAtomic(d, 'op-fk', {
      assertions: [revisionMatches('projects', 'p1', 0)],
      statements: [
        d.prepare("UPDATE projects SET title='X', revision=revision+1 WHERE id='p1'"),
        d.prepare("INSERT INTO project_media VALUES('pm','p1','missing-media','GALLERY',0,'a')")
      ]
    }),
    (e: unknown) => e instanceof InfrastructureError && e.diagnosticCode === 'DB_FOREIGN_KEY' && !/project_media|INSERT/.test(e.message)
  );
  assert.deepEqual(await title(d), { title: 'T', revision: 0 });
});

test('identifier allowlist: revisionMatches refuses unknown tables (no dynamic SQL identifiers)', () => {
  assert.throws(() => revisionMatches('projects; DROP TABLE leads' as never, 'p1', 0), /not allowed/);
});
