# CR-2026-11-20-01 — Public-read rate limiting via Workers Rate Limiting binding (M2)

- Status: **PROPOSED — NOT APPROVED** (no TDD/SDD/OpenAPI/schema change made). Decision point: WP-03 gate.
- Owner direction (2026-11-20): prefer M2 for content read routes; keep durable limiting for lead and sensitive operations.
- Evidence: `reports/c03-m2-vs-d06c-analysis.md`, `reports/phase0-spike-receipt.json` (rows_written = 2/upsert).

## Proposed change (normative text to be updated only after approval)
| Document | Current | Proposed |
| :--- | :--- | :--- |
| TDD §E.11 P10–P12 | Public read 60/min + 10/10s, D1-backed `rate_limit_windows` | Public read 60/min + 10/10s enforced by **Workers Rate Limiting binding (M2)**, key = trusted client IP, 0 D1 writes |
| TDD §E.11 P10–P12 | Lead 3/10min + 10/day, D1 | **Unchanged** (D1 durable); optional M2 10 s burst pre-check before D1 |
| TDD §E.9 | M2 only for `/media/*` fallback | M2 also for content read routes; `/media/*` rule unchanged (M1 preferred) |
| ADR 2026-11-16 §4 | D-06c conditional fallback | D-06c remains dormant fallback for lead buckets only |
| OpenAPI / schema / CSV | — | **No change** (`429 RATE_LIMITED` already in §C.3) |

## Security impact
- Approximate, per-location, eventually consistent counting → a client spread across colos can exceed 60/min; acceptable for read anti-abuse, not for business quotas (lead stays durable).
- Does not protect the Workers request quota (same caveat as §E.9 for media).
- Binding failure: **fail-open for reads + alert**, **fail-closed for lead** (proposal — Owner to confirm).

## Free-plan limits
- Binding available on Workers Free; `period` ∈ {10, 60} s only.
- D1 budget: read routes 0 rows; lead ≤ 4 rows/attempt.

## Fallback
If M2 is rejected or unavailable: D-06c (merge windows → 2 rows/request) — only viable if content traffic ≤ 25.000 req/day (C-04); otherwise C-03 stays FAIL and the envelope must be re-negotiated.

## Acceptance (after approval)
WP-03 unit/integration tests (binding stub + D1 lead buckets); WP-10 Staging 2A `429` negative tests; C-03 re-measured on staging ≤ 35.000 rows/day at envelope.
