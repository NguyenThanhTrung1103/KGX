# Staging auth fix and deployment verification

Status: completed, 2026-11-15. Disposable staging resources were deleted after evidence was saved. No production endpoints or billing changes were used.

## Diagnosis and change

The `/lab/*` middleware in [core.mjs](../../sandbox-lab/core.mjs) compared the request header directly with the configured key. When both values were `undefined`, the comparison admitted the request. An empty configured key and empty header also passed. Before the fix, both reproductions returned **200 instead of the expected 401** from `/lab/counts`.

[worker.mjs](../../sandbox-lab/worker.mjs) passes `env.LAB_KEY` into the shared core. Removing `LAB_KEY` from config to use a secret exposed the missing-configuration condition. The guard now requires a string containing non-whitespace characters, then requires an exact header match. It preserves valid-key behavior, write-origin checks, public routes and response contracts. Review found no blocking issues.

## Verification

- [Core regression](../../sandbox-lab/auth-regression.mjs): 7 PASS covering absent, empty, invalid and whitespace-only configuration, plus absent, wrong and correct headers.
- [Workers regression](../../sandbox-lab/auth-worker-regression.mjs): 6 PASS through the bundled Worker and Miniflare, including missing configuration. Run both with `npm run test:auth` from `sandbox-lab`.
- [Local report](../../sandbox-lab/results/2026-11-15T03-43-27-007Z/REPORT.md): Node R1, Workers R0, Bun R1 and Go R1 all `MEASURED_SLICE_PASS`; 48 security checks passed across the four candidates.

Adversarial results from [results.json](../../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json):

| Candidate | PASS | FAIL | NOT_IMPLEMENTED | NOT_TESTED | ENVIRONMENT_BLOCKED |
|---|---:|---:|---:|---:|---:|
| Node | 29 | 0 | 14 | 5 | 0 |
| Workers local | 26 | 0 | 15 | 6 | 1 |
| Bun | 29 | 0 | 14 | 5 | 0 |
| Go | 28 | 0 | 15 | 5 | 0 |
| Total | 112 | 0 | 58 | 21 | 1 |

The remote staging run passed all 9 checks: health; missing, wrong and correct lab key; public projects; lead create/replay/conflict with atomic job count; project import/duplicate conflict/draft privacy; job claim/complete; cross-origin rejection.

## Deployment and cleanup evidence

See [evidence.json](../../sandbox-lab/results/staging-2026-11-15T03-45-43-692Z/evidence.json).

| Field | Recorded value |
|---|---|
| Started UTC | 2026-11-15T03:45:43.700Z |
| Deployment completed UTC | 2026-11-15T03:46:06.007Z |
| Finished UTC | 2026-11-15T03:46:21.578Z |
| Worker | `kgx-benchmark-20261115-worker` |
| Deployment/version ID | `ea201145-04a0-45cf-bbdc-e349d21155ef` |
| D1 | `kgx-benchmark-20261115-db` |
| D1 ID | `b8355d5c-e1a0-4fe1-80dc-b94f05acef5a` |
| Config | `ARCH=R0`, `workers_dev=true`, `LAB_KEY=[secret; never persisted]` |
| Schema SHA-256 | `99cd9238dde3dfa852b8ad285a644b2324fa5d1cf7832112a2b5b3fe3c7ecc88` |

Canonical schema application, secret storage and deployment each exited 0. Worker deletion and D1 deletion each exited 0; subsequent checks confirmed both absent. `kgx-atelier-db` and `oopsla-db` remained present with their original identities.

This verifies the experimental slice. No generic project update/delete API exists: resource cleanup does not constitute API delete coverage. Image/backup/provider and unimplemented scenarios remain outside the demonstrated coverage. These results do not certify production readiness or select a production stack.

Operational instructions: [sandbox deployment guide](../SANDBOX_DEPLOYMENT.md).
