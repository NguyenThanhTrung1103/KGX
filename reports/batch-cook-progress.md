# Controlled batch Cook — 2026-11-20

Owner-authorized sequence A→E; High-Risk boundary is security design; tooling fixes are local. Actual agent OpenAI Codex; exact provider model/version not exposed. Reviewer none; developer checks are not independent verification. No application WP acceptance is implied.

| Batch | Done-means | Result |
| --- | --- | --- |
| A | Preserve initial dirty bytes, inspect bounded evidence for secrets/overclaims, repair proven tooling false-success, sync stale plan status | IMPLEMENTED/TESTED; 135/135, verify exit 0; release exit 1, 44 handlers |
| B | Pin both review packets, enumerate seven DEL-03 criteria, inspect actual availability interface; never fabricate quota | PREPARATION TESTED; 135/135, verify exit 0; independent review BLOCKED/PENDING |
| C | Local counterexamples and D1 arithmetic against unchanged P12; explicit feasibility result, no policy rollout | ANALYSIS TESTED; 139/139, verify exit 0; C-03/CR-01 remain BLOCKED |
| D | Reproduce/fix only proven WP-01 defects and regression-test contract behavior | IMPLEMENTED/TESTED, REVIEW_PENDING; D1 141/141, D2 142/142; release exit 1, 44 |
| E | Local-only fixtures/integration harness and staging checklist; blocked scenarios explicit, no false PASS | PREPARATION TESTED; 145/145, verify exit 0; staging/release BLOCKED |

## A — evidence hygiene

- Intake HEAD `0248bf3`. Three work items plus one prior log are byte-pinned in `batch-cook-preservation.json`; none is staged or edited by this work.
- Bounded secret scan: `batch-A-hygiene.json`, zero matched credential/private-key patterns in four WAF/M2 evidence files. This is not a universal PII/secret absence proof.
- Reproduced existing inventory predicate: complete but empty zone list returned READABLE. RED assertion exit 1. New classifier requires target domain and readable attachment inventories; 3 regression tests GREEN. No cloud probe rerun needed.
- The active plan header was stale (claimed no Cook before WP-00A). Synchronized execution status only; archived decisions and all normative requirements preserved.
- Full verify: 135/135 exit 0; release exit 1 with 44 missing handlers. Includes preserved dirty regression drafts. Local logs `batch-A-verify.log`, `batch-A-release.log` are not committed evidence artifacts.
- No model delegation: repository sequential routing and separate-turn independent review constraints take precedence over generic skill subagent defaults. No external installer or harness.db mutation.

## B — review preparation and contracts

- Both original packets point to current addendum and 38-file SHA-256 input snapshot. Seven DEL-03 criteria have explicit PENDING reviewer cells. No migration source changed/promoted.
- Corrected overclaim in DEL-03 evidence pack: old review was performed, but independence provenance is UNVERIFIED; not DONE independent review.
- Fresh `agy models` exit 0; `agy help models` exit 0, model-list interface only. No supported provider quota read mechanism exposed; actual quota UNVERIFIED. No credential scraping, undocumented API, external reviewer invocation or fabricated exhaustion. Independent review remains PENDING; separate qualified model/human turn required.
- Full verify exit 0, 135/135; release exit 1, 44 handlers. Blockers: WP-01 review; migration author/reviewer provenance; M-001a independent seven-point review; real D1/index amplification evidence; RT-01A handler proof later; Owner written sign-off. No auto-acceptance.

## C — local rate-limit validation

- Four analysis regressions (not a runtime limiter) cover long-window semantics, shared media/content collision, 70k quota envelope and actual local D1 row costs. Full verify 139/139 exit 0; release exit 1 with 44 handlers.
- Local Miniflare canonical rate table: new insert 2 rows written; repeated update 1; attempt preceding rejection also 1. No live D1 measurement/authorization inferred.
- Contract-preserving M1+D1 candidate retains both exact content windows and exact lead windows, but fails current 70k envelope (140k–280k counter writes before business work). No fully compliant solution demonstrated. Do not invent an accepted policy for implementation/tests; tests guard current requirements and reject unjustified equivalence.
- Existing dirty draft policy untouched. No WAF config, normative source, D-06c schema or production limiter changed. Feasibility details: `batch-C-rate-limit-feasibility.md`.

## D — foundation engineering

- D1: resolver errors previously escaped middleware finalization (500/503 had no no-store header/access log). Two RED regressions reproduced it; middleware now finalizes with safe error envelope/header/log, and never invokes a handler after resolver failure. Twenty targeted tests PASS; full verify exit 0 141/141. Commit `61631f8`, memory `0b23dc0`.
- D2: an arbitrary JSON property name was reflected into fieldErrors.path, allowing sensitive input in an error. RED regression confirms; unknown keys now point to the enclosing object. Required-property names remain schema-derived. Existing test updated to enforce omission of unknown input, not relaxed status/schema validation. Twenty-one targeted tests PASS; full verify exit 0 142/142, release exit 1 44. No normative contract or error codes changed.
- Public signatures, principal resolver algorithm, CSRF rules and production handlers unchanged. Production behavior changed only for error finalization and privacy-preserving path normalization. Independent WP-01 review must include these patches; not ACCEPTED.

## E — integration readiness and final checks

- Added three local Hono/D1 boundary tests: actual atomic constraint failure rolls back the earlier write and maps safe diagnostic logging, failed in-batch assertion returns 409 and leaves data unchanged, production composition remains 44 missing handlers. Canonical schema copied only to disposable Miniflare instances; no live DB, remote resource or proposed migration promotion.
- Prepared explicit ten-row integration fault/oracle/dependency matrix and staging prerequisite checklist in `docs/reviews/batch-E-integration-readiness.md`. Pending tests stay NOT_TESTED, not empty/skipped PASS placeholders. No full WP-09/workerd/cloud acceptance claimed.
- Full verify exit 0 **145/145** (0 skipped/fail); tsc/AST/normative PASS. `npm run check:release` exit 1, **44 missing handlers**. These totals include the six tests from preserved intake drafts; they are not committed by this work.
- Bundle dry-run exit 0: 568,309 raw bytes, 58,895 gzip, below 1MiB soft/3MB hard limits. No optimization needed by this evidence; cold-start CPU is still NOT_TESTED.
- Harness doctor exit 0 (A); g8s doctor, anti-pattern catalog and trap check exit 0. Font scan zero matches; diff check exit 0; AI Memory UTF-8 validated. Four preserved intake hashes identical, including prior log.
- Remaining work is gated: qualified independent review/Owner sign-off; WAF inventory/CR architecture resolution; real capability/runtime proof; official WP-02C/WP-03 and downstream implementation. No newly approved independent implementation slice remains in this bounded backlog. No resource, billing, staging or production operation executed.

## Commit index (AI Memory updated after each slice)

| Slice | Evidence/code | AI Memory |
| --- | --- | --- |
| A | `9d50ce9` | `54544fe` |
| B | `e7b695c` | `0ff0632` |
| C | `f5afb31` | `e218653` |
| D1 | `61631f8` | `0b23dc0` |
| D2 | `b718338` | `6c27840` |
| E | Commit adding this final integration section (see git log) | Final AI Memory commit containing review pin; no self-hash update loop |
