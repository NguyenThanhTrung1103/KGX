import test from 'node:test';
import assert from 'node:assert/strict';
import { unimplementedRoutes } from '../src/app.ts';
import { productionDeps } from '../src/worker.ts';

// D-1: no route may ship to release while it still answers NOT_IMPLEMENTED.
test('D-1: unimplementedRoutes lists every contract op + SSR route without a real handler', () => {
  const all = unimplementedRoutes({ logSink: { write: () => {} } });
  assert.equal(all.length, 44);
  assert.ok(all.includes('POST /api/v1/public/leads'));
  assert.ok(all.includes('GET /du-an/:slug'));
  const one = unimplementedRoutes({ logSink: { write: () => {} }, handlers: { submitLead: c => c.json({}) } });
  assert.equal(one.length, 43);
  assert.ok(!one.includes('POST /api/v1/public/leads'));
});

test('D-1: production composition still has 22 unimplemented routes after WP-03 auth + WP-04 public/admin CMS/SSR (release gate must stay closed)', () => {
  assert.equal(unimplementedRoutes(productionDeps).length, 22);
});
