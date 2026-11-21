# Session Handoff — KGX Architecture Studio (`docs/ai-memory/handoff.md`)

**Last Updated:** 2026-11-21T13:12:00+07:00
**Latest code/evidence commit:** HEAD (Phase 1–3 Reliability + Real `workerd` Runtime + Staging Runbook; prior `b1ad8a5`, `cf2a137`). Check `git log -1`.
**Repository HEAD:** the AI-memory commit that contains this file — check with `git log -1`. By design a commit cannot contain its own hash, so this file records the latest *code* commit only (no fix-up loops).
**Working tree:** three pre-existing changes preserved, NOT committed by this session: `scripts/reports-consistency.test.mjs`, `docs/plans/active/cr-01-r2-route-policy.json`, `scripts/cr01-route-policy.test.mjs`. Local `reports/safe-cook-verify.log` is also untracked. Tests include these drafts; their PASS is not WAF or fail-open approval.
**Governance:** Global Constitution v3.1 + Model Routing FINAL v1.1 + `.specify/memory/constitution.md` + `AGENTS.md` + Plan `docs/plans/active/2026-11-19-kgx-business-mvp-v2.1.0-implementation-plan.md`.
**Read first in a new session:** Global Constitution, Model Routing, the Plan, `docs/ai-memory/Journal.md` (all 2026-11-20 entries), this file.

## 1. Work-package status (evidence-based)
| WP | Status | Evidence |
| :--- | :--- | :--- |
| WP-00A | COMPLETED (Resend quota for C-07 pending) | `reports/phase0-capability-probe.json`, `reports/evidence/2026-11-20-cloudflare-billing-workers-free.md` |
| WP-00B | PARTIAL (no further cloud run approved) | `reports/phase0-spike-receipt.json` |
| WP-00C | DRAFT — DEL-00 NO-GO | `reports/phase0-go-nogo-wp00c.md` |
| WP-01 | IMPLEMENTED (local); D-1/D-3 fixed, D-2 kept 401, D-4 tracked — **REVIEW_PENDING, NOT ACCEPTED** | `packages/web`, `docs/reviews/WP-01-independent-review-packet.md` |
| WP-02A | COMPLETED (read-only review) | `reports/wp-02a-del03-independent-review.md` |
| WP-02B | PENDING (CR-02 partially approved; DEL-03 open) | `reports/del03-evidence-pack.md` |
| WP-02C | **Official: BLOCKED.** Preparation done locally: `packages/core-ts/src/adapters/d1/{batch-runner, migration-runner, sql-splitter, audit-writer}.ts` | core-ts tests on Miniflare |
| WP-03 … WP-10 | NOT STARTED / BLOCKED | — |

## 2. Gates
- **DEL-00:** NO-GO (C-09 PASS; C-03 FAIL; C-07/C-08 BLOCKED; C-01/C-02/C-04/C-05/C-06 NOT_TESTED).
- **DEL-03:** PENDING — open: independent (non-Opus) review of M-001a, Owner sign-off; M-3 write amplification + D1 runtime NOT_TESTED. Nothing promoted (`docs/contracts/migrations/` unchanged).
- **DOD-L3-07:** component-level evidence only (audit writer); full catalog needs WP-03..WP-08 handlers.
- **DOD-L5-01..04:** not started. **Production = NO-GO** (`productionEnabled:false`).

## 3. Change Requests
- **CR-2026-11-20-02** — PARTIALLY APPROVED: H-2 (TDD §C.3 safe codes) + M-1 (TDD §M explicit 5-code list) APPLIED (`add2cad`); H-1 (M-001a with M-001 in one atomic unit) design approved, promotion PENDING DEL-03.
- **CR-2026-11-20-01** — **BLOCKED**: Owner selected C, M1 WAF + exact D1 lead, for research only; NOT APPROVED for implementation/deployment. Current draft `docs/plans/active/CR-2026-11-20-01-r2-m1-d1.md` supersedes old M2 direction. M2 = TEST_FAIL / ROOT_CAUSE_UNCONFIRMED, no re-run authorized. Live WAF 403/10000, count UNKNOWN; target zone active Free Website; Worker routes/custom domains empty. Open: 60/min content enforcement, single-rule media/content collision, bypass, quota and availability evidence; no fail-open approval.

