import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createApp, SSR_ROUTES } from '../src/app.ts';
import { OPERATIONS, OPENAPI_SHA256 } from '../src/generated/contract.ts';

const openapiRaw = fs.readFileSync(new URL('../../../docs/contracts/openapi.json', import.meta.url));
const openapi = JSON.parse(openapiRaw.toString('utf8'));
const toHono = (p: string) => p.replace(/\{([^}]+)\}/g, ':$1');
const app = createApp({ logSink: { write: () => {} } });

test('generated contract is in sync with docs/contracts/openapi.json (SHA-256)', () => {
  assert.equal(OPENAPI_SHA256, crypto.createHash('sha256').update(openapiRaw).digest('hex'));
  assert.equal(OPERATIONS.length, 39);
});

test('route inventory = exactly 39 OpenAPI operations + 5 SSR routes (DOD-L2-07 / CR-BW)', () => {
  const expected = new Set<string>();
  for (const [p, item] of Object.entries<Record<string, unknown>>(openapi.paths)) {
    for (const m of ['get', 'post', 'put', 'patch', 'delete']) if (item[m]) expected.add(`${m.toUpperCase()} ${toHono(p)}`);
  }
  for (const r of SSR_ROUTES) expected.add(`GET ${r}`);
  const actual = new Set(app.routes.filter(r => r.method !== 'ALL').map(r => `${r.method} ${r.path}`));
  assert.deepEqual([...actual].sort(), [...expected].sort());
  assert.equal(actual.size, 44);
  assert.deepEqual([...SSR_ROUTES].sort(), ['/', '/dich-vu', '/du-an/:slug', '/gioi-thieu', '/lien-he']);
});

test('no Estimator routes, no HTTP DELETE, no /lab/* and no /dich-vu/:slug', () => {
  for (const r of app.routes) {
    assert.doesNotMatch(r.path, /estimat|\/lab(\/|$)|\/dich-vu\/:/i);
    assert.notEqual(r.method, 'DELETE');
  }
});

test('forbidden routes return safe 404 NOT_FOUND envelope', async () => {
  for (const [method, url] of [
    ['GET', '/api/v1/public/estimator'],
    ['POST', '/api/v1/public/estimates'],
    ['DELETE', '/api/v1/admin/leads/11111111-1111-4111-8111-111111111111'],
    ['GET', '/lab/anything'],
    ['GET', '/dich-vu/thiet-ke']
  ] as const) {
    const res = await app.request(url, { method });
    assert.equal(res.status, 404, `${method} ${url}`);
    const body = await res.json() as { error: { code: string } };
    assert.equal(body.error.code, 'NOT_FOUND');
  }
});
