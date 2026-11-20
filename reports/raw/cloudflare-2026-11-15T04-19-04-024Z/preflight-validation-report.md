# KGX Performance Validation

Status: AWAITING_RESOURCE_APPROVAL. Decision: **INSUFFICIENT EVIDENCE**.

## Executive summary
Existing assets were inspected directly. Prior results remain {"coreAuth":{"pass":7,"fail":0},"workersAuth":{"pass":6,"fail":0},"remoteSmoke":{"pass":9,"fail":0},"adversarial":{"PASS":112,"NOT_IMPLEMENTED":58,"NOT_TESTED":21,"ENVIRONMENT_BLOCKED":1},"cleanup":{"workerDeleteExitCode":0,"workerAbsent":true,"d1DeleteExitCode":0,"d1Absent":true,"protectedDatabasesPreserved":true}}. No discrepancy was found between the latest raw evidence and those totals. KGX-FULL-TECHSTACK-REPORT.md was not found. No new cloud resource, application change, or remote performance result exists in this workflow yet.

## Environment and deployment
Hono4.13.18; existing source is JavaScript ESM, not a new TypeScript implementation. Worker R0 + binding DB + ARCH=R0 will use the same application. Wrangler4.85.0; authenticated OAuth account selected without exposing identifiers. Five existing Workers and two protected D1 databases listed read-only. Proposed names are unused. workers_scripts:write /d1:write scopes present; creation not attempted. Billing subscriptions lookup403: current plan, monthly usage and charge headroom NOT_AVAILABLE. No billing change.

Today observed analytics: {"d1":{"httpStatus":200,"status":"AVAILABLE","totals":{"rowsRead":76,"rowsWritten":110}},"workers":{"httpStatus":200,"status":"AVAILABLE","totals":{"errors":0,"requests":18}}}. These snapshots can lag/sample and do not establish a hard realtime quota counter. The prior staging URL/UUID are historical and must not be reused.

## Methodology and workload definitions
See [machine plan](../sandbox-lab/performance/plan.json). Workloads: health, indexed public project detail, public list20, fresh lead create, existing job-complete update, deterministic80/20 read/create. VU1→5→10→20; 3 repeats; 30s measured +5s stagger ramp each; 120s warm-up per workload; cap0.5RPS/VU (10 offered RPS maximum). Reserve quota before every request/group. Run about55minutes including warm-ups and setup. No50–100VU.

Reuse exact200-project seed (180published/20draft,5categories), verified SHA256 5184fd1a9117b78812289154c53decb294076ada9559965cbac13312ceaf6021. No images are claimed. Reset mutable state before trials; reset writes are charged to budget but not timed. Keep one secret, payload shape, Origin, cache policy and load-generator host. Independent UUID per create is necessary to measure fresh writes. Update uses a400-job pool and refreshes leases outside timing; this is not project-edit performance. List has no cursor/page traversal: pagination NOT_IMPLEMENTED.

TDD departures: one Windows generator, bounded30s trials rather than10-minute BM-01; complete BM-06/media workload absent. Two-minute warm-up retained. LowVU trials yield few tail samples; report counts and flag unstable p99. A single first request after deploy does not prove isolate-cold behavior; true cold measurement NOT_AVAILABLE without controlled repeated starts. Physical generator city NOT_AVAILABLE; read-only trace observed egress country VN and colo SIN. Timezone/egress do not prove physical location. Record cf-ray colo, DNS/TLS setup and network notes per run.

## Table A — Local Sandbox
| Stack | Environment | p50 ms | p95 ms | p99 ms | RPS | Error % | Evidence |
|---|---|---:|---:|---:|---:|---:|---|
| A-node R1 | Windows loopback SQLite | 0.93 | 2.44 | 6.03 | 7883.48 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| B-workers-local R0 | Windows Miniflare/local D1 | 24.29 | 28.88 | 31.09 | 404.98 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| C-bun R1 | Windows loopback SQLite | 1.15 | 1.90 | 5.52 | 7421.40 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| D-go R1 | Windows loopback SQLite | 2.00 | 4.03 | 7.75 | 4466.56 | 0.00 | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |

Values are median per-run p50/p95/p99/RPS from three1s runs,10closed-loop clients; error% pools all requests. Historical requests alternate list/detail, with preexisting security/import/adversarial mutations. These are not paced remote workloads and not directly comparable. Evidence remains immutable.

![Local measured p95](KGX-LOCAL-P95.svg)

## Table B — Real Cloudflare Workers + D1
| Workload | VU | p50 | p95 | p99 | RPS | CPU | D1 Read | D1 Write | Error % |
|---|---|---|---|---|---|---|---|---|---|
| NOT_RUN — awaiting approval | 1/5/10/20 planned | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE |

