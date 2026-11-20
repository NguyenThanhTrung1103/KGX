# KGX W3/W4 Scenario Saturation & Edge-Case Report

- **Mode:** `ak-scenario --saturation` (12 dimensions, 2 consecutive `0 new` iterations confirmed)
- **Production Gate:** `NO-GO` (`readinessProfile.productionEnabled === false`)
- **Composite Score:** `91.67%` (11/12 dimensions passed staging/local verification; `DIM-08 / KGX-EN02` remains `BLOCKED_W3_W4_CLOUD_RUNTIME` on Free-tier CPU P99 under mixed/cold load)
- **Local Multi-Runtime Evidence:** [KGX-W3-W4-SCENARIO-LATEST.json](file:///D:/VibeCode/KGX/reports/KGX-W3-W4-SCENARIO-LATEST.json) (`2026-11-15T16-10-33-827Z`: `11/11 PASS`)
- **Live Cloudflare Staging Evidence:** [KGX-W3-W4-CLOUDFLARE-LATEST.json](file:///D:/VibeCode/KGX/reports/KGX-W3-W4-CLOUDFLARE-LATEST.json) (`2026-11-15T16-10-58-152Z`: `PASS_STAGING_GATES`, `GATE-1..7 PASS`, `cleanup.status=VERIFIED`)

## Saturation Iterations

| Iteration | Scope | New Cases | Cumulative | Status |
| :--- | :--- | ---: | ---: | :--- |
| 1 | DIM-01..06 (Node + Miniflare adapter edge cases) | 9 | 9 | `DISCOVERY` |
| 2 | DIM-07..08 (Cloud adapters, fail-closed boot, multipart/rate-limiter CPU) | 3 | 12 | `DISCOVERY` |
| 3 | DIM-09..12 (Live Cloudflare Edge GATE-1..7 & external prerequisite probes) | 0 | 12 | `SATURATION_CHECK_1` |
| 4 | Full 12-dimension re-sweep after rate-limiter single-batch + GATE-7 fix | 0 | 12 | `SATURATED_CONSECUTIVE_ZERO_2` |

## Edge Cases & Code Fixes (`SCEN-01..11` & `KGX-EN02`)

| ID | Dimension | Status | Fix Target | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `SCEN-01` | `DIM-01` | `PASS_LOCAL` | [service.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/service.mjs) | Verified in Node-real-SQLite suite. |
| `SCEN-02` | `DIM-01` | `PASS_LOCAL` | [orchestrator.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/orchestrator.mjs) | Verified across bounded ticks in Node-real-SQLite. |
| `SCEN-03` | `DIM-02` | `PASS_LOCAL_EXTERNAL_BLOCKED` | [cloud-adapters.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/cloud-adapters.mjs) | Adapter contract passes locally; live Resend API blocked by MISSING_ENV_SECRET: RESEND_API_KEY. |
| `SCEN-04` | `DIM-01` | `PASS_LOCAL_AND_MINIFLARE` | [admin-composition.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/admin-composition.mjs) | Verified in Node-real-SQLite and Workers-Miniflare-D1-R2-KV. |
| `SCEN-05` | `DIM-03` | `PASS_LOCAL` | [csv-import.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/csv-import.mjs) | Verified in Node-real-SQLite. |
| `SCEN-06` | `DIM-04` | `PASS_LOCAL_AND_LIVE_EDGE` | [rate-limiter.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/rate-limiter.mjs) | Merged DELETE rate_limit_windows LIMIT 10 into single db.batch; verified in GATE-3-EDGE-RATELIMIT-LEADS. |
| `SCEN-07` | `DIM-05` | `PASS_LOCAL_AND_MINIFLARE` | [admin-composition.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/admin-composition.mjs) | Verified locally and in Miniflare; live R2 blocked on Dashboard enablement (10042). |
| `SCEN-08` | `DIM-05` | `PASS_LOCAL` | [admin-composition.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/admin-composition.mjs) | Verified in Node-real-SQLite. |
| `SCEN-09` | `DIM-06` | `PASS_LOCAL_AND_LIVE_EDGE` | [multipart.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/multipart.mjs) | Native haystack.indexOf verified in GATE-4-EDGE-MULTIPART-MEMORY (262225 bytes valid PNG streamed cleanly on Edge). |
| `SCEN-10` | `DIM-07` | `PASS_LOCAL_AND_LIVE_EDGE` | [worker.mjs](file:///D:/VibeCode/KGX/sandbox-lab/worker.mjs) | Live Edge GATE-7-EDGE-KGX-EN01-FAILCLOSED returned 503 UNSAFE_AUTH_COMPOSITION with no-store headers. |
| `SCEN-11` | `DIM-08` | `PASS_STAGING_WITH_EN02_FINDING` | [w3-w4-staging-gate.mjs](file:///D:/VibeCode/KGX/sandbox-lab/w3-w4-staging-gate.mjs) | Run 2026-11-15T16-10-58-152Z: GATE-1..7 PASS, cleanup VERIFIED, headroom requests=0.9156, rowsRead=0.9868, rowsWritten=0.5919. |
| `KGX-EN02` | `DIM-08` | `BLOCKED_W3_W4_CLOUD_RUNTIME` | [rate-limiter.mjs](file:///D:/VibeCode/KGX/sandbox-lab/readiness/rate-limiter.mjs) | Warm public burst hit p50=0.663ms/p99=0.756ms (n=2) in 2026-11-15T16-10-58-152Z, but fullSessionCpuTimeMs p95=30.057ms, p99=48.132ms (and prior burst n=19 hit p99=23.492ms). Production remains NO-GO until Paid Workers + full-cloud load test. |

## Live Cloudflare Telemetry Snapshot (`2026-11-15T16-10-58-152Z` vs `2026-11-15T16-04-57-011Z`)

- **Latest Run (`2026-11-15T16-10-58-152Z`):** `GATE-1..7 PASS`; `burstCpuTimeMs` (`n=2`): `p50=0.663ms`, `p95=0.756ms`, `p99=0.756ms`; `fullSessionCpuTimeMs` (`n=47`): `p50=7.63ms`, `p95=30.057ms`, `p99=48.132ms`; `headroom`: `requests=0.9156`, `rowsRead=0.9868`, `rowsWritten=0.5919`.
- **Prior Mixed-Burst Run (`2026-11-15T16-04-57-011Z`):** `burstCpuTimeMs` (`n=19`): `p50=4.838ms`, `p95=23.492ms`, `p99=23.492ms` (`> 10ms` Free-tier limit).
