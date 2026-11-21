import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { AppError } from '../../core-ts/src/index.ts';

for (const [failure, status, code] of [
  [new Error('synthetic-sensitive-upstream-detail'), 500, 'INTERNAL_ERROR'],
  [new AppError('DATABASE_BUSY'), 503, 'DATABASE_BUSY']
] as const) {
  test(`resolver failure ${code}: safe no-store response, one log, no handler execution`, async () => {
    const logs: string[] = [];
    let called = false;
    const app = createApp({
      logSink: { write: l => logs.push(l) },
      principalResolver: { resolve: async () => { throw failure; } },
      handlers: { homepage: c => { called = true; return c.json({}); } }
    });
    const response = await app.request('/api/v1/public/homepage');
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const body = await response.json();
    assert.equal(body.error.code, code);
    assert.match(body.error.requestId, /^[0-9a-f-]{36}$/);
    assert.equal(called, false);
    assert.equal(logs.length, 1);
    assert.equal(JSON.parse(logs[0]!).code, code);
    assert.equal(JSON.parse(logs[0]!).requestId, body.error.requestId);
    assert.doesNotMatch(JSON.stringify(body) + logs.join(''), /synthetic-sensitive-upstream-detail/);
  });
}
