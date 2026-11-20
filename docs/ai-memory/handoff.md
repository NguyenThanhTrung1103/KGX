# Session Handoff — KGX Architecture Studio (`docs/ai-memory/handoff.md`)

**Last Updated:** 2026-11-17T20:39:00+07:00  
**Active Governance:** Dual-Layer (Global Constitution v3.1 + Model Routing v1.1 + Spec Kit + Repository Harness + g8s)

## Mission and current status
- **Mission:** Synchronize the KGX Design Baseline and Contracts (`v2.1.0`) with the Owner's 26 Business Decisions (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`, `CR-RG-02/03`) and verify all static/SQLite sandbox gates **without** starting Implementation Planning, application coding, or cloud deployment.
- **Done (Owner Acknowledged):** **DESIGN BASELINE SYNCHRONIZATION & SANDBOX VERIFICATION** is formally acknowledged complete by Owner. All 5 core docs (`SDD v1.4`, `DDD v1.2`, `TDD v2.4`, `SCOPE_OF_WORK v1.0.4`, `DEFINITION_OF_DONE v1.0.4`), contracts (`openapi.json v2.1.0`, `schema.sqlite.sql v2.1.0`, `projects-import-v1.csv` v2, `M-2.0.0-to-2.1.0-business-mvp.sql`), `M-next-readiness-001.sql` (`PROPOSED`, SHA-256 `92869b7cc2ef2162b8b82236885d18e20330708ae58adf2472924554c0732eca`), and `scripts/verify-normative-sources.mjs` pass all mechanical & SQLite sandbox gates. Final evidence bundle archived at `KGX-FINAL-EVIDENCE-HANDOFF.zip` (`SHA-256: b9722570682e470ea22927f3994e598fb784c1eb1876086e49d25d3defd8607b`).
- **Remaining:** Awaiting new Owner direction before creating a new Implementation Plan, running the 7-point independent migration review (`DEL-03`), implementing the TypeScript app, or running Phase 0 cloud verification (`Production = NO-GO`).

## Scope and guardrails
- **Workspace:** `D:\VibeCode\KGX` (non-git workspace; `git status` confirms no `.git` repository).
- **Hard Guardrails:**
  - **Path 1 Preserved:** Lead deletion uses Ed25519-signed CLI via R2 `ops-inbox` + Cron `T2` (`docs/decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md`). Path 2 (`CR-2026-11-16-01`) is an unapproved, separate CR.
  - **No Premature Implementation/Cloud:** Do NOT write TypeScript app code, do NOT create an Implementation Plan without explicit Owner instruction, do NOT create/modify Cloudflare resources or run real D1/staging/production migrations, do NOT approve paid services, and keep `Production = NO-GO` (`readinessProfile.productionEnabled === false`).
  - **Open Gates:** Keep `ISSUE-02` and `ISSUE-03` **`OPEN`** and **`HIGH-3`** (provenance of `background_jobs.last_error` writers) as a mandatory **Application Gate**.
  - **UI Design System:** `DESIGN.md` & `design-system/tokens.json` remain the SSOT (`Be Vietnam Pro` only, `0px` radius, `0` numeric prefixes).

## Current state
- **Git / VCS:** Not a git repository (`git status` returns `fatal: not a git repository`).
- **Synchronized Design & Contract Files in `D:\VibeCode\KGX`:**
  - `docs/SDD.md` (`v1.4`), `docs/DDD.md` (`v1.2`), `docs/TDD.md` (`v2.4`), `docs/SCOPE_OF_WORK.md` (`v1.0.4`), `docs/DEFINITION_OF_DONE.md` (`v1.0.4`), `docs/KGX-BUSINESS-EVALUATION.md` (`26/26` traceability + `15` Evals, `0 PASS`)
  - `docs/contracts/openapi.json` (`v2.1.0`: `39` ops, `51` schemas, `4` `securitySchemes`)
  - `docs/contracts/schema.sqlite.sql` (`v2.1.0`: `22` canonical tables)
  - `docs/contracts/projects-import-v1.csv` (`template_version=2`, `24` columns)
  - `docs/contracts/migrations/M-2.0.0-to-2.1.0-business-mvp.sql` (`version=2` additive + D1-safe `import_batches`/`import_rows` rebuild)
  - `sandbox-lab/readiness/migrations/M-next-readiness-001.sql` (`PROPOSED`, updated with `ISSUE-03` & `ISSUE-02 v2` triggers)
  - `scripts/verify-normative-sources.mjs` (updated for `v2.1.0` counts & pinned SHA-256 hashes)
  - `docs/plans/active/2026-11-16-kgx-mvp-implementation-plan.md` remains `DRAFT — NOT APPROVED` (predates `v2.1.0`).

