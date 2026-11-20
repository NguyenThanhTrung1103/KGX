# KGX performance scenario review

ak-scenario: one pass, all 12 dimensions relevant; 3 scenarios per dimension. Severity denotes consequence if the scenario fails, not a confirmed vulnerability. No application bug was inferred from latency or missing telemetry.

| # | Dimension | Trigger | Severity | Expected / mitigation | Evidence or status |
|---|---|---|---|---|---|
| 1 | User Types | Guest calls lab route | Critical | 401, no DB mutations | Prior auth and remote smoke PASS |
| 2 | User Types | Valid capability calls update | High | 200 only with current lease | Local harness PASS; remote pending |
| 3 | User Types | Untrusted bot floods public lead | High | Bounded load; production rate-limit gap disclosed | NOT_IMPLEMENTED in prior suite |
| 4 | Input Extremes | Malformed JSON lead | High | 400, zero writes | Prior security PASS |
| 5 | Input Extremes | Oversize payload | High | 413 and bounded allocation | Prior suite; no new load injection |
| 6 | Input Extremes | Filter SQL injection | Critical | Parameterized query; no extra rows | Prior security PASS |
| 7 | Timing | 20 paced concurrent users | High | No unexpected errors; tails recorded | Local harness PASS; remote pending |
| 8 | Timing | Request times out after commit | High | Stop, persist failure; never silently retry new UUID | Harness abort policy |
| 9 | Timing | Lease expires during update | High | 409; trial invalid, no fabricated write pass | Fixed lease refresh before trials |
| 10 | Scale | 200 projects with 180 published | Medium | Same seed hash and list20 results | Seed hash verified |
| 11 | Scale | Beyond first page | High | Cursor pagination measured only when implemented | NOT_IMPLEMENTED; LIMIT20 only |
| 12 | Scale | 50-100 VU requested | High | Require separate explicit approval | Not in plan |
| 13 | State Transitions | Reset between repeated create trials | High | Start with identical mutable table state | Remote reset required; quota included |
| 14 | State Transitions | Complete same job twice | High | Second completion409; not counted successful | Use unique pool index per trial |
| 15 | State Transitions | Process interrupted after deploy | Critical | Preserve target IDs/raw data; cleanup by exact identity | Approval/ownership gate |
| 16 | Environment | Local compatibility date unsupported | Medium | Document local2025-04-01 vs remote2026-11-15 | Confirmed tooling limitation; harness PASS |
| 17 | Environment | Generator network changes | High | Record location/colo; invalidate drifted run | Physical location NOT_AVAILABLE |
| 18 | Environment | Billing API denied | High | Do not infer Free plan or zero remaining bill | Confirmed403 |
| 19 | Error Cascades | Any quota error | High | Stop dispatch, preserve partial run | Stop policy; remote validation pending |
| 20 | Error Cascades | Any unexplained5xx | High | Stop group, diagnose before resuming | Local fault test PASS |
| 21 | Error Cascades | Quota reservation exhausted | High | Do not dispatch request beyond budget | Local budget test PASS |
| 22 | Authorization | Configured key absent/blank | Critical | 401 fail closed | 7 core +6 Workers regression PASS |
| 23 | Authorization | Wrong key or missing header | Critical | 401; no protected handler execution | Prior remote smoke PASS |
| 24 | Authorization | Cross-origin write with valid key | Critical | 403 | Prior remote smoke PASS |
| 25 | Data Integrity | Duplicate idempotency key | High | Same receipt; one lead/job | Prior remote smoke PASS |
| 26 | Data Integrity | Same key different payload | High | 409 | Prior remote smoke PASS |
| 27 | Data Integrity | Injected batch assertion failure | Critical | Lead/job rollback atomically | Prior security PASS; new staging retest pending |
| 28 | Integration | Response served from cache | High | Abort on HIT/STALE/UPDATING or missing no-store | Harness cache guard |
| 29 | Integration | GraphQL lacks CPU/D1 fields | Medium | NOT_AVAILABLE, no latency substitution | Permissions/field probe needed |
| 30 | Integration | Index vs scan comparison | Medium | Use EXPLAIN; do not add benchmark endpoint | Local indexed1/list20/scan200 rows |
| 31 | Compliance | Secret in output/evidence | Critical | Credentials captured in memory; omit values | Source review; no key persisted |
| 32 | Compliance | Production PII used as seed | Critical | Only synthetic fixed fixtures | Seed source verified |
| 33 | Compliance | Delete unrelated resource | Critical | Only workflow-owned staging IDs after approval | No resource created/deleted this workflow |
| 34 | Business Logic | Medium workload undefined per day | High | No production quota GO without traffic model | Daily volume NOT_AVAILABLE |
| 35 | Business Logic | Continuous10 RPS on Free | High | 864000 requests/day exceeds100000/day | Arithmetic capacity warning; not measured traffic |
| 36 | Business Logic | All local tests pass but remote not run | Critical | INSUFFICIENT EVIDENCE; no performance PASS | Current decision |

Summary: {"Critical":11,"High":21,"Medium":4}
Existing 58 NOT_IMPLEMENTED /21 NOT_TESTED /1 ENVIRONMENT_BLOCKED remain unresolved coverage; planned scenarios do not convert them to PASS.
