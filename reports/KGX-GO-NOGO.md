# KGX production Go/No-Go

Decision: **NO-GO for the tested origin, location and paced load**. This is a deployment/workload result, not an intrinsic verdict on Workers R0 or D1.

Design update 2026-11-15: TDD v2.0 FINAL and TD-02 through TD-05 are approved design decisions, not new execution evidence. Before Production GO, verify the approved $0 operating envelope on actual account quotas: Worker CPU <=10ms for HTTP and Cron (JWT verification and Images orchestration measured separately from managed transform duration), D1 rows/storage, R2 total GB-month/operations/backups, Images transformation budget and Resend daily/monthly sends with >=30% headroom. No general 1,000 requests/minute Workers entitlement is inferred. Validate 20,000,000-byte image boundary, Access MFA/logout/recovery, retention deletion/restore and contract v2 conformance. Images service compute is not assumed to equal Worker CPU. Backup14days plus hard-delete<=7days can retain data in old backups for up to roughly21days after a deletion request; restore must apply deletion records before service. Paid upgrades require separate approval. Historical benchmark evidence below is unchanged.

The run recorded 51 complete trials and one aborted trial out of 72 planned. Twenty were not run, including all mixed traffic. Of 6,542 measured requests, 6,541 succeeded and one timed out. Aggregate observed success was 99.9847%, while the aborted update trial achieved only 98.33%. Latency failures independently justify NO-GO.

| Gate | Evidence | Result |
|---|---|---|
| Full matrix | 51 complete, one aborted, 20 not run | INCOMPLETE |
| Indexed GET p95 <= 200 ms | All 12 complete trials exceeded it; range 462.94-1,367.94 ms | FAIL |
| Create/update p95 <= 350 ms | All completed create/update trials exceeded it | FAIL |
| Success >= 99.9% | Aggregate 99.9847%; update VU5 repetition 1 was 59/60, or 98.33% | FAIL per trial; aggregate observed threshold met |
| No unexplained 5xx/quota errors | No HTTP 4xx/5xx/quota errors in benchmark; one 10-second client timeout | HTTP/quota checks clean; timeout unresolved |
| New smoke | 9/9 PASS | PASS for stated slice |
| Local auth | 7 core + 6 Workers PASS | PASS for stated scope |
| Production Critical/High disposition | Full conformance unresolved; no risk acceptance inferred | NOT DEMONSTRATED |
| At least 30% daily quota headroom | Daily business traffic unspecified; billing API denied | INSUFFICIENT EVIDENCE |
| Usage budget | Estimated upper bound $0.066277 against $0.10; not an invoice | Within projection |
| Cleanup | Owned resources absent; five old Workers and two old databases preserved | VERIFIED |

The timeout's server completion and commit outcome are UNKNOWN. It stopped execution, leaving update VU5 repetitions 2-3, update VU10/VU20 and all mixed trials NOT_RUN. Aborted/slow results remain in evidence, CSV and the chart.

Proceed with diagnosis rather than production rollout. Correlate network and request-level platform/D1 timing before proposing a minimal fix. Keep the architecture provisional; these results do not support a stack change or fastest-runtime claim. Production auth, full pagination/CRUD, media/provider and restore coverage still need evidence.

[Measured report](KGX-PERFORMANCE-VALIDATION.md) | [CSV](KGX-CLOUDFLARE-BENCHMARK.csv) | [Evidence](KGX-DEPLOYMENT-EVIDENCE.json)
