# KGX Performance Validation

Decision: **NO-GO for the tested origin, generator location and workload**. The execution safeguard stopped the run after an update request timed out. This is not a verdict that Workers or D1 is intrinsically unsuitable for KGX.

## Executive summary

Of 72 planned trials, **51 completed, one aborted and 20 were not run**. The 52 recorded trials contain **6,542 measured requests: 6,541 successes and one client timeout**, an aggregate observed success rate of **99.9847%**. All 12 indexed-read trials exceeded the proposed 200 ms p95 threshold; all completed create/update trials exceeded the 350 ms write threshold. The aborted update trial also failed the per-trial success threshold. These measured failures justify NO-GO even though the matrix is incomplete.

New staging smoke tests passed **9/9**. Historical results remain unchanged: core auth 7 PASS; Workers auth 6 PASS; prior remote smoke 9 PASS; adversarial 112 PASS and 0 FAIL, with 58 NOT_IMPLEMENTED, 21 NOT_TESTED and one ENVIRONMENT_BLOCKED. These results do not certify complete production security. No application source or architecture was changed.

## Environment and deployment

| Field | Value |
|---|---|
| Worker | kgx-perf-20261115-r0-worker |
| D1 | kgx-perf-20261115-r0-db |
| D1 UUID | b9385f61-cf10-472b-8801-092bbadba810 |
| Deployment version | 1250e74a-382c-418e-be60-ea5b5012d99e |
| Deployed UTC | 2026-11-15T04:19:36.632Z |
| Cleanup verified UTC | 2026-11-15T05:02:09.325Z |
| Application | Hono 4.13.18; existing JavaScript ESM; ARCH=R0; binding DB |
| Compatibility date | 2026-11-15 |
| Generator | Windows, Node v24.14.1; observed VN egress; physical city unverified |

All 6,541 received benchmark responses reported colo **SIN**. Direct D1 setup diagnostics identified the primary in **NRT**, APAC. This describes the observed path; it does not measure the contribution of each network segment. Source hashes, masked config and exact identities are retained in [evidence](KGX-DEPLOYMENT-EVIDENCE.json).

Cloudflare rejected a custom CPU limit on the Free plan, so the platform's 10 ms limit applied. That is a platform bound, not measured CPU consumption. Billing subscription lookup returned 403, leaving included monthly charge headroom and the final invoice unverified. No billing/plan change, TypeScript migration or new endpoint was implemented.

## Test methodology

The plan covers six existing workloads at 1, 5, 10 and 20 VU, in that order for each workload, with three repetitions. Each trial schedules 30 seconds of measurement after a 5-second staggered ramp; each workload has a 120-second warm-up. Pacing is 0.5 requests/s per VU, with at most 10 offered requests/s. Achieved RPS measures paced load delivery, not saturation capacity.

Setup, seed, reset and cleanup operations are excluded from latency and included in quota reservations. The same Windows host, secret, Origin, synthetic payload shape and no-store policy were used. Creates use unique idempotency keys to exercise fresh writes. Responses were checked for expected status/body and caching policy.

Client latency covers fetch through response body consumption. It is distinct from Worker CPU, Worker wall time and D1 SQL execution. CSV retains planned and actual elapsed durations. Telemetry covers ramp plus measurement; client statistics use measurement-phase requests only. Small low-VU samples make p99 unstable, and three short repeats do not establish statistical 99.9% reliability.

This is a bounded diagnostic rather than the full TDD ten-minute BM-01, BM-06/media or multi-region protocol. The first post-deploy request is separate and is not proof of an isolate-cold start.

## Workloads and dataset

Health measures the combined network/Worker/Hono baseline, not isolated routing cost. Indexed detail uses project-0 through project-99. List returns the first 20 published rows; cursor traversal is NOT_IMPLEMENTED. Create atomically writes a lead and job. Update uses existing job completion over a fixed 400-job pool with lease/state resets outside timing; it does not measure project editing.

The project seed matches the prior 200-project fixture: 180 published, 20 drafts and five categories. Twenty draft SQL NULLs were verified remotely. Mixed schedules four reads and one fresh create, but was never reached and has no measured result.

## Table A - Local Sandbox

| Stack | Environment | p50 ms | p95 ms | p99 ms | RPS | Error % | Evidence |
|---|---|---:|---:|---:|---:|---:|---|
| A-node R1 | Windows loopback | 0.93 | 2.44 | 6.03 | 7883.48 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| B-workers-local R0 | Windows loopback/Miniflare | 24.29 | 28.88 | 31.09 | 404.98 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| C-bun R1 | Windows loopback | 1.15 | 1.90 | 5.52 | 7421.40 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| D-go R1 | Windows loopback | 2.00 | 4.03 | 7.75 | 4466.56 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |

Values are medians of three one-second closed-loop runs with ten clients from immutable raw results. The request mix, mutable state and environment differ from the paced remote test. These numbers cannot rank local Node/Bun/Go against production Workers.