## Decisions and rationale
- **`OD-01=C` (Defer Estimator):** Removed `7` estimator ops & `6` schemas from `openapi.json v2.1.0` to eliminate dead MVP code while keeping `estimator_settings` and `lead_estimates` tables in `schema.sqlite.sql v2.1.0` for future compatibility.
- **`OD-02=B` (Bulk Import API via Service Token):** Added `POST /api/v1/admin/imports/bulk` (`createBulkImport`); scoped Service Token (`accessAssertion` JWKS + `CF-Access-Client-Id/Secret` allowlist, mixed `kgx_sid` rejected `403`) to `8` import ops (`uploadImport` restricted to Admin UI). Made `import_batches.admin_id` nullable with `actor_type`/`service_token_id` `CHECK` constraint so machine actors never spoof Human Admin IDs. Rebuilt `import_batches` + `import_rows` atomically without `PRAGMA foreign_keys=OFF` for D1 compatibility.
- **`OD-03=B` & `CR-BW-01..06`:** Structured `interested_service` + `admin_note` (`<= 500` chars, PII-scrubbed on Lead delete), `project_services` (`3` `ServiceCode`s), `DR-P02` (`body` optional, `>= 1 ServiceCode`, `>= 1 GALLERY`), Hero `slides`, Contact `zaloUrl` & `mapUrl`, and `3` SSR routes (`/gioi-thieu`, `/dich-vu`, `/lien-he`; `/dich-vu/:slug` forbidden).
- **`CR-RG-02/03`:** Added `6` GC reset triggers (`ISSUE-03`) and `G1–G4/G3a` + explicit 5-code `PROVIDER_REJECTED_{400,401,403,404,422}` allowlist (`ISSUE-02 v2`) to `PROPOSED` `M-next-readiness-001.sql`.

## Work performed
- Synchronized `SDD.md`, `DDD.md`, `TDD.md`, `SCOPE_OF_WORK.md`, `DEFINITION_OF_DONE.md` (merged `Candidate C1` into main sections, removed old conflicting clauses, preserved `D-16` `[src: ...]` citations).
- Applied Change Set v3 to `openapi.json`, `schema.sqlite.sql`, `projects-import-v1.csv`, `M-2.0.0-to-2.1.0-business-mvp.sql`, `M-next-readiness-001.sql`, and `scripts/verify-normative-sources.mjs`.
- Built isolated verification scripts in artifact `scratch/` (`ev12-import-batches-rebuild-test.mjs`, `ev13-sandbox-gates.mjs`, `ev14-readiness-on-repo.mjs`).

## Verification
- `node D:\VibeCode\KGX\scripts\verify-normative-sources.mjs` → **`PASS`** (`exit 0`, `606` citations, `225` links, `15` immutable hashes, `39` ops, `51` schemas, `22` SQL tables, `24` CSV cols, `productionEnabled: false`).
- `ev5-issue03-gc-matrix.mjs` → **`PASS`** (`exit 0`, `13/13` PASS).
- `ev6-issue02-retry-matrix.mjs` → **`PASS`** (`exit 0`, `18/18` retry, `8/8` guards, `5/5` extra PASS).
- `ev11-retention-cleanup-compat.mjs` → **`PASS`** (`exit 0`, `13/13` PASS).
- `ev12-import-batches-rebuild-test.mjs` → **`PASS`** (`exit 0`, `VERIFIED ON COPY`: `PRAGMA foreign_keys=ON` throughout `BEGIN IMMEDIATE..COMMIT`, `0` FK violations, `v1` row preserved, fault-injection `ROLLBACK` clean).
- `ev13-sandbox-gates.mjs` → **`PASS`** (`exit 0`, `VERIFIED ON COPY`: `0` dangling `$ref`, `46` fresh tables + readiness, `0` FK errors on `v2.0.0→v2.1.0` upgrade, `9/9` Service Token RBAC/ownership/idempotency checks).
- `ev14-readiness-on-repo.mjs` → **`PASS`** (`exit 0`, `VERIFIED ON COPY`: `{ gcOk: true, retryOk: true }`).
- **Evidence Bundle:** `KGX-FINAL-EVIDENCE-HANDOFF.zip` (`109295` bytes, `SHA-256: b9722570682e470ea22927f3994e598fb784c1eb1876086e49d25d3defd8607b`).
- **Not Run:** TypeScript application tests (`APPLICATION NOT TESTED`), Cloudflare D1/R2/Access/Images/Cron/Resend real behavior (`RUNTIME UNVERIFIED`), `w3-w4-staging-gate.mjs:905` cleanup update, `DEL-03` 7-point independent migration review, and Owner UAT.

