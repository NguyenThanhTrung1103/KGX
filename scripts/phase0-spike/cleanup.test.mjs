// Regression tests for the WP-00B cleanup incident (2026-11-20 run 3): expired token, 403/5xx, timeout,
// partial deletion and stale listing must NEVER yield CLEANUP_PASS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanupSpike } from './cleanup.mjs';

const NAME = 'kgx-spike-20261120082954';
const DB = '7476585b-c12c-421f-bd7c-f4196cac61ae';
const before = { scripts: ['kgx-architecture-studio', 'oops-la-bookstore'], d1: ['kgx-atelier-db', 'oopsla-db'] };
const ok = result => ({ status: 200, data: { success: true, result } });
const workersList = withSpike => ok([...before.scripts, ...(withSpike ? [NAME] : [])].map(id => ({ id })));
const d1List = withSpike => ok([...before.d1, ...(withSpike ? [NAME] : [])].map(name => ({ name })));

function fakeApi(handlers) {
  const calls = [];
  const api = async (route, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${route}`);
    for (const [re, fn] of handlers) if (re.test(`${init.method ?? 'GET'} ${route}`)) return fn(calls.length);
    throw new Error(`unexpected ${route}`);
  };
  return { api, calls };
}
const base = { accountPath: '/accounts/a', name: NAME, dbId: DB, created: { worker: true, d1: true }, before, refreshToken: async () => {}, sleep: async () => {} };

test('happy path => CLEANUP_PASS only with verified lists, names absent, pre-existing unchanged', async () => {
  const { api } = fakeApi([[/^DELETE /, () => ok(null)], [/workers\/scripts$/, () => workersList(false)], [/d1\/database\?/, () => d1List(false)]]);
  assert.equal((await cleanupSpike({ ...base, api })).status, 'CLEANUP_PASS');
});

test('expired token (401 on DELETE and list) => CLEANUP_UNVERIFIED, never PASS', async () => {
  const denied = () => ({ status: 401, data: { success: false, errors: [{ code: 10000 }] } });
  const { api } = fakeApi([[/./, denied]]);
  const r = await cleanupSpike({ ...base, api });
  assert.equal(r.status, 'CLEANUP_UNVERIFIED');
  assert.equal(r.verify.worker.absent, null);
});

test('token refresh failure is recorded and does not fake success', async () => {
  const { api } = fakeApi([[/./, () => ({ status: 403, data: { success: false } })]]);
  const r = await cleanupSpike({ ...base, api, refreshToken: async () => { throw new Error('refresh failed'); } });
  assert.equal(r.status, 'CLEANUP_UNVERIFIED');
  assert.match(r.tokenRefreshError, /refresh failed/);
});

test('API 5xx on list => CLEANUP_UNVERIFIED', async () => {
  const { api } = fakeApi([[/^DELETE /, () => ok(null)], [/workers\/scripts$/, () => ({ status: 503, data: null })], [/d1\/database\?/, () => d1List(false)]]);
  assert.equal((await cleanupSpike({ ...base, api })).status, 'CLEANUP_UNVERIFIED');
});

test('network timeout (fetch throws) => CLEANUP_UNVERIFIED', async () => {
  const api = async () => { const e = new Error('fetch failed'); e.cause = { code: 'UND_ERR_CONNECT_TIMEOUT' }; throw e; };
  const r = await cleanupSpike({ ...base, api });
  assert.equal(r.status, 'CLEANUP_UNVERIFIED');
  assert.equal(r.deletes.worker.status, 0);
});

test('partial deletion (D1 DELETE 500, D1 still listed) => CLEANUP_FAILED', async () => {
  const { api } = fakeApi([[/^DELETE .*workers/, () => ok(null)], [/^DELETE .*d1/, () => ({ status: 500, data: null })], [/workers\/scripts$/, () => workersList(false)], [/d1\/database\?/, () => d1List(true)]]);
  const r = await cleanupSpike({ ...base, api });
  assert.equal(r.status, 'CLEANUP_FAILED');
  assert.equal(r.deletes.d1.ok, false);
});

test('stale listing: DELETE 200 but resource still listed on every retry => CLEANUP_FAILED (DELETE alone is not proof)', async () => {
  const { api, calls } = fakeApi([[/^DELETE /, () => ok(null)], [/workers\/scripts$/, () => workersList(true)], [/d1\/database\?/, () => d1List(false)]]);
  const r = await cleanupSpike({ ...base, api, verifyAttempts: 3 });
  assert.equal(r.status, 'CLEANUP_FAILED');
  assert.equal(calls.filter(c => c.endsWith('/workers/scripts')).length, 3);
});

test('stale listing that converges on retry => CLEANUP_PASS', async () => {
  let n = 0;
  const { api } = fakeApi([[/^DELETE /, () => ok(null)], [/workers\/scripts$/, () => workersList(++n < 2)], [/d1\/database\?/, () => d1List(false)]]);
  assert.equal((await cleanupSpike({ ...base, api })).status, 'CLEANUP_PASS');
});

test('pre-existing resources changed => CLEANUP_FAILED', async () => {
  const { api } = fakeApi([[/^DELETE /, () => ok(null)], [/workers\/scripts$/, () => ok([{ id: 'kgx-architecture-studio' }])], [/d1\/database\?/, () => d1List(false)]]);
  assert.equal((await cleanupSpike({ ...base, api })).status, 'CLEANUP_FAILED');
});

test('refuses to clean up a non-spike name', async () => {
  await assert.rejects(cleanupSpike({ ...base, name: 'kgx-architecture-studio', api: async () => ok([]) }), /spike guard/);
});
