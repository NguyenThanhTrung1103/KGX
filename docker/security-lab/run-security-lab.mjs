#!/usr/bin/env node
// Security Lab & UAT Smoke Runner against target workerd URL inside isolated Docker network.
import assert from 'node:assert/strict';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';

async function run() {
  // 1. Admin fail-closed & CSRF/Auth gates
  const adminRes = await fetch(`${BASE}/api/v1/admin/projects`);
  assert.equal(adminRes.status, 401, 'Admin route must fail-closed 401');
  const csrfUnauth = await fetch(`${BASE}/api/v1/auth/csrf`);
  assert.equal(csrfUnauth.status, 401, 'CSRF endpoint must fail-closed 401 without Access JWT');

  // 2. Forbidden routes & Estimator deferred (OD-01=C)
  const labGetHdr = { headers: { 'CF-Connecting-IP': '203.0.113.55' } };
  assert.equal((await fetch(`${BASE}/dich-vu/thiet-ke-kien-truc`, labGetHdr)).status, 404);
  assert.equal((await fetch(`${BASE}/api/v1/public/estimates`, labGetHdr)).status, 404);

  // 3. All 5 Public SSR routes + SEO + /admin/login + /admin
  const listRes = await fetch(`${BASE}/api/v1/public/projects?limit=1`, labGetHdr);
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  const sampleSlug = listJson?.items?.[0]?.slug ?? 'biet-thu-lab';
  for (const route of ['/', '/gioi-thieu', '/dich-vu', '/lien-he', `/du-an/${sampleSlug}`, '/robots.txt', '/sitemap.xml', '/admin/login']) {
    const res = await fetch(`${BASE}${route}`, labGetHdr);
    assert.equal(res.status, 200, `Expected 200 for ${route}`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('referrer-policy'), route.startsWith('/admin') ? 'no-referrer' : 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  }
  const adminGate = await fetch(`${BASE}/admin`);
  assert.equal(adminGate.status, 200);
  const adminGateHtml = await adminGate.text();
  assert.ok(!adminGateHtml.includes('id="tab-projects"'), 'Unauthenticated /admin must not leak admin shell');

  // 4. Public APIs & Contract validation (malformed JSON 400, extra property 422)
  const catRes = await fetch(`${BASE}/api/v1/public/categories`, labGetHdr);
  assert.equal(catRes.status, 200);
  const badJson = await fetch(`${BASE}/api/v1/public/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), 'CF-Connecting-IP': '203.0.113.55' },
    body: '{bad'
  });
  assert.equal(badJson.status, 400);

  const extraProp = await fetch(`${BASE}/api/v1/public/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), 'CF-Connecting-IP': '203.0.113.55' },
    body: JSON.stringify({ name: 'UAT', phone: '0901234567', extraEvil: true })
  });
  assert.equal(extraProp.status, 422);

  // 5. P12 Lead Rate Limit (3/10m allowed, 4th => 429)
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.77' };
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BASE}/api/v1/public/leads`, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name: `UAT Lead ${i}`, phone: '0901234567' })
    });
    assert.equal(r.status, 201, `Lead #${i + 1} should succeed`);
  }
  const rlRes = await fetch(`${BASE}/api/v1/public/leads`, {
    method: 'POST',
    headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'UAT Lead 4', phone: '0901234567' })
  });
  assert.equal(rlRes.status, 429, '4th lead within 10m must trigger 429 RATE_LIMITED');
  assert.ok(rlRes.headers.get('retry-after'));

  console.log(JSON.stringify({ status: 'PASS', target: BASE, checks: ['auth-401', 'forbidden-404', 'ssr-5-seo-2', 'admin-gate', 'contract-400-422', 'p12-429'] }));
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