## 4. Owner decisions in force (2026-11-20)
Opus 5.5 codes (override of routing); WP-00A first; Option C hybrid local-first (order waiver only); WP-00B max 1 Worker + 1 D1 Free only; R2/Images deferred; CR-02 conditional approval (16:36); CR-01 direction with R1 fail-closed; keep DEL-00 NO-GO, DEL-03 PENDING, M-001a PROPOSED, WP-02C/WP-03 BLOCKED, Production NO-GO; AI memory mandatory after every slice.

Latest Owner decision supersedes old M2 preference: M1 preferred design only, D1 exact lead, M2 not primary, D-06c dormant; GET-only WAF inspection allowed, no rules changed/OAuth expansion/new resources/M2 spike. Local CR, regression checks, audit alignment and packets authorized. Normative change and cloud impact still require separate approval.

## 5. Pending reviews / unresolved issues
- Independent review of **WP-01** and **M-001a**: PENDING. Current handoff `docs/reviews/2026-11-20-safe-cook-review-addendum.md` includes remediation scope. `agy models` exit 0 lists non-Opus candidates; current quota UNVERIFIED (21:24 quota is historical). No reviewer executed; no self-review treated as independent. Separate-turn qualified model/human review still needed.
- Audit catalog: 2 CONTRACT_DEFINED + 13 CONTRACT_DERIVED names (`reports/audit-action-catalog-review.md`), non-normative; scenario report corrected to Critical 4 / High 7 / Medium 2 (TEST_FAIL #10, NOT_TESTED #12); open: CLI key audit writer path (WP-08).
- 44 routes still `NOT_IMPLEMENTED` (`npm run check:release` must reach 0 before release).
- D-2: plan text 403 `ACCESS_FORBIDDEN` vs §C.3 → decide at WP-03.
- C-03 D1 budget (CR-01), C-01 cold start, Workers request quota not protected by M2.
- Audit append-only enforced by code/static test only; T3 365-day purge will need an allowlisted exception.
- H-1 residual: WP-05 must create `asset_generations` for each new upload.

## 6. Allowed next (local, no gate crossing)
- Further local preparation and tests on Miniflare; refine CRs/evidence; keep AI memory updated per slice.

## 7. NOT allowed without Owner approval
Promote migrations / write `docs/contracts/migrations/*` or a real manifest; edit normative docs beyond approved CR scope; start WP-02C/WP-03 officially; any Cloudflare resource or real D1 change; R2/Images/paid services; mark WP-01 ACCEPTED, DEL-03 PASS or any self-review as independent; Production changes.

## 8. Exact resume point - critical path
- Owner latest directive: prioritize functional implementation; stop peripheral batches. No functional handler currently READY. Latest application source b718338; evidence afe3ea0; intake HEAD69d8dff. Current documentation/memory HEAD is the commit containing this file, retrieve with git log -1.
- READY: existing review packets only (batch-E-review-inputs.json,41 pinned files). BLOCKED: WP-02C pending DEL-00/DEL-03; WP-03 is first functional package, pending DEL-00 and persistence/review chain; WP-04..10 depend downstream. OWNER_APPROVAL_REQUIRED: completed CR decision, bounded live feasibility measurements, DEL-03 written sign-off after valid independent review. Do not treat one approval as closure of all gates.
- Next Owner action1: READ-ONLY Dashboard inventory for khonggianxanh79.io.vn using CR-01 r2 exact checklist. Need WAF count/occupied slot/expression/threshold/period/action/duration/Skip, intended Worker/domain mapping, workers.dev/previews, DNS proxy/certificate/alternate hosts and existing-site impact. No token required, no Save/Deploy/toggle/config changes.
- Next Owner action2: distinct eligible model reviewer with actual UI/provider identity/quota evidence, or qualified human, reviews WP-01 (including61631f8/b718338) and seven-point M-001a packet. Fresh model-list check succeeds but quota remains UNVERIFIED; independent review PENDING. Owner DEL-03 sign-off only after review findings resolved; no promotion now.
- Next Owner action3: decide a bounded remaining WP-00 evidence scope (no M2 rerun by default) after inventory. Recommended direction preserves exact D1 content60/min+10/10s and lead3/10min+10/day beneath coarse M1. Measure content attempts A and all other writes W_other:4*A+W_other<=35000 warning,cap50000. No demonstrated 70k all-content solution; if required, separate architecture CR needed before execution. Also close representative CPU/RAM/traffic/T2/Resend/R2 proof; no free-service/cost assumption.
- Fresh this turn: analysis4/4 PASS; normative PASS; release FAIL44; intake hashes unchanged. Previous full suite145/145, not rerun for docs-only update. Skills ak-fix plus scout/debug/sequential-thinking/project-management. Gates remain CR-01 BLOCKED,DEL-00 NO-GO,DEL-03 PENDING,M-001a PROPOSED,DOD-L5 open,Production NO-GO.

## 9. Verification commands
`npm run verify` · `npm run check:release` · `npm run check:bundle` · `cd kgx-app && npm run verify` · `node scripts/phase0-spike/spike.mjs --dry-run` (no cloud).

## Controlled batch continuation
- Last completed batch: E. WP-01/local-integration prep: afe3ea0 adds three real Miniflare/Hono atomic rollback, assertion conflict and production-missing-handler regressions, plus 10-case blocked integration matrix and staging checklist; no business handler implemented. Full verify exit0 145/145 zero skipped; release exit1 44; bundle PASS raw568309/gzip58895. g8s forms PASS, font0, diff0, bounded secret patterns0, UTF8 PASS; four intake SHA hashes unchanged. Final review pin refreshed in batch-E-review-inputs.json, reviewers still PENDING. Changed files in afe3ea0 and final review/memory commit.
- Current authoritative progress: reports/batch-cook-progress.md. Next exact task: Owner supplies sanitized Dashboard WAF rule inventory and a qualified separate-turn reviewer with actual identity/quota or human; review refreshed E snapshot. Then resolve CR constraints and DEL-03 independently; no cloud or normative action before approvals.
- HEAD reference: AI Memory commit containing this file; obtain actual hash with git log -1.
- Working tree: three intake changes and prior log preserved; generated batch logs remain local/untracked. Preservation hashes: reports/batch-cook-preservation.json. Never stage intake files.
- Allowed: next independent local slice with clear contract, tests, evidence and memory. Forbidden: normative edits, cloud resource/config changes, costs, migration promotion, WP-02C/WP-03 unlock, self-signing independent review or release.

## Latest execution decision - 2026-11-20T23:28:37.3101304+07:00
SEQ-LOCAL-01 in the active Implementation Plan awaits a separate Owner signature. This supersedes the prior resume order for local development only upon signature. First verify WP-02C local persistence, then start WP-03 RED tests. WP-08 still requires RT-01. Latest application b718338, evidence afe3ea0, pre-turn HEAD 6ed8906. Current HEAD is the commit containing this entry. Prior dirty files preserved. Release still missing 44 handlers. Independent reviews PENDING. Cloud actions, promotion and deployments remain gated.

## Current handoff — 2026-11-20T23:37:19.4730232+07:00 — approved local sequencing
Supersedes older local start restrictions above. SEQ-LOCAL-01 APPROVED in 33e1779. Application b718338, integration evidence afe3ea0; repository HEAD is the memory commit containing this entry. Pre-existing dirty files and logs preserved. WP-01 implemented/tested, REVIEW_PENDING. WP-02C local checks passed on existing runner, remaining integrity case open. WP-03..09 have no newly completed packages. Release exit 1, 44 missing; verify exit 0, 145/145. WP-08 retains RT-01 gate.
Next exact step: select Gemini 3.8 Flash in a separate coding turn with sufficient verified quota, or explicitly authorize Codex as local coding worker. Start WP-02C RED regression for concurrent different SQL checksums at the same version, then verify atomic persistence and proceed to WP-03 per plan. No further sequencing signature needed. Independent WP-01 and M-001a reviews pending separate eligible reviewer. Codex did not act as formal verifier.
DEL-00 NO-GO, DEL-03 PENDING, M-001a PROPOSED, CR-01 BLOCKED (M1 preferred design), M2 FAIL / ROOT_CAUSE_UNCONFIRMED, HIGH-3 and DOD-L5 open, Production NO-GO. Local disposable integration authorized; cloud changes, real migrations, promotion, normative changes and staging/Production remain gated.

## Current — 2026-11-20T23:46:37.2142518+07:00 — WP-02C RED
Latest Owner routing override authorizes GPT-6.2-Astra cook and same-model review for local work; formal WP-01 and M-001a reviews remain pending. Pre-memory HEAD 07048d2; latest application b718338; current HEAD is the commit containing this entry. Prior unrelated dirty files retained plus one intentionally uncommitted RED test in packages/core-ts/test/d1-migration-runner.test.ts. No new handlers; release 44 missing. Verify 145 pass / 1 fail. WP-02C integrity blocker supersedes previous manual-worker handoff. WP-03 through WP-09 not advanced.
Next exact step: Owner decision on revising PROPOSED local migration inputs to create digest storage at U1. After approval, atomically persist digest with each unit, reject incompatible/missing provenance on retry, exercise identical/different concurrent manifests and recovery on pre-ledger DBs, rerun verify before proceeding. Preserve per-unit rollback. DEL-00 NO-GO, DEL-03 PENDING, CR-01 BLOCKED, M-001a PROPOSED, DOD-L5 open, M2 FAIL / ROOT_CAUSE_UNCONFIRMED, Production NO-GO. Only local disposable tests and approved edits; no cloud, promotion, real DB changes or gate signatures.


## Current — 2026-11-21T00:14:00+07:00 — WP-02C Fixed (358cab9) & WP-03 Auth Slice (347941b)
- **Latest code commits:** `358cab9` (WP-02C migration integrity remediation) and `347941b` (WP-03 Auth: `getCsrf`, `login`, `currentAdmin`, `logout`, RS256 JWKS verifier, `PrincipalResolver`, D1 atomic session/audit). Repository HEAD is the AI-memory commit containing this entry (`git log -1`).
- **Pre-existing dirty files preserved (NOT staged):** `scripts/reports-consistency.test.mjs`, `docs/plans/active/cr-01-r2-route-policy.json`, `scripts/cr01-route-policy.test.mjs`, plus local `reports/*.log`.
- **WP-02C status:** Local migration integrity bug (same-version different-SQL false success) **FIXED & VERIFIED ON MINIFLARE D1** (`151/151 PASS` at `358cab9`). `readiness_migration_checksums` with `unit_sha256` and immutability triggers now commits atomically with `U1` (`M-001 + M-001a r2`); losing race re-reads committed snapshot via `FULL OUTER JOIN` and rejects mismatched/missing digests (`APPLIED_CHECKSUM_DRIFT` / `LEGACY_CHECKSUM_UNVERIFIED`). **Status: IMPLEMENTED / TESTED (local), REVIEW_PENDING (NOT ACCEPTED; DEL-03 PENDING; M-001a PROPOSED).**
- **WP-03 status:** **IN_PROGRESS (local, REVIEW_PENDING).** Implemented real `getCsrf`, `login`, `currentAdmin`, `logout` handlers + RS256 JWKS verifier (P11 caps) + `PrincipalResolver` + atomic `ADMIN_LOGIN`/`ADMIN_LOGOUT` audit persistence (`347941b`). Full `npm run verify` exit 0 (`156/156 PASS`, 0 skipped, AST 17 files / 0 violations, normative PASS); `npm run check:release` exit 1 (`unimplemented: 40`, down from `44`); `npm run check:bundle` PASS (`582512B` raw / `62611B` gzip); `g8s` checks PASS (`0` traps).
- **Skills & Governance:** `ak-find-skills`, `ak:cook`, Spec Kit constitution, Repository Harness (read-only detected), `g8s doctor` / `--anti-pattern-catalog` / `--tdd-trap-check`, Kongming advisory context. Coding: Codex (GPT-6 family) + Antigravity (Gemini 4 Neon Medium). Independent review: **PENDING** (no self-review counted as independent).
- **Gates (unchanged):** `DEL-00 = NO-GO`, `DEL-03 = PENDING`, `CR-01 = BLOCKED`, `M-001a = PROPOSED`, `HIGH-3` / `ISSUE-02` / `ISSUE-03` / `DOD-L5` open, **`Production = NO-GO`**.
- **Next exact step:** Continue WP-03 under `SEQ-LOCAL-01`: write RED tests and implement (1) principal-split `Origin` + `sessions.csrf_hash` enforcement middleware (`RT-03`) for all admin writes (`POST`/`PUT`/`PATCH`/`DELETE`, incl. `createBulkImport` for `HUMAN_ADMIN` vs bypass for `SERVICE_TOKEN`), (2) `P12` D1 rate-limiting middleware (lead 3/10m + 10/d, content 60/m + 10/10s), and (3) runtime `principalResolver` binding in `packages/web/src/worker.ts`. Then proceed to WP-04.


## Current — 2026-11-21T00:34:00+07:00 — WP-03 Hardening Complete (1f2cd52) & WP-04 Public APIs (13cee68)
- **Latest code commits:** `1f2cd52` (WP-03 RT-03 Origin/CSRF guard, session rotation, D1 P12 rate limiter, runtime wiring) and `13cee68` (WP-04 Public Read APIs: `categories`, `homepage`, `listPublicProjects`, `publicProject`). Repository HEAD is the AI-memory commit containing this entry (`git log -1`).
- **Pre-existing dirty files preserved (NOT staged):** `scripts/reports-consistency.test.mjs`, `docs/plans/active/cr-01-r2-route-policy.json`, `scripts/cr01-route-policy.test.mjs`, plus `reports/*.log` (and local `reports/bundle-size.json`).
- **WP Status (local only, REVIEW_PENDING — NOT ACCEPTED):**
  - `WP-01`: IMPLEMENTED / TESTED (local), REVIEW_PENDING.
  - `WP-02C`: IMPLEMENTED / TESTED (local, `358cab9`), REVIEW_PENDING (`DEL-03 PENDING`, `M-001a PROPOSED`).
  - `WP-03`: **IMPLEMENTED / TESTED (local, `347941b` + `1f2cd52`), REVIEW_PENDING.** Full RS256 JWKS (P11 caps), `kgx_sid` sessions + atomic rotation + 30m/12h expiry, `RT-03` Origin + `sessions.csrf_hash` guard before body parse, Service Token 8-op guard, D1 P12 rate limiter (HMAC IP bucket, `/media/*` exempt), runtime `worker.ts` wiring.
  - `WP-04`: **IMPLEMENTED / TESTED (local, `13cee68` + `e07aea5`), REVIEW_PENDING.** 4 Public Read APIs + 2 Admin Homepage ops + 7 Admin Projects ops + 5 Public SSR routes (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug` obeying `DESIGN.md`, `Be Vietnam Pro`, `0px` radius, zero numeric prefixes, zero `Khái toán`).
  - `WP-05`: **IMPLEMENTED / TESTED (local, `89dcf58`), REVIEW_PENDING (`ISSUE-03` stays `OPEN`).** Streaming 20,000,000B multipart, static JPEG/PNG/WebP magic-bytes + `<= 40MP` / `<= 16384px`, 4 WebP variants, `PublicReferencePolicy` (404 unreferenced/DRAFT-only), Admin private variant, `DELETING` trigger component test.
  - `WP-06`: **IMPLEMENTED / TESTED (local, `1b321eb`), REVIEW_PENDING.** CSV v2 (`24` cols, reject `v1`, `<= 500` rows, formula-injection guard), Bulk JSON API (`OD-02=B`), principal-scoped `Idempotency-Key` & batch ownership isolation, 24h preview expiry, SSRF guard (`REMOTE_SOURCE_FORBIDDEN`).
  - `WP-07`: **IMPLEMENTED / TESTED (local, `627bda2`), REVIEW_PENDING (`ISSUE-02` stays `OPEN`, `HIGH-3` static check PASS).** `submitLead` (VN phone, idempotency, honeypot `NOTIFICATION_SUPPRESSED` + 409 retry), `RT-06` tombstone/12m Inbox filter, `RT-02` `contact-email-last-error.ts` single writer (`check-high3-provenance.mjs` 40 files / 0 violations).
  - `WP-08`: **IMPLEMENTED / TESTED (local under `SEQ-LOCAL-01` + conditional `RT-01A`, `55abc2f`), REVIEW_PENDING (`WP-02B`/`DEL-03` pending).** `packages/cli-delete` Ed25519 signer + `ops-inbox-deletion.ts` processor (`LEAD_DELETED_SUPPRESSED` via `RT-02`, `RT-06` immediate hide, `<= 1KiB` ledger, `LEAD_DELETION_REQUESTED` audit).
  - `WP-09`: **IMPLEMENTED / TESTED (local, `55abc2f`), REVIEW_PENDING.** Cron `T1` dispatcher (`RT-02` 429->UNKNOWN), `T3` retention/GC (`RT-04` 5 `task_kind`, `GC-05` `IMPORT` pin protection, allowlisted T3 365d `audit_entries` purge), `T4` backup/restore (`BM-09` tamper fail-closed + `R-16`), `worker.ts` `scheduled()`.
  - `WP-10`: **PARTIAL (Local Parts A–D ready; Cloud Staging / Production BLOCKED / NO-GO).** Added `wrangler.staging.example.toml` (4 staggered Cron Triggers, `workers_dev=false`), `docker/security-lab/` (`docker-compose.yml` validated `config -q` PASS, `mock-servers.mjs`, `run-security-lab.mjs`), and `reports/asvs-5.0.0-matrix.md`. Cloud parts E–F remain `BLOCKED` on `DEL-00`, `DEL-03`, `CR-01`, `DOD-L5-01..04`, and Owner credentials.
- **Verification:** `npm run verify` exit 0 (**181/181 PASS**, 0 skipped, AST 38 files / 0 violations, normative PASS); `node scripts/verify-local-workerd-runtime.mjs` **PASS** (real compiled Worker bundle inside `workerd` V8 isolate + D1); `wrangler deploy --dry-run -c wrangler.staging.example.toml` **PASS** (`739.29 KiB / gzip 95.64 KiB`); `node scripts/check-high3-provenance.mjs` PASS (40/40); `npm run check:release` **PASS (`unimplemented: 0`)**; `npm run check:bundle` PASS (`758744B` raw / `98529B` gzip); `g8s doctor --tdd-trap-check` PASS (`0` traps). Docker container run: **NOT RUN** (Docker Desktop daemon not running on Windows host).
- **Skills & Governance Used:** ClaudeKit Engineer / AgentKit (`ak:atoz`, `ak-find-skills`, `ak:test`, `ak:cook`, `ak:fix`), Spec Kit (`.specify/memory/constitution.md`, `AGENTS.md`), Repository Harness (`scripts/bin/harness.exe` & `harness.db` read-only), `g8s doctor --tdd-trap-check`, Kongming `--advice` checkpoints respected (independent reviewer still `PENDING`).
- **Gates (unchanged):** `DEL-00 = NO-GO`, `DEL-03 = PENDING`, `CR-01 = BLOCKED`, `M-001a = PROPOSED`, `HIGH-3` (runtime staging pending; static PASS), `ISSUE-02`/`ISSUE-03`/`DOD-L5` open, **`Production = NO-GO`**.
- **Next exact step (Owner / Independent Reviewer):** (1) Separate-turn independent review of `WP-01..WP-09` & 7-point `DEL-03` (`M-001a r2`) + `RT-01A` formal sign-off; (2) Owner Dashboard WAF inventory & bounded `DEL-00` (`CR-01`) feasibility closure; (3) Authorize `WP-10` Docker `workerd` security lab & ephemeral Cloud Staging once `DEL-00`/`DEL-03` pass.
