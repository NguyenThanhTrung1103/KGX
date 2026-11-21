# REGRESSION TEST RESULTS — `fix/security-bs01-bs07`

- **Nhánh:** `fix/security-bs01-bs07` (tách từ `7f079e2`)
- **Docker UAT Image Digest:** `sha256:6800a493a3d556da992d9f4efdc11c04bf3313fc2aedc2f08809218a35016fa4`

## So sánh Trước / Sau Remediation (`BS-01..BS-07`)
- **Trước (`f042c18`):** `188` unit/integration tests PASS (`0` fail, `0` skip).
- **Sau (`fix/security-bs01-bs07`):** **`192` unit/integration tests PASS (`0` fail, `0` skip)** (+4 suites mới trong `packages/web/test/security-bs01-bs07.test.ts`).

| Gate / Suite | Exit Code | Kết quả chi tiết |
| --- | :---: | --- |
| **`npm run verify`** (`tsc` + `check:ast` + `node --test` + `verify-normative-sources.mjs`) | **`0`** | **`192 PASS / 0 FAIL / 0 SKIPPED`**; `check:ast` `41/41` (`0` violations); `verify-normative-sources` PASS (`productionEnabled: false`) |
| **Real Chromium Browser E2E** (`real-browser-e2e.test.ts`) | **`0`** | **`1 PASS / 0 FAIL / 0 SKIPPED`** |
| **Local Workerd Runtime** (`verify-local-workerd-runtime.mjs`) | **`0`** | **PASS** (`security-lab`, `ssr-5`, `seo-2`, `public-api`, `lead-p12-429`) |
| **Docker UAT `security-runner`** (`uat-lan` `kgx-uat`) | **`0`** | **PASS** (`auth-401`, `forbidden-404`, `ssr-5-seo-2`, `admin-gate`, `contract-400-422`, `p12-429`) |
| **`check-high3-provenance.mjs`** | **`0`** | **PASS** (`43` files, duy nhất `contact-email-last-error.ts`) |
| **`npm run check:bundle`** | **`0`** | **PASS** (`838,403` B raw / `115,271` B gzip, `< 3,000,000` B) |
| **`npm run check:release`** | **`0`** | **PASS** (`unimplemented: 0`) |
| **`g8s doctor --tdd-trap-check`** | **`0`** | **PASS** (`0` fabricated symbols, `0` impl detail locks) |
| **`npx wrangler deploy --dry-run -c wrangler.staging.example.toml`** | **`0`** | **PASS** (`818.34 KiB / gzip 112.53 KiB`, đủ `DB`, `MEDIA_BUCKET`, `OPS_INBOX_BUCKET`, `RECOVERY_BUCKET`, `IMAGES`) |
| **`git diff --check`** | **`0`** | **PASS** |