## Open risks and blockers
- **`ISSUE-02` & `ISSUE-03` (`OPEN`):** Fixes are `PROPOSED` in `M-next-readiness-001.sql` and `VERIFIED ON COPY` only; D1 runtime & `w3-w4-staging-gate.mjs:905` remain unverified.
- **`HIGH-3` (Application Gate):** DB triggers `G1–G4/G3a` cannot prevent buggy app code from writing fake `PROVIDER_REJECTED_4xx` / `NOTIFICATION_NOT_STARTED` on initial write; static audit + negative tests (`408/409/429/500`) mandatory during app implementation.
- **Unverified Runtime:** Real Cloudflare Access Service Token JWT claims (`common_name` vs `sub`), D1 migration execution, Workers Free `10ms` CPU, R2 Bucket Lock `45` days, Resend `408`/`409` idempotency, and Owner UAT (`BE-01, 04, 11, 15`).

## Exact next actions
1. **First safe step:** Wait for explicit `ProjectOwner` authorization, then run `node scripts/verify-normative-sources.mjs`, `g8s doctor`, and `.\scripts\bin\harness.exe doctor` to confirm clean baseline integrity before any action.
2. When authorized by Owner, draft an updated `v2.1.0` Implementation Plan (replacing the stale `2026-11-16` draft) covering: `DEL-03` 7-point independent migration review (`M-2.0.0-to-2.1.0-business-mvp.sql` + `M-next-readiness-001..003.sql`), `HIGH-3` provenance gate, Service Token Principal & Bulk Import Idempotency gates, and `DEL-00` Phase 0 Spike.
3. Do NOT mark `ISSUE-02/03` closed or `Production = GO` until all Application, Phase 0 Runtime, and Owner UAT gates pass.

## Source pointers
- `D:\VibeCode\KGX\docs\SDD.md` (`v1.4`)
- `D:\VibeCode\KGX\docs\DDD.md` (`v1.2`)
- `D:\VibeCode\KGX\docs\TDD.md` (`v2.4`)
- `D:\VibeCode\KGX\docs\SCOPE_OF_WORK.md` (`v1.0.4`)
- `D:\VibeCode\KGX\docs\DEFINITION_OF_DONE.md` (`v1.0.4`)
- `D:\VibeCode\KGX\docs\KGX-BUSINESS-EVALUATION.md`
- `D:\VibeCode\KGX\docs\contracts\openapi.json` (`v2.1.0`)
- `D:\VibeCode\KGX\docs\contracts\schema.sqlite.sql` (`v2.1.0`)
- `D:\VibeCode\KGX\docs\contracts\projects-import-v1.csv` (`v2`)
- `D:\VibeCode\KGX\docs\contracts\migrations\M-2.0.0-to-2.1.0-business-mvp.sql`
- `D:\VibeCode\KGX\sandbox-lab\readiness\migrations\M-next-readiness-001.sql` (`PROPOSED`)
- `D:\VibeCode\KGX\docs\decisions\2026-11-16-lead-deletion-cli-and-zero-budget.md`
- `D:\VibeCode\KGX\scripts\verify-normative-sources.mjs`
- `D:\VibeCode\KGX\docs\ai-memory\Journal.md`
