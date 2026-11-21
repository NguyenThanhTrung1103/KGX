# KGX Business MVP v2.1.0 — Staging Readiness & Operations Runbook

> **Status:** Local application & dry-run verified; Cloud Staging deployment awaits Owner approvals (`DEL-00`, `DEL-03`, `CR-01`) and Cloudflare bindings. **Production = NO-GO.**

---

## 1. Cloudflare Staging Bindings Checklist (`wrangler.staging.example.toml`)
- `main`: `packages/web/src/worker.ts`
- `workers_dev`: `false` (enforce Custom Domain / Cloudflare Access only)
- `DB` (D1 Database): `kgx-staging-db` (`<OWNER_PROVISIONED_D1_ID>`)
- `MEDIA_BUCKET` (R2 Bucket): `kgx-staging-media` (private, `r2.dev` public access disabled)
- `IMAGES` (Cloudflare Images binding)
- `RESEND` (or Resend API adapter binding for `T1` Cron)
- `crons` (4 staggered triggers within 5/account Free ceiling `C-09`):
  - `* * * * *` (`T1` Notification dispatcher)
  - `*/2 * * * *` (`T2` Ops-inbox Ed25519 CLI deletion)
  - `15 2 * * *` (`T3` Retention & GC sweep)
  - `30 3 * * *` (`T4` Backup & digest snapshot)

## 2. Secrets & Vars Inventory (Names Only — Zero Values)
- **Vars (`[vars]`):** `ACCESS_ISSUER`, `ACCESS_AUDIENCE`, `TRUSTED_ORIGIN` (`https://staging.khonggianxanh79.io.vn`)
- **Secrets (`wrangler secret put`):**
  - `CSRF_SECRET` (32+ random bytes)
  - `CURSOR_SECRET` (32+ random bytes)
  - `RATE_LIMIT_SECRET` (32+ random bytes — fail-closed if absent)
  - `ADMIN_SUBJECT_ALLOWLIST` (comma-separated Cloudflare Access `sub` values)
  - `SERVICE_TOKENS_JSON` (JSON array of `{ id, clientId, clientSecret }`)
  - `RESEND_API_KEY` (Resend sending key)
  - `OWNER_ED25519_PUBLIC_KEY` (Owner SPKI Base64Url public key for `T2` `ops-inbox`)

## 3. External Service Setup Requirements
- **Cloudflare Access + IdP MFA:** Application protecting `/admin*` and `/api/v1/admin/*` + `/api/v1/auth/*`; Service Token policy scoped to `8` import ops only (`uploadImport` excluded).
- **Resend:** Verified domain with SPF, DKIM, and DMARC records; external digest mailbox configured for `T4`.
- **WAF Inventory (`CR-01`):** Owner supplies read-only Dashboard WAF rule count/expressions/actions for `khonggianxanh79.io.vn` before `DEL-00` closure.

## 4. Dry-Run & Verification Commands
1. **Deployment Dry-Run:**
   ```bash
   npx wrangler deploy --dry-run -c wrangler.staging.example.toml
   ```
   *Observed baseline:* `Total Upload: 739.29 KiB / gzip: 95.64 KiB` (`PASS`).
2. **Migration Dry-Run (Local D1):**
   `packages/core-ts/test/d1-migration-runner.test.ts` + `scripts/migration-runner/runner.test.mjs` (`PASS`, `DEL-03` required before promoting `M-next-readiness-001..003` to `docs/contracts/migrations/`).
3. **Local `workerd` Runtime Verification:**
   ```bash
   node scripts/verify-local-workerd-runtime.mjs
   ```

## 5. Staging Smoke Tests & Rollback Procedure
- **Smoke Tests (Post-Staging Deploy):**
  1. `GET /`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/robots.txt`, `/sitemap.xml` -> `200` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `CSP`, `Cache-Control: no-store`.
  2. `GET /api/v1/admin/projects` (unauthenticated) -> `401 AUTH_REQUIRED`.
  3. `GET /dich-vu/anything` & `GET /api/v1/public/estimates` -> `404 NOT_FOUND`.
  4. `POST /api/v1/public/leads` (4th request from same IP in 10m) -> `429 RATE_LIMITED` + `Retry-After`.
- **Rollback Procedure:**
  1. Worker rollback: `npx wrangler rollback -c wrangler.staging.toml` (reverts to previous deployment version).
  2. D1 recovery: Execute `restoreFromBackup` (`BM-09`) verifying SHA-256 digest before opening traffic; `CALL_STARTED` intents transition to `CANCELLED` + `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW` and all `sessions` are revoked.
