# CR-2026-11-20-02 — DEL-03 remediation: H-1 legacy-media backfill, H-2 safe codes, M-1 explicit allowlist

- Status: **PROPOSED — NOT APPROVED.** No normative document, contract or existing migration was modified.
- Owner direction (WP-02B, 2026-11-20): H-1 must be fixed before promoting for populated DBs; H-2 approved in principle (CR required); M-1 explicit 5-code list chosen.
- Evidence: `scripts/wp02a/d1-local-remediation.test.mjs` (Miniflare **D1 local**), `scripts/wp02a/migrations-rt01a.test.mjs` (SQLite copy), `reports/wp-02a-del03-independent-review.md`.

## H-1 — Populated-DB upgrade (`MEDIA_REFERENCE_INVALID` on legacy refs)
- **Proposed artifact:** `sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill.sql` (new PROPOSED file; M-001..003 untouched).
- **Mechanism:** insert one `asset_generations(asset_id, 'legacy-v1', 'ACTIVE')` per existing `media_assets` row without a generation; `transaction_assertions` proves every media has an ACTIVE generation; idempotent (insert-if-missing); no UPDATE/DELETE of existing data; legacy rows not GC-eligible (`unreferenced_since` NULL).
- **Mandatory apply rule:** 001a in the **same atomic batch** as M-001 (D1 batch = transaction, verified locally).
- **D1-local evidence:** reproduced the block with M-001 alone; with M-001+001a in one batch → legacy `sort_order` edit OK, new placement of legacy media OK, `foreign_key_check` = 0, protection still rejects unknown and `DELETING` media; no-op on fresh DB; no duplicates on re-evaluation.
- **Residual:** application code (WP-05) must create the `asset_generations` row for every new upload — tracked for WP-05.

## H-2 — Safe codes outside TDD §C.3
Proposed additions to TDD §C.3 (job/notification error class, not HTTP response codes):

| Code | Meaning | Writer (single module, HIGH-3) | Retryable via `retryNotification` |
| :--- | :--- | :--- | :---: |
| `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW` | Provider outcome ambiguous (408/409/429/5xx/timeout/lost response, 23h window exceeded, restore cancel) | `contact-email-last-error.ts` | No (409 `NOTIFICATION_NOT_RETRYABLE`) |
| `PROVIDER_REJECTED_400`, `_401`, `_403`, `_404`, `_422` | Explicit, non-ambiguous provider rejection with error body | same | Yes |
| `NOTIFICATION_NOT_STARTED` | Day-90 carry when no attempt ever started (R-18) | same | Yes |
| `LEAD_DELETED_SUPPRESSED` | Lead deleted/expired → notification suppressed | same | No |

Places that must reference the same list after approval: TDD §C.3, TDD §M (G1–G4 block + retry predicate), M-001 triggers (already explicit), future `contact-email-last-error.ts` and `check-high3-provenance.mjs`.

## M-1 — Explicit 5-code allowlist instead of `LIKE 'PROVIDER_REJECTED_4%'`
- **Why:** `LIKE` accepts `PROVIDER_REJECTED_408`, `_409`, `_429` — all *ambiguous/retryable* outcomes that must stay in the UNKNOWN class (TDD §E.8 R-xx). D1-local test proves `'PROVIDER_REJECTED_409' LIKE 'PROVIDER_REJECTED_4%' = 1`.
- **Proposed normative change:** replace `LIKE 'PROVIDER_REJECTED_4%'` at TDD §M lines 924, 931 and 950 with `IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422')` (M-001 already uses this list).
- **Regression evidence (D1 local):** each of the 5 codes lets G2 purge a PERMANENT attempt and G3 purge the intent; `408`, `409`, `429`, `PROVIDER_REJECTED_4`, `500`, `NOTIFICATION_SUPPRESSED`, `NULL` are rejected with `ATTEMPT_OUTCOME_NOT_CARRIED`.

## Approval asks (WP-02B)
1. Approve 001a as the populated-DB companion of M-001 (same batch) → then DEL-03 can be re-assessed for populated DBs.
2. Approve the H-2 code table into TDD §C.3.
3. Approve the M-1 text change in TDD §M.
After approval: apply the text changes, re-run `verify-normative-sources.mjs` (TDD hash is not pinned; SoW/DoD citations must stay valid), then promote with `manifest.sha256` at WP-02B.