![Historical local measured p95](KGX-LOCAL-P95.svg)

## Table B - Real Cloudflare Workers + D1

| Workload | VU | Valid runs | p50 ms | p95 ms | p99 ms | RPS | CPU mean ms | D1 read | D1 write | Error % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| health | 1 | 3 | 77.88 | 1293.80 | 1293.80 | 0.50 | 0.52 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| health | 5 | 3 | 78.90 | 690.12 | 1337.64 | 2.50 | 0.63 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| health | 10 | 3 | 80.62 | 667.35 | 1298.72 | 5.00 | 0.50 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| health | 20 | 3 | 80.09 | 693.87 | 1310.99 | 9.86 | 0.46 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| indexed | 1 | 3 | 160.39 | 470.62 | 470.62 | 0.50 | 1.14 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| indexed | 5 | 3 | 168.72 | 761.49 | 1376.68 | 2.50 | 1.30 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| indexed | 10 | 3 | 166.42 | 777.75 | 2584.91 | 4.94 | 1.17 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| indexed | 20 | 3 | 159.00 | 759.23 | 1367.20 | 9.83 | 1.00 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| list | 1 | 3 | 159.65 | 475.74 | 475.74 | 0.50 | 0.86 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| list | 5 | 3 | 163.93 | 776.98 | 2597.53 | 2.50 | 1.18 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| list | 10 | 3 | 160.70 | 780.70 | 1963.72 | 4.96 | 1.03 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| list | 20 | 3 | 166.51 | 783.77 | 2563.87 | 9.87 | 1.13 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| create | 1 | 3 | 252.71 | 905.50 | 905.50 | 0.50 | 1.70 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| create | 5 | 3 | 258.63 | 908.37 | 1472.82 | 2.50 | 2.09 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| create | 10 | 3 | 258.05 | 893.36 | 5083.36 | 4.66 | 2.40 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| create | 20 | 3 | 261.57 | 875.75 | 2183.30 | 9.76 | 2.08 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |
| update | 1 | 3 | 165.96 | 482.33 | 482.33 | 0.50 | 0.87 | NOT_AVAILABLE | NOT_AVAILABLE | 0.00 |

Latency, RPS and CPU values are medians of the available complete per-trial values. The aborted trial remains below, in CSV/raw logs and in the chart, but is excluded from this complete-run aggregate. Attributable per-trial D1 rows/SQL time are **NOT_AVAILABLE** because telemetry windows include adjacent reset statements: health windows show two reads and update windows can include an 800-write reset. Separate raw-window CSV columns retain those observations without labelling them benchmark-only consumption.

The first four workloads each completed 12 trials. Update completed three 1-VU trials, then aborted at 5 VU, repetition 1. The remaining eight update trials and all 12 mixed trials were **NOT_RUN**; no zero metrics or passes were assigned to them.

**Aborted trial:** update VU5, repetition 1 recorded 60 measured requests: 59 successes and one timeout, or **98.33% success**. Its p95 was **1,394.29 ms**; p99 reached the approximately 10-second client cutoff. The timeout is right-censored: actual server completion time and whether the write committed are **UNKNOWN**. No HTTP 4xx, HTTP 5xx or quota error appeared in benchmark traffic. Expected negative smoke responses are separate.

![Measured remote trial p95, including aborted trial in orange](KGX-CLOUDFLARE-P95.svg)

See [CSV](KGX-CLOUDFLARE-BENCHMARK.csv), [evidence](KGX-DEPLOYMENT-EVIDENCE.json), the [raw directory](raw/cloudflare-2026-11-15T04-19-04-024Z/) and [analysis summary](raw/cloudflare-2026-11-15T04-19-04-024Z/analysis-summary.json).

## Performance analysis

| Workload | Complete trials | Complete-trial p95 range, ms | Median RPS at 20 VU | Median p95 at 20 VU, ms |
|---|---:|---:|---:|---:|
| Health | 12 | 386.59-1,301.04 | 9.86 | 693.87 |
| Indexed read | 12 | 462.94-1,367.94 | 9.83 | 759.23 |
| List | 12 | 467.55-814.71 | 9.87 | 783.77 |
| Create | 12 | 854.94-1,475.36 | 9.76 | 875.75 |
| Update | 3 | 472.43-799.93 | NOT_RUN | NOT_RUN |
| Mixed | 0 | NOT_RUN | NOT_RUN | NOT_RUN |

The first four workloads delivered roughly the offered 10 requests/s at 20 VU, while client tails remained high. Indexed p95 failed at every measured concurrency, as did completed write trials. Health also had substantial client tails, so the evidence does not attribute the entire delay to database queries. It does not isolate Hono overhead.

