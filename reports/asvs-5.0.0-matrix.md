# ASVS 5.0.0 Level 2 Verification Matrix — KGX Business MVP v2.1.0

| ASVS Domain | Control / Requirement | Local Implementation & Test Evidence | Cloud Staging Status |
| :--- | :--- | :--- | :--- |
| **V2 Authentication** | RS256 JWKS (`P11` caps), `kgx_sid` SHA-256 hashed, 30m idle / 12h cap, atomic rotation | `access-jwks.ts`, `auth-service.ts`, `wp03-security-hardening.test.ts` (PASS) | `PENDING` (Live Access + IdP MFA) |
| **V3 Session & CSRF** | `HttpOnly; SameSite=Lax`, `RT-03` principal-split Origin + `sessions.csrf_hash` | `security-guard.ts`, `contract-guard.ts`, `auth-wp03.test.ts` (PASS) | `PENDING` (Staging HTTPS cookies) |
| **V4 Access Control** | Fail-closed `ANONYMOUS`, Service Token 8-op allowlist, batch ownership isolation, `DRAFT` 404 | `wp04-public-api.test.ts`, `wp06-imports.test.ts` (PASS) | `PENDING` (`workers.dev` lock) |
| **V5 Validation & Output** | Ajv `additionalProperties: false`, 5 MiB JSON cap, HTML escape + `safeHref` + CSP, SQL binds | `contract-guard.ts`, `public-pages.ts`, `e2e-hardening.test.ts` (PASS) | `PASS (Local)` |
| **V7 Logging & Errors** | `P10` safe error codes, `NFR-06` allowlisted logger, `0` PII/canary in logs/audit | `logger.ts`, `audit-writer.ts`, `d1-audit-writer.test.ts` (PASS) | `PENDING` (Logpush/stdout trace) |
| **V12 Files & SSRF** | Streaming `20,000,000B` cap, magic-bytes static JPEG/PNG/WebP, `40MP`/`16384px`, SSRF guard | `media-image-guard.ts`, `ssrf-fetch.ts`, `wp05-media.test.ts`, `wp06-imports.test.ts` (PASS) | `PENDING` (Real R2 + Images) |
| **Integrity & Recovery** | `transaction_assertions`, `HIGH-3` `contact-email-last-error.ts`, Ed25519 CLI, `BM-09` digest | `batch-runner.ts`, `check-high3-provenance.mjs`, `wp08-wp09-cron-cli.test.ts` (PASS) | `PENDING` (`DEL-03` + `DEL-00`) |
