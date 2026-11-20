# WP-01 and M-001a — current independent-review handoff

Status: **PENDING; no independent review executed this turn.** Execution agent: OpenAI Codex (GPT-6 family per session instructions; exact provider model/version not exposed). Reviewer: none. No self-review counted as independent.

**Historical Batch E review pin:** `reports/batch-E-review-inputs.json`, source/evidence HEAD `afe3ea0`. Supersedes Batch B pin after WP-01 patches `61631f8` and `b718338`, plus E boundary tests. Full local verify 145/145 exit 0 (includes preserved intake drafts); release exit 1, 44 handlers. Readiness detail: [Batch E checklist](batch-E-integration-readiness.md). No independent acceptance or quota proof added.

## Availability evidence

`agy models` on 2026-11-20 returned exit 0, listing Gemini 3.8 Flash, Gemini 4 variants, Claude Sonnet 5.5, Opus 5.5 and GPT-OSS 120B. This verifies model identifiers are listed, not quota, eligibility or a successful independent review. The earlier 21:24 quota snapshot is historical and was not refreshed by this command. Current quota is UNVERIFIED, not newly confirmed exhausted. No external reviewer CLI session, background agent, model switch or new login was started.

Owner permits considering a reviewer other than Opus. Candidate: a separately selected Gemini reviewer or qualified human, distinct from Opus author. Model list alone does not authorize a reviewer to sign DEL-03. Keep manual separate-turn review; record actual identity/provider evidence and quota at that time. No forced fallback or independence claim.

WP-02C revision 2 adds ordered file and unit digests and supersedes the original M-001a and M-003 inputs for this local review. The updated packet identifies the exact files and the checks required for legacy databases. [Revision 2 packet](../../reports/m001a-review-packet.md)

## Concrete packet and scope

- WP-01: [original packet](WP-01-independent-review-packet.md). Review `git show fc63f58` plus remediation commits `6cce236` and subsequent relevant changes to `packages/web`, `packages/core-ts`, generated contract and checks through the pinned evidence commit in AI Memory. Do not review only the original foundation diff. D-1 release block, D-2 contract discrepancy, D-3 body limit and D-4 bundle/cold-start caveats remain in scope.
- M-001a: [packet](../../reports/m001a-review-packet.md), [DEL-03 pack](../../reports/del03-evidence-pack.md). Historical revision 1 SHA-256 `c9e8656612eba5d9338cda4aafa7528c0c73baac786159a8d42a8e7e368f77c2`; verify from source before reviewing. Include same-unit M-001 + M-001a atomic application, fresh/populated fixtures, idempotency, failure rollback, FK/CHECK/enum, index/write amplification, D1 compatibility, append-only/no-PII ledger, recovery and Owner sign-off: all seven TDD E.11 points. Real-cloud D1 behavior remains NOT_TESTED.
- No migration promotion or acceptance from local tests. Reviewer records each point PASS/FAIL/NOT_TESTED with command exit codes and precise source references; Owner sign-off remains separate.

## Non-destructive local commands

```text
git status --short
git log -1 --format=%H
git diff 74b382b..HEAD -- packages/web packages/core-ts scripts
Get-FileHash sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill.sql -Algorithm SHA256
npm run verify
node --test scripts/wp02a/*.test.mjs scripts/migration-runner/*.test.mjs packages/core-ts/test/d1-migration-runner.test.ts
npm run check:release
```

Release check is expected to fail while 44 route handlers are unimplemented. Do not relax it. Dependencies already exist: no install required for these commands. Any generated evidence writes must be inspected before committing. Never run cloud spike, migration promotion, deployment, or a paid dependency as part of review.

## Audit catalog checkpoint

The pre-existing uncommitted `scripts/reports-consistency.test.mjs` catalog check ran successfully this session: 15 implementation codes match the review table; the two CONTRACT_DEFINED literals exist in TDD. Thirteen derived names remain implementation choices. This is mechanical consistency, not independent semantic sign-off. CLI key rotation/revocation audit writer remains an open WP-08 design item; DOD-L3-07 has component evidence only, HIGH-3 provenance gate remains open.

## Batch B refresh and independent sign-off form

Fresh `agy models` and `agy help models` both exit 0. Help exposes model listing only, no quota flag or supported quota command. No connected session tool exposes Antigravity provider quota. Therefore **actual quota UNVERIFIED / reviewer execution BLOCKED**, not quota-exhausted. Earlier reset dates cannot be used as fresh evidence. No credentials scraped, undocumented provider API called, account permission changed or external reviewer launched. The remaining action is a separate reviewer turn with actual provider/UI identity and quota evidence (or qualified human). A listed model is not verified available quota.

Review input snapshot `reports/batch-B-review-inputs.json` pins the evidence commit and SHA-256 of tracked application sources/tests, contracts and proposed migrations. Any later source change requires a refreshed pin and review of its diff. Three intake drafts are deliberately excluded from this provenance snapshot, though local verify currently includes their tests.

| DEL-03 point (TDD E.11) | Required source/evidence | Independent finding |
| --- | --- | --- |
| 1 canonical overlap/conflict | schema v2.1.0, canonical upgrade, all proposed SQL | PENDING |
| 2 FK/CHECK/enums | job states/types, populated DB, foreign_key_check | PENDING |
| 3 predicates/index write amplification | SQL indexes + rows_read/rows_written; real D1 not measured | PENDING |
| 4 D1 batch compatibility and atomicity | same-unit M-001/M-001a, failure rollback; no FK disable | PENDING |
| 5 fresh/populated/idempotence/rollback | local D1 tests and snapshot/restore rehearsal | PENDING |
| 6 append-only ledger/no PII/P01–P12 | triggers, 1KiB cap, RT-01A conditional assumptions | PENDING |
| 7 independent report then Owner approval | reviewer identity, reviewed SHA, command exits, signed result | PENDING |

WP-01 reviewer must separately record IMPLEMENTED/TESTED/REVIEW_PENDING/ACCEPTED, preserve D-1 release failure, resolve or explicitly track D-2, and verify fail-closed principal handling and PII-safe logs. Reviewer findings must include relevant later error-handling patches, not certify a historical snapshot as current.
