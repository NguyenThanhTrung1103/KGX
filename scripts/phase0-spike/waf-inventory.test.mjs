import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryState } from './waf-inventory.mjs';

const complete = { zoneList: { complete: true }, zones: [{ domain: 'khonggianxanh79.io.vn', rateLimit: { state: 'READABLE' }, workerRoutes: { http: 200 } }], customDomains: { http: 200 } };
test('inventory never reports READABLE for empty zones or absent target domain', () => {
  assert.equal(inventoryState({ ...complete, zones: [] }), 'BLOCKED_PARTIAL');
  assert.equal(inventoryState({ ...complete, zones: [{ ...complete.zones[0], domain: 'other.invalid' }] }), 'BLOCKED_PARTIAL');
});
test('incomplete pagination, denied WAF or unreadable attachment inventory stay blocked', () => {
  assert.equal(inventoryState({ ...complete, zoneList: { complete: false } }), 'BLOCKED_PARTIAL');
  assert.equal(inventoryState({ ...complete, zones: [{ ...complete.zones[0], rateLimit: { state: 'BLOCKED' } }] }), 'BLOCKED_PARTIAL');
  assert.equal(inventoryState({ ...complete, customDomains: { http: 403 } }), 'BLOCKED_PARTIAL');
  assert.equal(inventoryState({ ...complete, zones: [{ ...complete.zones[0], workerRoutes: { http: 403 } }] }), 'BLOCKED_PARTIAL');
});
test('READABLE means inventory is readable, not WAF protection verified', () => {
  assert.equal(inventoryState(complete), 'READABLE');
});