| Workload | Median per-window mean CPU, ms | Median per-window mean wall time, ms |
|---|---:|---:|
| Health | 0.51 | 0.81 |
| Indexed read | 1.14 | 83.54 |
| List | 1.04 | 82.56 |
| Create | 2.08 | 175.68 |
| Update | 0.87 | 87.21 |

CPU/wall telemetry is converted from microseconds and has a different population from client measurement statistics. These means do not demonstrate sustained CPU saturation, but cannot rule out rare spikes. Do not subtract unrelated means or quantiles to invent network, Hono or D1 overhead. A bottleneck cause was not verified.

Direct D1 setup diagnostics confirmed a unique slug-index lookup reading one row, list through projects_public reading 20 rows, and an unindexed diagnostic scanning 200 rows. Their single SQL durations were 0.1558, 0.2552 and 0.1359 ms respectively. These point samples show plans and row efficiency, not a statistically valid speed comparison or large-dataset benchmark. No new scan endpoint was added.

D1 queryBatchTimeMs measures SQL execution, not routing/network/queue duration. Window counts and means remain separate because adjacent setup/reset operations contaminate attribution. Empty or denied telemetry is NOT_AVAILABLE, never replaced with client latency. [D1 analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/).

## Quota and cost

The cumulative conservative dispatch ledger, including the cleaned-up first attempt and setup/reset estimates, reserved **7,664 requests, 181,149 D1 rows read and 47,264 rows written**. It protects the workflow budget rather than measuring exact billed consumption. Approved ceilings were 14,000 requests, 500,000 reads, 68,000 writes, 20 MB and $0.10 incremental usage.

Whole-workflow D1 analytics observed **55,541 reads and 30,395 writes** across both staging deployment attempts. Totals include setup/reset/benchmark operations and are adaptive or delayed observations, not exact invoiced usage. Raw windows and direct SQL meta remain separate from reservations.

The estimated marginal usage upper bound is **$0.066277**, below the approved $0.10. It uses reserved rows/requests, the platform 10 ms CPU bound and a conservative full month of 20 MB storage. It is not an invoice and excludes pre-existing subscriptions. Billing access remained denied; no plan or billing change occurred. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) | [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

Daily medium-workload volume is unspecified. Continuous 10 requests/s means 864,000 requests/day, beyond the 100,000 Free requests/day allowance. A burst test and account snapshots cannot certify 30% daily headroom at an undefined business volume.

## Scenarios, defects, fixes and retest

The [36-scenario review](KGX-PERFORMANCE-SCENARIOS.md) preserves existing coverage gaps. Local validation passed 24 workload/VU probes plus quota, abort and approved-origin regressions. Review reproduced quota-input and abort-accounting defects in the new harness; they were fixed and retested before timed execution. The fixture serializer's string 'null' was corrected to SQL NULL with a regression, and 20 draft NULLs were verified remotely. Cleanup status now depends on absence and preservation checks.

The first deployment's health request timed out at 10 seconds before any benchmark. Its evidence was preserved and resources deleted. One bounded retry remained within cumulative approval. The later update timeout triggered the safeguard and left 20 trials unexecuted. No application bug or root cause was verified, so no speculative application fix or architecture change was made.

## Go/No-Go and architecture recommendation

**NO-GO** applies to the tested origin, observed VN-egress/SIN response path, current configuration and paced workload. Indexed/read-write latency gates failed and one update trial failed its success gate. Aggregate success above 99.9% does not erase a failing trial or establish statistical reliability. Missing trials remain incomplete evidence.

Keep Workers R0 + D1 provisional. Investigate by correlating client/network traces with request-level platform and D1 timing, then reproduce the timeout under a separately bounded test. Any application change needs a verified cause and before/after measurement. These results do not prove another runtime faster or Workers intrinsically unsuitable.

Production sessions, CSRF/rate limiting, full CRUD/pagination, image/provider and DB-plus-media restore remain outside demonstrated coverage. Prior 80 unverified scenarios were not converted to PASS. See [decision matrix](KGX-GO-NOGO.md).

## Reproduction and cleanup

Review plan.json, execute-approved.mjs, report-remote.mjs, fixtures and raw samples. Historical configs contain deleted UUIDs/URLs; they are records, not live targets, and must not be automatically rerun. Future resource creation needs a newly approved target and fresh collision/identity checks. Secrets stayed in memory and were sent through stdin.

Active version and DB identity were independently checked before cleanup, and raw samples were persisted before deletion. Independent recalculation covered 48 trials before cleanup and all 52 after cleanup. This deviation from the requested verification order is disclosed. A final independent check also confirmed unchanged core/Worker/schema hashes and protected resource identities; fresh auth regression remained 13 PASS.

Cleanup at **2026-11-15T05:02:09.325Z** verified the owned Worker and D1 absent and all five old Workers plus both old databases preserved, including kgx-atelier-db and oopsla-db. The failed first attempt remains under previousAttempts in evidence. No resource from this workflow remains running.

