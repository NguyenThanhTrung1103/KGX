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

Gaps noted (not added, out of scope): DoD lists no audit event for project create/update other than slug, media upload, or service-token bulk import creation — consistent with DoD; no code added for them.

## 2. Scenario report (ak:scenario, one-shot) — audit writer, DB errors, M2 spike
Dimensions analyzed: Authorization, Input Extremes, Timing, Error Cascades, Data Integrity, Compliance, Integration, Business Logic. Skipped: User Types (single admin), Environment (server-side only), Scale (bounded batches), State Transitions (covered by migration tests).

| # | Dimension | Scenario | Severity | Expected behaviour | Covered by |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | Compliance | PII (phone/email/name) placed in audit summary | Critical | Rejected before batch (`AUDIT_*`) | `d1-audit-writer.test.ts` |
| 2 | Compliance | Bearer token in a status field | Critical | Rejected (UPPER_SNAKE only) | same |
| 3 | Data Integrity | Audit insert fails, mutation succeeds | Critical | Whole batch rolled back | same |
| 4 | Timing | Two concurrent publishes, same revision | High | 1 mutation + 1 audit row | same |
| 5 | Data Integrity | Code path issues UPDATE/DELETE on `audit_entries` | High | Static test fails | same |
| 6 | Error Cascades | D1 FK/UNIQUE/syntax error | High | 500 `INTERNAL_ERROR`, log `DB_*`, no SQL | `db-error-handling.test.ts`, `contract-guard.test.ts` |
| 7 | Error Cascades | D1 locked/overloaded | Medium | 503 `DATABASE_BUSY`, **no automatic retry of writes** | `db-error-handling.test.ts` (no-retry test) |
| 8 | Input Extremes | Identifier injection via table name | Critical | Allowlist throws | `d1-batch-runner.test.ts` |
| 9 | Authorization | M2 spike Worker called without token | High | 403 | m2 spike |
| 10 | Business Logic | M2 10 s / 60 s limits exceeded | High | 429 after limit, approximate | m2 spike (real Cloudflare) |
| 11 | Integration | Rate-limit binding unavailable | High | Fail-closed 503 (our handler) | m2 spike `/broken` (simulated binding error) |
| 12 | Integration | Cross-colo inconsistency | Medium | Approximate counting documented | NOT_TESTED (single client location) |
| 13 | Error Cascades | Spike cleanup with expired token | High | `CLEANUP_UNVERIFIED`, never PASS | `cleanup.test.mjs` |

Summary: Critical 5 · High 6 · Medium 2 · Low 0 · Total 13.
