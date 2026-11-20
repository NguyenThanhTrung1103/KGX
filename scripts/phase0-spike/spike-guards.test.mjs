// WP-00B guard/evaluation tests: never touch non-spike resources, never create without Free evidence,
// never PASS without telemetry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assertSpikeName, freePlanGate, evaluateCpu, evaluateC03, CPU_LIMIT_US } from './classify.mjs';

test('assertSpikeName refuses existing production resources', () => {
  for (const bad of ['kgx-architecture-studio', 'kgx-atelier-db', 'oopsla-db', 'kgx-spike-', 'kgx-spike-abc', 'x-kgx-spike-20261120']) {
    assert.throws(() => assertSpikeName(bad), /spike guard/);
  }
  assert.equal(assertSpikeName('kgx-spike-20261120151500'), 'kgx-spike-20261120151500');
});

test('freePlanGate blocks creation without Owner Free-plan evidence', () => {
  assert.equal(freePlanGate({}).ok, false);
  assert.equal(freePlanGate({ evidencePath: 'x.png', evidenceExists: false }).ok, false);
  assert.equal(freePlanGate({ evidencePath: 'x.png', evidenceExists: true }).ok, true);
});

test('evaluateCpu: missing telemetry or too few samples => NOT_TESTED; p99 vs 10ms', () => {
  assert.equal(evaluateCpu(null, 10).status, 'NOT_TESTED');
  assert.equal(evaluateCpu({ requests: 3, cpuTimeP99: 100 }, 10).status, 'NOT_TESTED');
  assert.equal(evaluateCpu({ requests: 30, cpuTimeP99: CPU_LIMIT_US }, 10).status, 'PASS');
  assert.equal(evaluateCpu({ requests: 30, cpuTimeP99: CPU_LIMIT_US + 1 }, 10).status, 'FAIL');
});

test('evaluateC03: projection vs alert 35.000 and cap 50.000', () => {
  assert.equal(evaluateC03(undefined, 70000).status, 'NOT_TESTED');
  assert.deepEqual([evaluateC03(0.5, 60000).status, evaluateC03(0.5, 60000).alert], ['PASS', false]);
  assert.deepEqual([evaluateC03(0.6, 70000).status, evaluateC03(0.6, 70000).alert], ['PASS', true]);
  assert.equal(evaluateC03(1, 70000).status, 'FAIL');
});

import { verifyAbsent } from './classify.mjs';

test('verifyAbsent is fail-closed: 401/expired token or success=false is never "absent"', () => {
  const n = 'kgx-spike-20261120082954';
  assert.deepEqual(verifyAbsent({ status: 401, data: { success: false, errors: [{ code: 10000 }] } }, n).absent, null);
  assert.equal(verifyAbsent({ status: 401, data: null }, n).verified, false);
  assert.equal(verifyAbsent(undefined, n).verified, false);
  assert.equal(verifyAbsent({ status: 200, data: { success: true, result: [{ id: n }] } }, n).absent, false);
  assert.equal(verifyAbsent({ status: 200, data: { success: true, result: [{ name: 'kgx-atelier-db' }] } }, n).absent, true);
});
