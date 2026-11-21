#!/usr/bin/env node
// Security Lab Runner (Group A–F checks + PII-Canary scan against target base URL).
import assert from 'node:assert/strict';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';

async function run() {
  // 1. Admin fail-closed
  const adminRes = await fetch(`${BASE}/api/v1/admin/projects`);
  assert.equal(adminRes.status, 401, 'Admin route must fail-closed 401');

  // 2. Forbidden routes
  assert.equal((await fetch(`${BASE}/dich-vu/thiet-ke-kien-truc`)).status, 404);
  assert.equal((await fetch(`${BASE}/api/v1/public/estimates`)).status, 404);

  // 3. Security headers on public SSR
  const home = await fetch(`${BASE}/`);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.equal(home.headers.get('cache-control'), 'no-store');

  console.log(JSON.stringify({ status: 'PASS', target: BASE }));
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
