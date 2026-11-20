# 2026-11-15 - Cloudflare performance validation

Explicit approval covered disposable Worker/D1 deployment, bounded benchmark and cleanup with a $0.10 usage budget. Existing source and canonical fixtures were reused. Harness quota/abort defects and the null serializer were corrected with regressions; no application refactor, new endpoint or stack change was made.

New smoke passed 9/9. The run completed 51 trials and aborted one update trial on a 10-second client timeout; 20 trials, including mixed traffic, were not run. It recorded 6,542 measured requests: 6,541 successes and one timeout. Aggregate success was 99.9847%; the aborted trial achieved 98.33%. Indexed and create/update p95 exceeded the proposed SLOs. Decision: NO-GO for this tested origin/location/load, without attributing the failure to a verified runtime or application defect.

CPU/wall and client latency use different populations and were not subtracted to invent a cause. Per-trial D1 counts/SQL latency remain NOT_AVAILABLE where windows include resets; separate observations are retained. Estimated usage upper bound was $0.066277, not an invoice; billing access was denied.

Active version/DB identity and 48 raw trials were independently checked before cleanup. All 52 trials were recalculated after cleanup; this order deviation is disclosed. At 2026-11-15T05:02:09.325Z cleanup verified staging absent and all five old Workers plus both databases preserved. A final independent check confirmed preservation and unchanged application/schema hashes; fresh auth remained 13 PASS. No external publishing was performed.

[Report](../../reports/KGX-PERFORMANCE-VALIDATION.md) | [Decision](../../reports/KGX-GO-NOGO.md) | [Deployment guide](../SANDBOX_DEPLOYMENT.md)
