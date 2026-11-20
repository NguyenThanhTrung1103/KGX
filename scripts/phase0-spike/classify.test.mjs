// WP-00A RED tests: probe must fail closed to BLOCKED (never fake PASS) and stay read-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyResponse,
  assertReadOnlyRequest,
  evaluateC09,
  evaluateC07,
  CRON_ACCOUNT_CEILING,
  L2
} from './classify.mjs';

test('classifyResponse: 200 + success => AVAILABLE', () => {
  assert.equal(classifyResponse({ httpStatus: 200, data: { success: true, result: [] } }).state, 'AVAILABLE');
});

test('classifyResponse: R2 not enabled (403 / 10042) => BLOCKED, never AVAILABLE', () => {
  const r = classifyResponse({ httpStatus: 403, data: { success: false, errors: [{ code: 10042, message: 'enable R2' }] } });
  assert.equal(r.state, 'BLOCKED');
  assert.match(r.reason, /10042/);
});

test('classifyResponse: 200 with success=false => BLOCKED', () => {
  assert.equal(classifyResponse({ httpStatus: 200, data: { success: false, errors: [{ code: 1 }] } }).state, 'BLOCKED');
});

test('classifyResponse: network/timeout error => BLOCKED', () => {
  assert.equal(classifyResponse({ error: new Error('timeout') }).state, 'BLOCKED');
});

test('assertReadOnlyRequest: only GET on account/zone routes and GraphQL queries are allowed', () => {
  assert.doesNotThrow(() => assertReadOnlyRequest({ method: 'GET', route: '/accounts/abc/workers/scripts' }, 'abc'));
  assert.doesNotThrow(() => assertReadOnlyRequest({ method: 'GET', route: '/zones?account.id=abc' }, 'abc'));
  assert.doesNotThrow(() => assertReadOnlyRequest({ method: 'POST', route: '/graphql', query: 'query { viewer { zones { zoneTag } } }' }, 'abc'));
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.throws(() => assertReadOnlyRequest({ method: m, route: '/accounts/abc/workers/scripts/x' }, 'abc'), /read-only/i);
  }
  assert.throws(() => assertReadOnlyRequest({ method: 'POST', route: '/graphql', query: 'mutation { x }' }, 'abc'), /read-only/i);
  assert.throws(() => assertReadOnlyRequest({ method: 'GET', route: '/accounts/other/workers/scripts' }, 'abc'), /account/i);
});

test('evaluateC09: needs >= 4 free slots in the 5-trigger Free ceiling', () => {
  assert.equal(CRON_ACCOUNT_CEILING, 5);
  assert.equal(evaluateC09({ known: true, totalCrons: 0 }).status, 'PASS');
  assert.equal(evaluateC09({ known: true, totalCrons: 1 }).status, 'PASS');
  assert.equal(evaluateC09({ known: true, totalCrons: 2 }).status, 'FAIL');
  assert.equal(evaluateC09({ known: false, totalCrons: 0 }).status, 'BLOCKED');
});

test('evaluateC07: unavailable usage => BLOCKED; usage <= L2 => PASS; usage > L2 => FAIL', () => {
  assert.equal(evaluateC07(null).status, 'BLOCKED');
  assert.equal(evaluateC07({ workerRequests: null, d1RowsWritten: 10, d1RowsRead: 10 }).status, 'BLOCKED');
  assert.equal(evaluateC07({ workerRequests: 10, d1RowsWritten: 10, d1RowsRead: 10 }).status, 'PASS');
  assert.equal(evaluateC07({ workerRequests: 10, d1RowsWritten: L2.d1RowsWritten + 1, d1RowsRead: 10 }).status, 'FAIL');
});
