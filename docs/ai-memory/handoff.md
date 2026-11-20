# Session Handoff — KGX Architecture Studio (`docs/ai-memory/handoff.md`)

**Last Updated:** 2026-11-20T15:58:52.852Z
**Latest code/evidence commit:** afe3ea0ca99f4c0ee32254e7de2db809785f3106 (batch E). Latest production-source commit: b718338.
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

## 8. Exact resume point
1. Batches A?E complete within local authorization. See reports/batch-cook-progress.md and reports/batch-E-final-checks.json: full verify 145/145 exit 0, release exit 1 (44 handlers), bundle gzip 58,895 bytes PASS. Includes six tests from preserved intake drafts; not independent review.
2. Read current review snapshot reports/batch-E-review-inputs.json (source/evidence afe3ea0), superseding Batch B; include resolver-error and validation-privacy patches. WP-01 remains IMPLEMENTED/TESTED/REVIEW_PENDING, NOT ACCEPTED.
3. Actual reviewer quota remains UNVERIFIED: installed CLI lists models only. Next required action is a qualified separate-turn model/human reviewer with identity/provenance and current availability evidence. DEL-03 requires seven-point review and Owner written sign-off; migration files remain PROPOSED.
4. Obtain sanitized WAF Dashboard inventory: OAuth still lacks WAF read; do not repeat failed probes, expand permissions, request a token in chat or modify rules. CR-01 exactness/quota/shared-media-rule issues unresolved; no compliant 70k/day candidate demonstrated.
5. No independent implementation slice remains in the bounded batch backlog. WP-02C/WP-03 and downstream functional integration remain gated by DEL-00/DEL-03. HIGH-3 and ISSUE-02/03 remain open; DOD-L5-01..04 unclosed; Production NO-GO.

## 9. Verification commands
`npm run verify` · `npm run check:release` · `npm run check:bundle` · `cd kgx-app && npm run verify` · `node scripts/phase0-spike/spike.mjs --dry-run` (no cloud).

## Controlled batch continuation
- Last completed batch: E. WP-01/local-integration prep: afe3ea0 adds three real Miniflare/Hono atomic rollback, assertion conflict and production-missing-handler regressions, plus 10-case blocked integration matrix and staging checklist; no business handler implemented. Full verify exit0 145/145 zero skipped; release exit1 44; bundle PASS raw568309/gzip58895. g8s forms PASS, font0, diff0, bounded secret patterns0, UTF8 PASS; four intake SHA hashes unchanged. Final review pin refreshed in batch-E-review-inputs.json, reviewers still PENDING. Changed files in afe3ea0 and final review/memory commit.
- Current authoritative progress: reports/batch-cook-progress.md. Next exact task: Owner supplies sanitized Dashboard WAF rule inventory and a qualified separate-turn reviewer with actual identity/quota or human; review refreshed E snapshot. Then resolve CR constraints and DEL-03 independently; no cloud or normative action before approvals.
- HEAD reference: AI Memory commit containing this file; obtain actual hash with git log -1.
- Working tree: three intake changes and prior log preserved; generated batch logs remain local/untracked. Preservation hashes: reports/batch-cook-preservation.json. Never stage intake files.
- Allowed: next independent local slice with clear contract, tests, evidence and memory. Forbidden: normative edits, cloud resource/config changes, costs, migration promotion, WP-02C/WP-03 unlock, self-signing independent review or release.
