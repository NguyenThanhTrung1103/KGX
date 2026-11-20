# Performance preflight and local validation

The existing TDD, raw four-runtime results, canonical schema and prior staging evidence were inspected. Historical totals agree: core auth7, Workers auth6, remote smoke9, adversarial112PASS/0FAIL;80cases remain unimplemented, untested or environment-blocked.

Read-only Cloudflare checks confirmed authentication, Workers/D1 write scopes, five Workers and two protected databases. Proposed staging names are unused. Usage analytics were readable; billing was denied403, so plan and charge headroom remain unverified. No new cloud resource was created or deleted.

A bounded paced benchmark harness reuses the200-project dataset with the same seed hash and existing endpoints. Local Miniflare validation passed24workload/VU combinations. Review reproduced and fixed new harness defects in quota-input validation and ramp-abort accounting. Regressions now verify finite integer reservations, no negative durations or undispatched-request counts, exact approved origin and fail-stop behavior. Report generation protects future remote evidence from overwrite. Application source was not changed.

The pinned workerd cannot run compatibility date2026-11-15. Local validation retains the old2025-04-01 date; the deploy template keeps2026-11-15. No dependency upgrade was made.

Current decision: INSUFFICIENT EVIDENCE. Reports, measured historical local chart, header-only remote CSV and pending deployment evidence are in reports/. Resource creation and cleanup require the user's explicit approval. No external journal publishing was performed.
