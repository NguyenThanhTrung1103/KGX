# Audit Action Catalog Review (DOD-L3-07) + Scenario Report

- Date: 2026-11-20T21:20+07:00 · Scope: `packages/core-ts/src/adapters/d1/audit-writer.ts` (`AUDIT_ACTIONS`, 15 codes) · Reviewer: Claude Opus 5.5 (author) — **self-review, not independent**
- **No normative document was changed.** Action *names* below that are not literally in a contract are implementation identifiers only.

## 1. Mapping (TDD v2.4 / SDD v1.4 / DoD v1.0.4)
| # | Action code | Business event | Normative source | Classification |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `LEAD_NOTIFICATION_SUPPRESSED` | Honeypot suppresses lead notification (admin_id NULL, no PII) | TDD §E.3a:387 (literal), DoD L3-07 (literal) | **CONTRACT_DEFINED** |
| 2 | `LEAD_DELETION_REQUESTED` | Signed CLI apply creates deletion request | TDD §E.12:509 (literal), DoD L3-07 (literal) | **CONTRACT_DEFINED** |
| 3 | `ADMIN_LOGIN` | Admin session bootstrap (`login`) | DoD L3-07 "`login`" | **CONTRACT_DERIVED** (event normative, name not) |
| 4 | `ADMIN_LOGOUT` | `logout` | DoD L3-07 "`logout`" | CONTRACT_DERIVED |
| 5 | `ADMIN_SESSION_REVOKED` | Session revocation | DoD L3-07 "thu hồi phiên" | CONTRACT_DERIVED |
| 6 | `ADMIN_RECOVERED` | Admin recovery | DoD L3-07 "khôi phục Admin" | CONTRACT_DERIVED |
| 7 | `CLI_KEY_ROTATED` | Change Ed25519 CLI key | DoD L3-07 "đổi … khóa CLI Ed25519"; TDD §E.12:504 "Đổi/thu hồi khóa … ghi audit" | CONTRACT_DERIVED |
| 8 | `CLI_KEY_REVOKED` | Revoke Ed25519 CLI key | same as #7 | CONTRACT_DERIVED |
| 9 | `PROJECT_PUBLISHED` | `publish` | DoD L3-07 "`publish`" | CONTRACT_DERIVED |
| 10 | `PROJECT_UNPUBLISHED` | `unpublish` | DoD L3-07 "`unpublish`" | CONTRACT_DERIVED |
| 11 | `PROJECT_SLUG_CHANGED` | Slug change | DoD L3-07 "đổi `slug`"; TDD §D.3:312 "update revision/audit" | CONTRACT_DERIVED |
| 12 | `HOMEPAGE_SECTION_UPDATED` | Homepage edit | DoD L3-07 "sửa `homepage`" | CONTRACT_DERIVED |
| 13 | `IMPORT_CONFIRMED` | Import `confirm` | DoD L3-07 "`confirm` import" | CONTRACT_DERIVED |
| 14 | `LEAD_STATUS_CHANGED` | Lead NEW ↔ PROCESSED | DoD L3-07 "đổi trạng thái lead"; SDD:386 "Ghi audit thay đổi trạng thái" | CONTRACT_DERIVED |
| 15 | `NOTIFICATION_RETRY_REQUESTED` | Manual notification retry | DoD L3-07 "manual retry notification"; TDD:168 "Manual retry … ghi audit" | CONTRACT_DERIVED |

Result: **2 CONTRACT_DEFINED, 13 CONTRACT_DERIVED, 0 IMPLEMENTATION_ONLY, 0 UNJUSTIFIED.** Every code maps to a normative event; the 13 derived *names* are not contract and must not be cited as such. If the Owner wants stable names in the contract, a CR should add the catalog to TDD (e.g. §D.3) — **not done**.

