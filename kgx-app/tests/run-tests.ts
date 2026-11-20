import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  resetRateLimitsForTests,
  validateSafeImageBuffer,
  verifyPassword,
} from '../server/auth.ts';
import { calculateEstimate, type EstimatorPriceVersionRecord } from '../server/estimator.ts';
import { createAppServer } from '../server/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..');

interface TestResultItem {
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const results: TestResultItem[] = [];

async function runCase(suite: string, name: string, fn: () => Promise<void> | void) {
  const start = performance.now();
  try {
    await fn();
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    results.push({ suite, name, passed: true, durationMs });
    console.log(`  [PASS] ${suite} :: ${name} (${durationMs}ms)`);
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    const message = err instanceof Error ? err.message : String(err);
    results.push({ suite, name, passed: false, durationMs, error: message });
    console.error(`  [FAIL] ${suite} :: ${name} -> ${message}`);
  }
}

async function loginHelper(
  baseUrl: string,
  email: string,
  password: string
): Promise<{ cookie: string; csrfToken: string; roleCode: string }> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const rawCookie = res.headers.get('set-cookie') || '';
  assert.ok(rawCookie.includes('HttpOnly'), 'Session cookie must be HttpOnly');
  const cookiePair = rawCookie.split(';')[0];
  const json = (await res.json()) as {
    ok: boolean;
    data: { csrfToken: string; user: { roleCode: string } };
  };
  return {
    cookie: cookiePair,
    csrfToken: json.data.csrfToken,
    roleCode: json.data.user.roleCode,
  };
}

