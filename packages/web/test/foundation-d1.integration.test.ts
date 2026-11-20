// Local boundary harness only. Injected handlers are synthetic, never production composition.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp, unimplementedRoutes } from '../src/app.ts';
import { productionDeps } from '../src/worker.ts';
import { runAtomic } from '../../core-ts/src/adapters/d1/batch-runner.ts';
import { splitSqlStatements } from '../../core-ts/src/adapters/d1/sql-splitter.ts';
import type { SqlDatabase } from '../../core-ts/src/ports/index.ts';

const schema = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const fixture = { bucket: 'synthetic-integration', window: 0, counter: 1, expires: 60000 };

async function withDatabase(run: (db: SqlDatabase) => Promise<void>) {
  const mf = new Miniflare({ modules: true, script: 'export default {fetch(){return new Response("local")}}', d1Databases: ['DB'] });
  try {
    const db = await mf.getD1Database('DB') as unknown as SqlDatabase;
    await db.batch(splitSqlStatements(schema).map(sql => db.prepare(sql)));
    await db.prepare('INSERT INTO rate_limit_windows VALUES(?,?,?,?)').bind(fixture.bucket, fixture.window, fixture.counter, fixture.expires).run();
    await run(db);
  } finally { await mf.dispose(); }
}

test('local Hono→D1 fault injection rolls back earlier writes and emits only safe diagnostic code', async () => {
  await withDatabase(async db => {
    const logs: string[] = [];
    const app = createApp({ logSink: { write: l => logs.push(l) }, handlers: {
      categories: async c => {
        await runAtomic(db, 'synthetic-integration', { assertions: [], statements: [
          db.prepare('UPDATE rate_limit_windows SET counter=2 WHERE bucket_key=?').bind(fixture.bucket),
          db.prepare('UPDATE rate_limit_windows SET counter=-1 WHERE bucket_key=?').bind(fixture.bucket)
        ] });
        return c.json({ items: [], nextCursor: null });
      }
    } });
    const response = await app.request('/api/v1/public/categories');
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.error.code, 'INTERNAL_ERROR');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(await db.prepare('SELECT counter FROM rate_limit_windows').first('counter'), 1);
    assert.equal(logs.length, 1);
    assert.equal(JSON.parse(logs[0]!).code, 'DB_CHECK');
    assert.doesNotMatch(JSON.stringify(body) + logs.join(''), /rate_limit_windows|CHECK constraint|UPDATE|synthetic-integration/);
  });
});

test('local Hono→D1 failed in-batch assertion returns 409 and leaves fixture unchanged', async () => {
  await withDatabase(async db => {
    const app = createApp({ logSink: { write: () => {} }, handlers: {
      categories: async c => {
        await runAtomic(db, 'synthetic-conflict', {
          assertions: [{ key: 'counter', sql: 'EXISTS(SELECT 1 FROM rate_limit_windows WHERE bucket_key=? AND counter=0)', binds: [fixture.bucket], onFail: 'REVISION_CONFLICT' }],
          statements: [db.prepare('UPDATE rate_limit_windows SET counter=2 WHERE bucket_key=?').bind(fixture.bucket)]
        });
        return c.json({ items: [], nextCursor: null });
      }
    } });
    const response = await app.request('/api/v1/public/categories');
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'REVISION_CONFLICT');
    assert.equal(await db.prepare('SELECT counter FROM rate_limit_windows').first('counter'), 1);
    assert.equal(await db.prepare('SELECT COUNT(*) n FROM transaction_assertions').first('n'), 0);
  });
});

test('local fixtures cannot satisfy production handler acceptance', () => {
  assert.equal(unimplementedRoutes(productionDeps).length, 36);
});