[Remote CSV](KGX-CLOUDFLARE-BENCHMARK.csv) currently has a header only. There are no remote measured samples to plot. [Harness validation](KGX-LOCAL-HARNESS-VALIDATION.json) covers24workload/VU combinations with shortened local probes, not benchmark measurements.

## CPU, D1 and quota analysis
Client latency includes fetch through response body consumption; it is distinct from Worker CPU, Worker wall and D1 SQL execution. Query GraphQL by trial windows if fields/permissions permit. Missing CPU/wall/query latency becomes NOT_AVAILABLE. Do not divide or subtract unrelated quantiles to invent Hono/DB overhead. Existing adapter discards D1 meta; no adapter instrumentation is added without a demonstrated need. Analytics window metrics may be sampled/lagged and are labelled accordingly.

Local EXPLAIN confirms slug unique-index lookup, list via projects_public, and title diagnostic scan. Local rows-read evidence: indexed1, list20, unindexed diagnostic200. No remote index-vs-scan latency measured and no new endpoint will be added. Validate remote plans and D1 meta before the first benchmark group; derive conservative reservation bounds including index writes, reset and seed. Abort if unknown projection or next group exceeds budget.

Proposed hard workflow budgets:14000Worker requests,500000D1 reads,68000D1 writes,20MBstorage,incremental$0.10 maximum, no plan upgrade. Expected$0 on Free within limits; plan not verified. Current published Free allowances:100000requests/day,5millionreadrows/day,100000writtenrows/day,5GBaccountstorage. These budgets leave approximately86%/90%/32% nominal daily headroom before other traffic; verify fresh account analytics before each group. They are limits, not measured consumption. Paid marginal upper illustration at budget excluding already-existing subscription: requests$0.0042, read$0.0005, write$0.068, storage for20MBfullmonth$0.015, CPU NOT_AVAILABLE (10ms/request planning bound is a Free limit, not a measured CPU value). Stop rather than promise costs when plan/CPU usage cannot establish the approved cap. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

Daily medium-volume traffic is unspecified.10RPScontinuously means864000requests/day and would exceed Free request capacity; VU alone cannot prove30%production quota headroom. This diagnostic cannot establish a sustainable daily traffic model.

## Bottlenecks, scenarios, fixes and retest
No remote bottleneck has been measured. Hono routing overhead and D1 end-to-end call latency are NOT_AVAILABLE; health is only a combined network/Worker/routing baseline. Use [36-scenario review](KGX-PERFORMANCE-SCENARIOS.md). Prior missing auth config bug remains fixed; fresh npm run test:auth produced7+6PASS. No new application defect reproduced, so no production source refactor/fix. Review reproduced NaN/negative quota reservation bypass and negative-duration/phantom-request abort accounting in the new harness; fixed with finite nonnegative integer reservations, exact approved HTTPS origin checks, nonnegative aborted elapsed time and dispatched-request accounting. Local regression tests passed. Report generation now refuses to overwrite cloud deployment state or nonempty remote CSV. New harness startup issues resolved locally by explicit esbuild working directory and the existing local compatibility date2025-04-01 (pinned workerd cannot run2026-11-15). Remote compatibility remains2026-11-15. Local24combinations, quota reservation, fail-stop and arithmetic checks PASS. New harness/config work is not itself production validation.

## Limitations and Go/No-Go
Indexed GET p95≤200ms and write p95≤350ms are proposed trial SLOs, not results. No remote perf data, production auth/session conformance, complete pagination/CRUD, real images/restore or daily medium traffic model. Historical58NOT_IMPLEMENTED/21NOT_TESTED/1ENVIRONMENT_BLOCKED remain open. Success≥99.9% needs adequate samples; zero errors in a tiny run is not statistical proof. NoGO or conditionalGO is asserted from smoke alone. See [decision matrix](KGX-GO-NOGO.md).

## Architecture recommendation
Continue evaluating Workers R0+D1 as the provisional architecture. No fastest-stack claim or production readiness claim. Keep the existing implementation until a measured, reproduced bottleneck justifies a minimal fix; any fix needs before/after retest.

## Reproduction and cleanup
From workspace: node sandbox-lab/performance/preflight.mjs (read-only); npm --prefix sandbox-lab run test:auth; node --no-warnings sandbox-lab/performance/local-validate.mjs; node sandbox-lab/performance/report-local.mjs (regenerates pending-approval reports only; do not run over future remote evidence). Plan and runner are prepared. Do not execute historical staging-smoke.mjs. New staging deploy/reset/telemetry integration follows explicit resource approval and fresh ownership/quota checks. Preserve raw JSONL samples, group summaries and invalid runs before cleanup. Proposed cleanup is deletion of only the newly approved Worker and D1 after evidence/version/identity verification. No resources were created; cleanup currently NOT_APPLICABLE. Prior cleanup evidence remains separate. Local raw report links above are authoritative; no Git metadata exists at workspace root.

