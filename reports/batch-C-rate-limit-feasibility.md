# CR-01 / C-03 — local contract feasibility

Status: **BLOCKED; no fully compliant 70k/day solution demonstrated.** This report proposes a contract-preserving candidate and quantifies its remaining failure. It does not approve a smaller workload, drop P12, activate D-06c, add infrastructure or change WAF.

## Actual local evidence

`node --test scripts/analysis/rate-limit-envelope.test.mjs`: 4/4 PASS, exit 0. Miniflare ephemeral D1, exact canonical `rate_limit_windows` definition copied in memory; no persistent/live DB touched. Observed `meta.rows_written`: new indexed bucket INSERT **2**, repeat counter UPDATE **1**, another attempt before rejection **1**. These local measurements are not real D1 billing proof. The historical real spike measured fresh bucket inserts only; applying 2 rows to every hot UPDATE was overly conservative, not a verified per-update cost.

| Scenario | Counter writes/day only | Result against KGX 50k cap / 35k warning |
| --- | ---: | --- |
| 70k new IP-window pairs, two windows, 2 rows/new bucket | 280k | FAIL |
| 70k repeated pairs, two windows, approximately 1 row/update after setup | at least about 140k | FAIL |
| 70k new pairs, one D1 window | 140k | FAIL |
| 70k repeated pairs, one D1 window | at least about 70k | FAIL |
| 8,750 attempts × four rows | 35k | Counter budget reaches warning with **zero** room for lead/job/audit/cleanup work |

These scenarios count all attempts that execute writes, not just accepted leads. New keys and denied-path handling matter. Actual totals must include indexes, assertions, business rows, jobs, audits, cron, deletion and cleanup. A pre-read reject can reduce writes for already-full buckets but does not cap new-IP traffic and requires atomic race proof. A rejected atomic batch is not proof that provider write accounting is refunded.

## Window semantics and shared rule

Counterexample fixture: ten requests at each of 9,999; 10,000; 20,000; 30,000; 40,000; 50,000; 60,000 ms. Every aligned 10s bucket has ten, but a rolling minute contains seventy. **Nuance:** exact 10/10s windows aligned with the same fixed-minute epoch imply at most 60 in that fixed minute. P12's deployed window alignment and globally exact WAF counters are not proven, so this implication cannot close acceptance. Do not silently strengthen P12 to rolling-window semantics or weaken it to edge approximation.

One Free rule combines all matching paths for an IP/datacenter. A synthetic page with one content plus twelve media requests exceeds a ten-request shared threshold despite legitimate content load. Raising it to twenty permits an eleven-request content burst. This is a concrete collision, not a measured production workload. Existing rule usage is UNKNOWN (403); no replacement permitted. Free does not offer per-path counting characteristics or a second rule to separate the buckets.

## Contract-preserving candidate and limits

Candidate for further approved investigation: **M1 coarse edge protection plus D1 atomic content 60/min and 10/10s, and D1 exact lead 3/10min + 10/day**. Keep auth/media authorization and failure policy unchanged; M2 never primary. This preserves rate requirements but presently **fails C-03 at the stated worst-case content envelope**. It is therefore a research candidate, not a deployable recommendation.

Reducing write frequency with conditional updates, merging counters via D-06c, changing the workload, adding a stateful service or loosening exactness would need separate design/approval/proof. No alternative is silently adopted. There is no evidence-backed solution satisfying all current quota, global exactness, media availability and 70k/day conditions in this slice. A concrete Owner decision can be made only with the trade-off visible: retain exactness and approve a bounded evidence experiment for a more efficient design, or explicitly renegotiate the constraint through CR. No paid upgrade is requested or presumed.

## Bypass, failure and rollout evidence still missing

Live receipt remains unchanged: active Free target zone, WAF unreadable, Worker routes/custom domains empty. This is not proof that every host bypass is absent. `workers_dev=false` and `preview_urls=false` must later be source-persistent and independently checked; no files changed to activate them. Domain, proxy, certificate, alternate host/Pages/preview/service binding, normalized-path and Skip-rule inventories remain required. A Host-header check does not stop invocation quota burn.

D1 business checks remain fail-closed; no fail-open policy approved. Edge failures/latency, shared-NAT/SEO/media impact and edge 429 envelope need measured evidence. No outage/rollback test on existing sites, new resource or M2 spike was run. CR r2 already contains snapshot/restore and containment prerequisites; do not enable an unprotected endpoint as rollback.

## Provider references checked 2026-11-20

- [WAF availability](https://developers.cloudflare.com/waf/rate-limiting-rules/): one Free rule, 10s, restricted expression/counting options.
- [Request rate calculation](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/): counters scoped to datacenter/location, no global exact counter; Worker subrequests may also count.
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/): row/index accounting and provider quotas; retain stricter KGX 50k writes/day.
- [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/): disabling must persist in deployment source; verify preview endpoints too.

No normative change; CR-01 BLOCKED, DEL-00 NO-GO, Production NO-GO. Tests are analysis regressions, not proof of a deployed rate policy.
