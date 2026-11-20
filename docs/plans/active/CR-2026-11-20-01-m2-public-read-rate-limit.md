# CR-2026-11-20-01 — Public-read rate limiting via Workers Rate Limiting binding (M2)

> Historical revision 1. Current proposal: [revision 2 — M1 + D1](CR-2026-11-20-01-r2-m1-d1.md). Owner selected direction C for research only; CR-01 remains BLOCKED. Earlier M2 directions below are historical, not current authorization.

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
- **No fail-open default is proposed.** Binding-failure behaviour per risk class is listed below and needs explicit Owner approval.

## Route risk classification (updated 2026-11-20 16:30)
| Class | Routes | Limit (TDD P12) | Mechanism proposed | Exactness | On limiter failure (proposal) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R1 Public read | `/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`, `GET /api/v1/public/*`, `/sitemap.xml` | 60/min + 10/10s per IP | M2 binding (0 D1 writes) | Approximate, per colo | **Option A (recommended): fail-closed `503 DEPENDENCY_TIMEOUT` + alert**; Option B fail-open + alert only with Owner sign-off |
| R2 Public write (lead) | `POST /api/v1/public/leads` | 3/10min + 10/day per trusted IP | D1 `rate_limit_windows` (durable, exact) + optional M2 10 s pre-check | Exact | **Fail-closed** `503`, lead not committed, client may retry (idempotency key) |
| R3 Admin / Service Token | `/api/v1/admin/*`, `/admin/*` | not in P12 (Access + session/CSRF) | unchanged | n/a | unchanged (Access fail-closed) |
| R4 Media | `/media/*` | TDD §E.9 | M1 WAF (zone exists) else M2 | Edge / approximate | unchanged by this CR |

## Worst-case quota (Workers Free, L2 caps)
| Scenario | D1 rows written/day | Verdict |
| :--- | :---: | :--- |
| 70.000 content req/day, baseline P12 (2 windows × 2 rows) | 280.000 | FAIL (cap 50.000) |
| Same, D-06c merged window | 140.000 | FAIL |
| Same, **M2 for R1** | **0** | PASS |
| Lead abuse: 1.000 distinct IPs × 3 attempts/10min × 144 windows/day, capped by 10/day/IP → 10.000 attempts × 4 rows | 40.000 | **Above L3 alert 35.000, below cap** → needs M2 burst pre-check or WAF; documented residual risk |
| Normal lead volume (≤ 70 emails/day P04 → ~100 attempts) | ~400 | PASS |
Workers request quota (L2 70.000/day) is NOT protected by M2 for any class: an attacker can still burn Worker invocations; mitigation requires M1/WAF on a Custom Domain (C-05).

## Free-plan limits
- Binding available on Workers Free; `period` ∈ {10, 60} s only.
- D1 budget: read routes 0 rows; lead ≤ 4 rows/attempt.

## Fallback
If M2 is rejected or unavailable: D-06c (merge windows → 2 rows/request) — only viable if content traffic ≤ 25.000 req/day (C-04); otherwise C-03 stays FAIL and the envelope must be re-negotiated.

## Acceptance (after approval)
WP-03 unit/integration tests (binding stub + D1 lead buckets); WP-10 Staging 2A `429` negative tests; C-03 re-measured on staging ≤ 35.000 rows/day at envelope.

## Status update — 2026-11-20T19:40+07:00 (Owner decision 16:36)
- **Direction APPROVED (conditional):** M2 for R1 public-read routes only; **R1 fail-closed `503 DEPENDENCY_TIMEOUT`** when the binding errors (code exists in TDD §C.3); R2 lead **fail-closed** with D1 durable limits; R3 admin/service token unchanged (no fail-open); R4 media unchanged.
- **Still CONDITIONAL / BLOCKED — normative TDD text NOT changed yet**, because these Owner conditions need real Cloudflare evidence that is not approved to run now (no new Cloudflare resources):
  1. Binding behaviour on Workers Free (10 s / 60 s periods per route) — NOT_TESTED.
  2. Cross-colo consistency — NOT_TESTED (documented as approximate per Cloudflare docs).
  3. Availability impact of R1 fail-closed — analysis only (binding outage ⇒ public pages 503); needs Owner acceptance after measurement.
- Worst-case D1 writes: see table above (lead abuse 40.000/day > L3 alert 35.000, < cap 50.000) — residual risk.
- Implementation target: WP-03 (blocked by DEL-00). TDD §E.9/§E.11 update will be proposed with the measurement evidence.

## Evidence — real Cloudflare M2 spike (2026-11-20T14:20Z, `reports/m2-spike-receipt.json`)
- Setup: 1 ephemeral Worker `kgx-spike-*` (no D1), Workers Free (Owner billing screenshot same day), bindings `RL10` (5 req/10 s) and `RL60` (5 req/60 s), single client, colo **SIN**. Cleanup: **CLEANUP_PASS** (strict list, pre-existing 5 Workers + 2 D1 unchanged).
| Test | Expected | Observed | Verdict |
| :--- | :--- | :--- | :--- |
| 12 sequential req / same key within 1.8 s on RL10 | ~5 allowed, rest 429 | **12/12 allowed, 0 × 429** | **NOT ENFORCED** |
| +2 req after 11 s (RL10) | allowed | 2/2 allowed | consistent with no enforcement |
| 10 req within 3.6 s on RL60 | ~5 allowed | **10/10 allowed** | **NOT ENFORCED** |
| +2 req after 11 s, same 60 s window | 429 | 2/2 allowed | **NOT ENFORCED** |
| Binding error (`/broken`, our handler) | 503 fail-closed | 3/3 × 503 | PASS (handler only, simulated binding error) |
| No token | 403 | 403 | PASS |
| Cross-colo consistency | — | single colo only | NOT_TESTED |
- **Interpretation:** within a fresh deployment and short bursts (≤ 24 requests over ~25 s), the binding allowed every request. Consistent with Cloudflare's documented "approximate, permissive, eventually consistent" counting and/or propagation delay of a new namespace, but the cause is **not proven**.
- **Impact on CR-01:** the Owner condition "không làm suy yếu yêu cầu chống lạm dụng" is **not met by evidence**: M2 did not stop short bursts. **CR-01 = BLOCKED (evidence FAIL)**; no TDD change. Options for Owner: (a) approve one more spike with sustained traffic (e.g. 2–3 min, warm namespace) to measure steady-state enforcement; (b) keep D1-durable limits for R1 with D-06c and accept C-03 envelope constraint (≤ 25.000 req/day); (c) M1 WAF rule on the existing zone (C-05) as the edge layer.
