# Session Handoff — KGX Architecture Studio (`docs/ai-memory/handoff.md`)

**Last Updated:** 2026-11-20T21:53+07:00
**Latest code/evidence commit:** `e477177` (scenario correction + consistency test; previous `9d687e4` M2 investigation)
**Repository HEAD:** the AI-memory commit that contains this file — check with `git log -1`. By design a commit cannot contain its own hash, so this file records the latest *code* commit only (no fix-up loops).
**Working tree:** clean after the AI-memory commit.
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
- **CR-2026-11-20-01 (M2)** — **BLOCKED**: real spike FAIL (12/12, 10/10 allowed); investigation **ROOT_CAUSE_UNCONFIRMED** (`reports/m2-failure-investigation.md`); spike tooling instrumented, not re-run. Recommendation awaiting Owner: layered M1 WAF + lead D1-durable + M2 best-effort (`reports/c03-alternatives-after-m2-fail.md`); WAF read scope missing (403/10000).

## 4. Owner decisions in force (2026-11-20)
Opus 5.5 codes (override of routing); WP-00A first; Option C hybrid local-first (order waiver only); WP-00B max 1 Worker + 1 D1 Free only; R2/Images deferred; CR-02 conditional approval (16:36); CR-01 direction with R1 fail-closed; keep DEL-00 NO-GO, DEL-03 PENDING, M-001a PROPOSED, WP-02C/WP-03 BLOCKED, Production NO-GO; AI memory mandatory after every slice.

## 5. Pending reviews / unresolved issues
- Independent review of **WP-01** and **M-001a**: REVIEW_PENDING (packets ready: `docs/reviews/WP-01-independent-review-packet.md`, `reports/m001a-review-packet.md`; 21:24 check: Gemini 1%, Opus/Sonnet/GPT-OSS 0%; resets 2026-11-25).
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

## 8. Exact resume point
1. `git status` (clean) and `npm run verify` (exit 0, **126 tests**); `npm run check:release` (exit 1, 44 routes).
2. When a non-Opus reviewer is available (≥ 2026-11-25 or a human): run WP-01 review (`docs/reviews/WP-01-independent-review-packet.md`) and M-001a review (`reports/del03-evidence-pack.md` §3).
3. With Owner sign-off on DEL-03: promote M-001..003 + M-001a with `manifest.sha256`, then official WP-02C using `packages/core-ts/src/adapters/d1/migration-runner.ts`.
4. WP-03 only after DEL-00 is closed and an Owner decision on CR-01 option (a)/(b)/(c).

## 9. Verification commands
`npm run verify` · `npm run check:release` · `npm run check:bundle` · `cd kgx-app && npm run verify` · `node scripts/phase0-spike/spike.mjs --dry-run` (no cloud).