Conflict check (2026-11-20 21:50, self-review — independent review PENDING):
- No code changes business meaning or carries data: all 15 are fixed UPPER_SNAKE identifiers; summaries are allowlisted (no free text) → no PII/security conflict found.
- `CLI_KEY_ROTATED` / `CLI_KEY_REVOKED`: TDD §E.12:504 says key change = Worker configuration update + audit, but no runtime path writes that audit yet (who/when is undefined) → **open design question for WP-08**, not a naming conflict.
- `ADMIN_SESSION_REVOKED` / `ADMIN_RECOVERED`: DoD lists "thu hồi phiên/khôi phục Admin" as one item; split into two codes is an implementation choice, not a contract.
- Catalog not extended; names remain non-normative until a CR adds them.

Gaps noted (not added, out of scope): DoD lists no audit event for project create/update other than slug, media upload, or service-token bulk import creation — consistent with DoD; no code added for them.

## 2. Scenario report (ak:scenario, one-shot) — audit writer, DB errors, M2 spike
Dimensions analyzed: Authorization, Input Extremes, Timing, Error Cascades, Data Integrity, Compliance, Integration, Business Logic. Skipped: User Types (single admin), Environment (server-side only), Scale (bounded batches), State Transitions (covered by migration tests).

| # | Dimension | Scenario | Severity | Expected behaviour | Result status | Evidence |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | Compliance | PII (phone/email/name) placed in audit summary | Critical | Rejected before batch (`AUDIT_*`) | TEST_PASS | `d1-audit-writer.test.ts` (local) |
| 2 | Compliance | Bearer token in a status field | Critical | Rejected (UPPER_SNAKE only) | TEST_PASS | same |
| 3 | Data Integrity | Audit insert fails, mutation succeeds | Critical | Whole batch rolled back | TEST_PASS | same (Miniflare D1) |
| 4 | Timing | Two concurrent publishes, same revision | High | 1 mutation + 1 audit row | TEST_PASS | same (Miniflare D1) |
| 5 | Data Integrity | Code path issues UPDATE/DELETE on `audit_entries` | High | Static test fails | TEST_PASS | same (static scan) |
| 6 | Error Cascades | D1 FK/UNIQUE/syntax error | High | 500 `INTERNAL_ERROR`, log `DB_*`, no SQL | TEST_PASS | `db-error-handling.test.ts`, `contract-guard.test.ts` |
| 7 | Error Cascades | D1 locked/overloaded | Medium | 503 `DATABASE_BUSY`, no automatic retry of writes | TEST_PASS | `db-error-handling.test.ts` (fake D1 error message; real D1 busy NOT_TESTED) |
| 8 | Input Extremes | Identifier injection via table name | Critical | Allowlist throws | TEST_PASS | `d1-batch-runner.test.ts` |
| 9 | Authorization | M2 spike Worker called without token | High | 403 | TEST_PASS | real Cloudflare, `reports/m2-spike-receipt.json` |
| 10 | Business Logic | M2 10 s / 60 s limits exceeded | High | 429 after limit | **TEST_FAIL** | real Cloudflare: 12/12 and 10/10 allowed, 0 × 429 |
| 11 | Integration | Rate-limit binding unavailable | High | Fail-closed 503 | TEST_PASS | **simulated only** (missing binding → our handler 503); real Cloudflare binding failure NOT_TESTED |
| 12 | Integration | Cross-colo inconsistency | Medium | Approximate counting documented | **NOT_TESTED** | single client location (SIN) |
| 13 | Error Cascades | Spike cleanup with expired token | High | `CLEANUP_UNVERIFIED`, never PASS | TEST_PASS | `cleanup.test.mjs` (fake API) |

Status legend: TEST_PASS = executed and passed; TEST_FAIL = executed and failed; NOT_TESTED = not executed; TEST_COVERED = test exists but not executed in this evidence set (none here).
Correction (2026-11-20 21:50): the earlier summary "Critical 5 · High 6" was a counting error; the table itself was unchanged. Root cause: manual tally; prevented by `scripts/reports-consistency.test.mjs`.

Summary: Critical 4 · High 7 · Medium 2 · Low 0 · Total 13. Results: TEST_PASS 11 (of which #11 simulated only), TEST_FAIL 1 (#10), NOT_TESTED 1 (#12).
