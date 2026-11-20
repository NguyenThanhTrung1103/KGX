# C-03 / R1 rate-limiting alternatives after the M2 FAIL (decision support, no architecture change)

- Date: 2026-11-20T21:50+07:00 · Inputs: `reports/m2-failure-investigation.md`, `reports/c03-m2-vs-d06c-analysis.md`, TDD §E.9/§E.11, SoW C-03/C-04/C-05, Cloudflare docs (Free WAF rate limiting: 1 rule/zone, 10 s period, 10 s mitigation, counted per IP)
- Read-only zone check: `GET /zones/{id}/rulesets/phases/http_ratelimit/entrypoint` → **403/10000** on both zones (OAuth token lacks WAF read scope) ⇒ current M1 rule usage on `khonggianxanh79.io.vn` is **NOT_VERIFIED**.

| Criterion | A. M2 (after cause fixed) | B. D1 + D-06c | C. M1 WAF rate limiting |
| :--- | :--- | :--- | :--- |
| Contract compliance | Needs CR-01 TDD change (M2 is §E.9 media-only today) | D-06c **changes `rate_limit_windows`** → schema change, Level-3 + migration review | Already in TDD §E.9 (M1 default for `/media/*`); using it for content routes needs a CR text change, no schema change |
| Security / accuracy | Measured: did **not** stop bursts (FAIL); approximate, per colo | Exact, durable per bucket | Edge-enforced per IP, before the Worker runs; Free = 10 s window only, so "60/min" can only be approximated as a 10 s burst rule |
| Workers Free compatibility | Binding available on Free | Yes | Free plan: 1 rule per zone (shared with `/media/*` if both use it) |
| D1 write quota | 0 | 2 rows/request → fits only ≤ 25.000 content req/day (C-04 unmeasured; envelope up to 70.000 → FAIL risk) | 0 |
| Workers request quota | Not protected | Not protected | **Protected** (blocked requests never invoke the Worker) |
| Availability | Fail-closed on binding error → 503 for public pages | D1 contention/write exhaustion → 503 | No Worker dependency; WAF outage = no limiting (fail-open at edge) |
| Cost | $0 | $0 | $0 (Free rule) |
| Operational complexity | Low code, but unverifiable behaviour | Migration + window logic + cleanup in T3 | Dashboard/API rule management; requires Custom Domain route (zone exists, Free plan) and production traffic on that domain, not `workers.dev` |
| Bypass risk | High for bursts (measured) | Low (IP spoofing mitigated by trusted `CF-Connecting-IP`) | `workers.dev` hostname bypasses zone WAF unless disabled; IPv6 / many IPs |

## Recommendation (for Owner decision — nothing changed)
**C + B-lite layered design:**
1. **M1 WAF rule** on the production Custom Domain as the primary edge limiter for content routes (and keep TDD §E.9 media policy), with `workers_dev = false` in production so the zone WAF cannot be bypassed. Because Free allows only **1 rule per zone**, one rule must cover both content routes and `/media/*` (expression on path prefixes) — needs a CR and C-05 measurement.
2. **Lead (R2)** stays D1-durable and exact (current TDD P12, ≤ 4 rows/attempt) — unchanged.
3. **M2** optional best-effort inside the Worker only after an instrumented re-run proves useful enforcement; never the sole control.
4. **D-06c** stays a dormant fallback (schema change) only if M1 cannot be used.

Gates: CR text change (TDD §E.9/§E.11) needs Owner approval; any WAF rule creation needs explicit Owner approval and a token with WAF scope; C-05 must be measured on the zone.
