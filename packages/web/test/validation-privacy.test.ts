import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';

test('unknown JSON property names are untrusted input and must not be echoed in error paths', async () => {
  const lines: string[] = [];
  const app = createApp({ logSink: { write: l => lines.push(l) } });
  const canary = 'synthetic-private-value@example.invalid';
  const res = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': '11111111-1111-4111-8111-111111111111' },
    body: JSON.stringify({ name: 'Synthetic', phone: '0912345678', [canary]: 'unused' })
  });
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.error.code, 'VALIDATION_FAILED');
  assert.ok(body.error.fieldErrors.some((f: { path: string }) => f.path === '/'));
  assert.ok(!JSON.stringify(body).includes(canary));
  assert.ok(!lines.join('').includes(canary));
});