async function main() {
  console.log('==============================================================');
  console.log('  KGX PLATFORM — AUTOMATED QUALITY, SECURITY & E2E TEST SUITE');
  console.log('==============================================================');

  // -------------------------------------------------------------------------
  // SUITE 1: UNIT TESTS (Estimator Math, Password Scrypt, File Upload Guard)
  // -------------------------------------------------------------------------
  const samplePricing: EstimatorPriceVersionRecord = {
    id: 1,
    versionCode: 'KGX-TEST-2026.01',
    baseFeeVnd: 0,
    baseDesignPerM2: 250_000,
    baseBuildPerM2: 4_200_000,
    typeMultipliers: [
      { code: 'can-ho', label: 'Căn hộ', multiplier: 1.0 },
      { code: 'biet-thu', label: 'Biệt thự', multiplier: 1.22 },
    ],
    styleMultipliers: [
      { code: 'modern-tropical', label: 'Modern Tropical', subtitle: '', multiplier: 1.0 },
      { code: 'indochine', label: 'Indochine', subtitle: '', multiplier: 1.12 },
    ],
    materialGrades: [
      {
        code: 'standard-e0',
        label: 'Tiêu chuẩn E0',
        description: '',
        designRatePerM2: 250_000,
        buildRatePerM2: 4_200_000,
      },
      {
        code: 'walnut-bespoke',
        label: 'Óc Chó Bắc Mỹ',
        description: '',
        designRatePerM2: 360_000,
        buildRatePerM2: 6_900_000,
      },
    ],
    scopeOptions: [
      {
        code: 'interior-turnkey',
        label: 'Trọn gói Nội thất',
        description: '',
        buildFactor: 1.0,
        applyTurnkeyDiscount: true,
      },
      {
        code: 'design-only',
        label: 'Chỉ Thiết kế',
        description: '',
        buildFactor: 0,
        applyTurnkeyDiscount: false,
      },
    ],
    turnkeyDiscountPct: 100,
    effectiveDate: '2026-01-01',
    notes: 'Unit test pricing',
  };

  await runCase('Unit:Estimator', 'Calculates turnkey discount, ±8% range & breakdown accurately', () => {
    const res = calculateEstimate(samplePricing, {
      projectType: 'can-ho',
      areaM2: 140,
      style: 'modern-tropical',
      materialGrade: 'standard-e0',
      scope: 'interior-turnkey',
    });
    assert.equal(res.designFeeGrossVnd, 35_000_000);
    assert.equal(res.discountVnd, 35_000_000);
    assert.equal(res.designFeeNetVnd, 0);
    assert.equal(res.estimatedTotalVnd, 588_000_000);
    assert.ok(res.rangeMinVnd < res.estimatedTotalVnd && res.rangeMaxVnd > res.estimatedTotalVnd);
    const sumShares = res.breakdown.reduce((acc, b) => acc + b.sharePct, 0);
    assert.equal(sumShares, 100);
  });

  await runCase('Unit:Estimator', 'Calculates design-only fee without construction charges', () => {
    const res = calculateEstimate(samplePricing, {
      projectType: 'biet-thu',
      areaM2: 300,
      style: 'indochine',
      materialGrade: 'walnut-bespoke',
      scope: 'design-only',
    });
    assert.equal(res.constructionFeeVnd, 0);
    assert.equal(res.discountVnd, 0);
    assert.ok(res.estimatedTotalVnd > 140_000_000);
  });

  await runCase('Unit:Security', 'Scrypt password hashing & constant-time verification', () => {
    const hash = hashPassword('KgxSecret#2026');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(verifyPassword('KgxSecret#2026', hash), true);
    assert.equal(verifyPassword('WrongPassword', hash), false);
  });

  await runCase('Unit:Security', 'Magic-byte file upload rejects disguised executables, HTML & SVG XSS', () => {
    const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff');
    assert.equal(validateSafeImageBuffer(fakeExe, 'malware.exe').valid, false);
    assert.equal(validateSafeImageBuffer(fakeExe, 'disguised.jpg').valid, false);

    const svgXss = Buffer.from('<svg onload="alert(1)"></svg>');
    assert.equal(validateSafeImageBuffer(svgXss, 'vector.svg').valid, false);

    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const pngCheck = validateSafeImageBuffer(validPng, 'floorplan.png');
    assert.equal(pngCheck.valid, true);
    assert.equal(pngCheck.mimeType, 'image/png');
  });

  // -------------------------------------------------------------------------
  // SPIN UP ISOLATED TEST SERVER WITH TEMPORARY SQLITE DB
  // -------------------------------------------------------------------------
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kgx-test-'));
  const tmpDbPath = path.join(tmpDir, 'test.sqlite');
  resetRateLimitsForTests();
  const { server, db } = createAppServer(tmpDbPath);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // -----------------------------------------------------------------------
    // SUITE 2: PUBLIC API & DRAFT ISOLATION TESTS
    // -----------------------------------------------------------------------
    await runCase('Integration:Public', 'Bootstrap returns PUBLISHED content & hides DRAFT projects', async () => {
      const res = await fetch(`${baseUrl}/api/public/bootstrap`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        ok: boolean;
        data: {
          projects: { slug: string; status: string; beforeImageUrl: string; afterImageUrl: string }[];
          services: unknown[];
          estimatorConfig: { versionCode: string };
        };
      };
      assert.equal(body.ok, true);
      assert.equal(body.data.services.length, 6, 'Must expose all 6 core services');
      assert.equal(body.data.estimatorConfig.versionCode, 'KGX-PRC-2026.01');
      for (const p of body.data.projects) {
        assert.equal(p.status, 'PUBLISHED', 'Draft project must never appear in public bootstrap');
        if (p.beforeImageUrl && p.afterImageUrl) {
          assert.notEqual(
            p.beforeImageUrl,
            p.afterImageUrl,
            `Project ${p.slug} must use genuinely distinct Before & After images`
          );
        }
      }
      // Verify draft slug returns 404 to anonymous visitor
      const draftRes = await fetch(
        `${baseUrl}/api/public/projects/ho-tram-coastal-sanctuary-draft`
      );
      assert.equal(draftRes.status, 404);
    });

    // -----------------------------------------------------------------------
    // SUITE 3: AUTHENTICATION, CSRF & SERVER-SIDE RBAC AUTHORIZATION
    // -----------------------------------------------------------------------
    await runCase('Security:RBAC', 'Blocks unauthenticated access to /api/admin/* with 401', async () => {
      const res = await fetch(`${baseUrl}/api/admin/overview`);
      assert.equal(res.status, 401);
    });

    const superAdmin = await loginHelper(baseUrl, 'admin@khonggianxanh.com', 'Kgx@Admin2026!');
    const contentEditor = await loginHelper(baseUrl, 'editor@khonggianxanh.com', 'Kgx@Editor2026!');
    const salesUser = await loginHelper(baseUrl, 'sales@khonggianxanh.com', 'Kgx@Sales2026!');
    const viewerUser = await loginHelper(baseUrl, 'viewer@khonggianxanh.com', 'Kgx@Viewer2026!');

    await runCase('Security:CSRF', 'Rejects state-mutating Admin POST without valid X-CSRF-Token (403)', async () => {
      const res = await fetch(`${baseUrl}/api/admin/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: superAdmin.cookie,
        },
        body: JSON.stringify({ name: 'CSRF Bypass Attempt' }),
      });
      assert.equal(res.status, 403);
    });

    await runCase('Security:RBAC', 'Enforces strict role boundaries across Editor, Sales & Viewer', async () => {
      // Content Editor cannot read CRM Leads
      const editorLeads = await fetch(`${baseUrl}/api/admin/leads`, {
        headers: { Cookie: contentEditor.cookie },
      });
      assert.equal(editorLeads.status, 403);

      // Sales Consultant cannot create Projects
      const salesCreateProj = await fetch(`${baseUrl}/api/admin/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: salesUser.cookie,
          'X-CSRF-Token': salesUser.csrfToken,
        },
        body: JSON.stringify({
          name: 'Unauthorized Project',
          location: 'TP.HCM',
          thumbnailUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c',
        }),
      });
      assert.equal(salesCreateProj.status, 403);

      // Viewer cannot update Lead status
      const viewerPatchLead = await fetch(`${baseUrl}/api/admin/leads/1`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: viewerUser.cookie,
          'X-CSRF-Token': viewerUser.csrfToken,
        },
        body: JSON.stringify({ status: 'Won' }),
      });
      assert.equal(viewerPatchLead.status, 403);

      // Editor cannot publish new Estimator Price Version (Super Admin only)
      const editorPrice = await fetch(`${baseUrl}/api/admin/estimator/versions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: contentEditor.cookie,
          'X-CSRF-Token': contentEditor.csrfToken,
        },
        body: JSON.stringify({ baseBuildPerM2: 5_000_000 }),
      });
      assert.equal(editorPrice.status, 403);
    });

    // -----------------------------------------------------------------------
    // SUITE 4: E2E FLOW 1 — ADMIN CREATE DRAFT -> PREVIEW -> PUBLISH -> PUBLIC
    // -----------------------------------------------------------------------
    await runCase(
      'E2E:EditorialFlow',
      'Admin creates Draft -> Previews securely -> Rejects duplicate Before/After -> Publishes to Public Website',
      async () => {
        // 1. Reject identical Before & After URL
        const badBa = await fetch(`${baseUrl}/api/admin/projects`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: contentEditor.cookie,
            'X-CSRF-Token': contentEditor.csrfToken,
          },
          body: JSON.stringify({
            name: 'Test Same Image Villa',
            location: 'Đà Nẵng',
            thumbnailUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c',
            beforeImageUrl: 'https://images.unsplash.com/same.jpg',
            afterImageUrl: 'https://images.unsplash.com/same.jpg',
          }),
        });
        assert.equal(badBa.status, 422);

        // 2. Create valid DRAFT project
        const createRes = await fetch(`${baseUrl}/api/admin/projects`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: contentEditor.cookie,
            'X-CSRF-Token': contentEditor.csrfToken,
          },
          body: JSON.stringify({
            name: 'Sơn Trà Cliffside Villa',
            category: 'biet-thu',
            location: 'Bán đảo Sơn Trà, Đà Nẵng',
            areaM2: 480,
            completionYear: 2026,
            status: 'DRAFT',
            thumbnailUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9',
            beforeImageUrl: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e',
            afterImageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9',
            summary: 'Biệt thự nghỉ dưỡng lưng tựa núi hướng biển.',
          }),
        });
        assert.equal(createRes.status, 201);
        const created = (await createRes.json()) as {
          data: { project: { id: number; slug: string; status: string } };
        };
        const { id: projId, slug } = created.data.project;
        assert.equal(created.data.project.status, 'DRAFT');

        // 3. Public visitor CANNOT view draft
        const anonView = await fetch(`${baseUrl}/api/public/projects/${slug}`);
        assert.equal(anonView.status, 404);

        // 4. Authenticated Content Editor CAN preview draft via ?preview=1
        const previewRes = await fetch(
          `${baseUrl}/api/public/projects/${slug}?preview=1`,
          { headers: { Cookie: contentEditor.cookie } }
        );
        assert.equal(previewRes.status, 200);
        const previewJson = (await previewRes.json()) as {
          data: { project: { isPreview: boolean } };
        };
        assert.equal(previewJson.data.project.isPreview, true);

        // 5. Publish project -> Public visitor now sees it!
        const pubRes = await fetch(`${baseUrl}/api/admin/projects/${projId}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: contentEditor.cookie,
            'X-CSRF-Token': contentEditor.csrfToken,
          },
          body: JSON.stringify({ status: 'PUBLISHED' }),
        });
        assert.equal(pubRes.status, 200);

        const publicView = await fetch(`${baseUrl}/api/public/projects/${slug}`);
        assert.equal(publicView.status, 200);
      }
    );

    // -----------------------------------------------------------------------
    // SUITE 5: E2E FLOW 2 — ESTIMATOR -> LEAD -> PRICE VERSION SNAPSHOT -> CRM
    // -----------------------------------------------------------------------
    await runCase(
      'E2E:LeadCrmFlow',
      'Validates Lead form, freezes Estimator Price Version Snapshot, updates CRM status & preserves immutable history + CSV export',
      async () => {
        // 1. Reject invalid Vietnamese phone number
        const badLead = await fetch(`${baseUrl}/api/public/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: 'Khách Test',
            phone: '12345',
          }),
        });
        assert.equal(badLead.status, 422);

        // 2. Reject honeypot bot spam
        const botLead = await fetch(`${baseUrl}/api/public/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: 'Spam Bot',
            phone: '0909888234',
            _hp_website: 'http://spam.example',
          }),
        });
        assert.equal(botLead.status, 400);

        // 3. Submit genuine Lead with Cost Estimator configuration under KGX-PRC-2026.01
        const goodLeadRes = await fetch(`${baseUrl}/api/public/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: 'Phạm Hoàng Gia',
            phone: '0908765432',
            email: 'hoanggia@example.vn',
            projectLocation: 'TP. Hồ Chí Minh',
            projectType: 'Penthouse',
            serviceInterest: 'Thiết kế & Thi công Nội thất trọn gói',
            preferredDate: '2026-11-25',
            message: 'Cần khảo sát Penthouse 250m² bàn giao thô.',
            estimatorInputs: {
              projectType: 'penthouse',
              areaM2: 250,
              style: 'bespoke-luxury',
              materialGrade: 'walnut-bespoke',
              scope: 'interior-turnkey',
            },
          }),
        });
        assert.equal(goodLeadRes.status, 201);
        const leadCreated = (await goodLeadRes.json()) as {
          data: { id: number; leadCode: string; estimatedBudgetVnd: number };
        };
        const newLeadId = leadCreated.data.id;
        assert.ok(leadCreated.data.leadCode.startsWith('LEAD-2026-'));
        assert.ok(leadCreated.data.estimatedBudgetVnd > 1_000_000_000);

        // 4. Super Admin publishes a NEW Price Version (KGX-PRC-2026.02)
        const newVerRes = await fetch(`${baseUrl}/api/admin/estimator/versions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: superAdmin.cookie,
            'X-CSRF-Token': superAdmin.csrfToken,
          },
          body: JSON.stringify({
            baseDesignPerM2: 320_000,
            baseBuildPerM2: 5_100_000,
            effectiveDate: '2026-12-01',
            notes: 'Điều chỉnh đơn giá vật liệu cuối năm 2026',
          }),
        });
        assert.equal(newVerRes.status, 201);

        // 5. Sales Consultant assigns Lead & advances status twice -> verify activity history grows and never deletes prior entries!
        await fetch(`${baseUrl}/api/admin/leads/${newLeadId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: salesUser.cookie,
            'X-CSRF-Token': salesUser.csrfToken,
          },
          body: JSON.stringify({
            assignedTo: 3,
            status: 'Contacted',
            activityNote: 'Đã gọi điện xác nhận lịch khảo sát thực tế.',
          }),
        });

        const patch2 = await fetch(`${baseUrl}/api/admin/leads/${newLeadId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: salesUser.cookie,
            'X-CSRF-Token': salesUser.csrfToken,
          },
          body: JSON.stringify({
            status: 'Qualified',
            activityNote: 'Khách hàng đã gửi mặt bằng CAD Penthouse.',
          }),
        });
        assert.equal(patch2.status, 200);

        const detailRes = await fetch(`${baseUrl}/api/admin/leads/${newLeadId}`, {
          headers: { Cookie: salesUser.cookie },
        });
        const detailJson = (await detailRes.json()) as {
          data: {
            lead: {
              status: string;
              price_version_code: string;
              estimated_budget_vnd: number;
              activities: unknown[];
            };
          };
        };
        assert.equal(detailJson.data.lead.status, 'Qualified');
        // Snapshot still locked to KGX-PRC-2026.01 despite KGX-PRC-2026.02 being published!
        assert.equal(detailJson.data.lead.price_version_code, 'KGX-PRC-2026.01');
        assert.equal(
          detailJson.data.lead.estimated_budget_vnd,
          leadCreated.data.estimatedBudgetVnd
        );
        assert.ok(
          detailJson.data.lead.activities.length >= 4,
          'All historical activities (Created + Appointment + Assigned + Status changes) must be preserved'
        );

        // 6. Export CSV check
        const csvRes = await fetch(`${baseUrl}/api/admin/leads/export.csv`, {
          headers: { Cookie: salesUser.cookie },
        });
        assert.equal(csvRes.status, 200);
        const csvText = await csvRes.text();
        assert.ok(csvText.includes('Phạm Hoàng Gia'));
        assert.ok(csvText.includes('KGX-PRC-2026.01'));
      }
    );

    // -----------------------------------------------------------------------
    // SUITE 6: ACCESSIBILITY, RESPONSIVE & INTEGRITY VERIFICATION
    // -----------------------------------------------------------------------
    await runCase(
      'Audit:AccessibilityAndIntegrity',
      'Verifies WCAG focus/reduced-motion rules, responsive breakpoints, SEO JSON-LD & original mockup preservation',
      () => {
        const origPath = path.join(
          WORKSPACE_ROOT,
          'kgx_interior_architecture_editorial_studio_redesign.html'
        );
        assert.equal(fs.existsSync(origPath), true, 'Original mockup file must remain untouched');
        assert.equal(fs.statSync(origPath).size, 83004, 'Original mockup byte size must remain unchanged');

        const tokensCss = fs.readFileSync(
          path.join(APP_ROOT, 'shared/design-tokens.css'),
          'utf8'
        );
        assert.ok(tokensCss.includes(':focus-visible'), 'Must include visible keyboard focus ring');
        assert.ok(
          tokensCss.includes('prefers-reduced-motion: reduce'),
          'Must respect prefers-reduced-motion'
        );
        assert.ok(tokensCss.includes('tabular-nums'), 'Must enforce tabular-nums');

        const pubCss = fs.readFileSync(path.join(APP_ROOT, 'public/styles.css'), 'utf8');
        assert.ok(pubCss.includes('@media (max-width: 1024px)'), 'Tablet breakpoint required');
        assert.ok(pubCss.includes('@media (max-width: 768px)'), 'Mobile breakpoint required');

        const pubHtml = fs.readFileSync(path.join(APP_ROOT, 'public/index.html'), 'utf8');
        assert.ok(pubHtml.includes('application/ld+json'), 'SEO JSON-LD schema required');
        assert.ok(pubHtml.includes('role="slider"'), 'Accessible keyboard slider required');
      }
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log('--------------------------------------------------------------');
  console.log(`  TOTAL: ${results.length} tests | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('==============================================================');

  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main();
