// Analysis regressions against unchanged P12; not a production limiter or WAF simulation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';

test('a 10-second bucket alone does not imply a rolling 60/min contract', () => {
  const trace = [9999, 10000, 20000, 30000, 40000, 50000, 60000].flatMap(t => Array(10).fill(t));
  const buckets = new Map();
  for (const t of trace) { const k = Math.floor(t / 10000); buckets.set(k, (buckets.get(k) ?? 0) + 1); }
  assert.ok([...buckets.values()].every(n => n <= 10));
  assert.equal(trace.filter(t => t > 0 && t <= 60000).length, 70);
  // Fixed-minute and 10s windows aligned to the same epoch can imply 60 in that fixed minute.
  // Neither that alignment nor global exact WAF counters is proven by live evidence.
});

test('one shared 10/10s bucket can block legitimate media while a higher threshold weakens content burst', () => {
  const fixture = { contentRequests: 1, mediaRequests: 12, threshold: 10 };
  assert.ok(fixture.contentRequests + fixture.mediaRequests > fixture.threshold);
  const permissiveThreshold = 20;
  assert.ok(11 <= permissiveThreshold && 11 > 10);
});

test('the measured indexed-insert envelope exceeds the unchanged KGX cap even with one window', () => {
  const tdd = fs.readFileSync(new URL('../../docs/TDD.md', import.meta.url), 'utf8');
  assert.match(tdd, /public read60\/min và10\/10s/);
  assert.match(tdd, /Lead3\/10min và10\/day/);
  assert.ok(70000 * 2 > 50000);
  assert.equal(70000 * 2 * 2, 280000);
  assert.equal(Math.floor(35000 / 4), 8750);
  // 8,750 assumes all 35k warning budget is available: business/background writes reduce it.
});

test('local D1 canonical rate table exposes actual insert and repeated-update row costs', async () => {
  const mf = new Miniflare({ modules: true, script: 'export default {fetch(){return new Response("local")}}', d1Databases: ['DB'] });
  try {
    const db = await mf.getD1Database('DB');
    const schema = fs.readFileSync(new URL('../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
    const table = schema.match(/CREATE TABLE rate_limit_windows \([\s\S]*?\n\);/)[0];
    await db.prepare(table).run();
    const sql = 'INSERT INTO rate_limit_windows VALUES(?1,0,1,60000) ON CONFLICT(bucket_key,window_start) DO UPDATE SET counter=counter+1';
    const fresh = await db.prepare(sql).bind('synthetic-a').run();
    const repeat = await db.prepare(sql).bind('synthetic-a').run();
    const deniedAttempt = await db.prepare(sql).bind('synthetic-a').run();
    assert.ok(fresh.meta.rows_written >= 1);
    assert.ok(repeat.meta.rows_written >= 1);
    assert.ok(deniedAttempt.meta.rows_written >= 1);
    assert.equal(await db.prepare('SELECT counter FROM rate_limit_windows').first('counter'), 3);
    console.log('LOCAL_D1_ROWS', JSON.stringify({ fresh: fresh.meta.rows_written, repeat: repeat.meta.rows_written, attemptBeforeRejection: deniedAttempt.meta.rows_written }));
  } finally { await mf.dispose(); }
});
