# C-03 Analysis — M2 (Workers Rate Limiting binding) vs D-06c (window merge)

- Date: 2026-11-20 · Status: **ANALYSIS — no code/contract change made** · Author/reviewer: Claude Opus 5.5 (self-review, NOT INDEPENDENT)
- Inputs: measured `meta.rows_written = 2` per `rate_limit_windows` upsert (WP-00B, real D1, n=40); TDD v2.4 §E.9 (M1/M2), §E.11 P10–P12, §H.5/§H.5a; ADR 2026-11-16 §4/§6; SoW C-03/C-04 (L2 = 50.000 rows written/day, L3 alert 35.000; Workers 50.000–70.000 req/day).

## 1. What the normative baseline says today
| Source | Rule |
| :--- | :--- |
| TDD §E.11 P12 | Lead **3/10min + 10/day** per trusted-IP bucket; public read **60/min + 10/10s burst** on content routes (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`, `/api/v1/public/*`, `/sitemap.xml`); D1-backed (`rate_limit_windows`). |
| TDD §E.9 + ADR §4 | **M2 is approved only for `/media/*`** (fallback when no Custom Domain). |
| TDD §E.11 + ADR §4 | **D-06c** (merge two windows into one row/IP/minute, *modifies `rate_limit_windows`*) approved conditionally, only when measured writes exceed the alert threshold. |

## 2. Measured cost (worst case, per request)
Public read = 2 windows (60/min + 10/10s) = 2 upserts × 2 rows = **4 rows/request**. Lead = 2 windows (10min + day) = 4 rows/attempt.

| Option for public read | Rows/request | Requests/day that fit L2 50.000 | At 70.000 content req/day |
| :--- | :---: | :---: | :--- |
| Baseline P12 (D1, 2 windows) | 4 | 12.500 | 280.000 → **FAIL** |
| D-06c (1 merged row) | 2 | 25.000 | 140.000 → **FAIL** |
| **M2 binding** | **0** | unlimited (D1) | 0 → **PASS** (D1 budget) |

Conclusion: **D-06c alone cannot satisfy C-03** at the approved traffic envelope unless content traffic ≤ 25.000 req/day (C-04 still unmeasured). Only M2 removes per-request D1 writes on read routes.

## 3. M2 fit per route (Cloudflare docs, 2026-11-20: binding available on Workers Free; `period` must be 10 or 60 s; counters per location, approximate/eventually consistent)
| Route class | Limit | M2 can express it? | Recommendation |
| :--- | :--- | :---: | :--- |
| Public read (content routes) | 60/min, 10/10s | **Yes** (periods 60 and 10) | **M2** — but approximate per-colo counting |
| Lead `submitLead` | 3/10min, 10/day | **No** (period > 60 s) | **Keep D1 durable** (≤ 4 rows/attempt); optional M2 burst pre-check (e.g. 10 s) in front to cap abuse before D1 writes |
| `/media/*` | per §E.9 | Yes | M1 (Custom Domain zone `khonggianxanh79.io.vn` exists, Free) else M2 — unchanged |
| Admin (Access-protected) | not in P12 | n/a | unchanged |

Worst-case lead D1 cost: even 2.000 lead attempts/day × 4 = 8.000 rows (< 35.000 alert). Distributed abuse from many IPs remains a residual risk; D1 write exhaustion must fail closed (503) without losing committed leads.

## 4. Gaps / risks of M2 for content reads
1. **Accuracy:** per-colo, eventually consistent → a client hitting several colos can exceed 60/min; acceptable for read anti-abuse, not for business quotas.
2. **Does not protect Workers request quota** (requests still invoke the Worker) — same caveat TDD already records for `/media/*`.
3. **Binding failure behavior** must be decided: fail-open (availability) vs fail-closed (abuse) for reads — security decision for Owner/WP-03.
4. Key choice: trusted client IP (`CF-Connecting-IP`) → no PII stored (binding keeps no data in D1).

## 5. Contract / gate impact
- OpenAPI, `schema.sqlite.sql`, CSV: **no change** for M2. D-06c **would** change `rate_limit_windows` (schema → Level-3 + migration review).
- **But** applying M2 to content read routes changes the approved design in **TDD §E.11 P12 / §E.9** (M2 is scoped to `/media/*`). That is a normative design change → **Owner Change Request required before WP-03 implements it.** No document was edited here.

## 6. Proposed CR (for Owner decision at the WP-03 gate)
"P12 public-read limits (60/min, 10/10s) are enforced with the Workers Rate Limiting binding (M2, 0 D1 writes); lead limits (3/10min, 10/day) remain D1-durable in `rate_limit_windows` with an optional M2 burst pre-check; D-06c stays a dormant fallback." Acceptance: WP-03 tests + WP-10 Staging 2A `429` negative tests; C-03 re-measured on staging.
