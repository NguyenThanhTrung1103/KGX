# Disposable Cloudflare sandbox deployment

The approved performance validation is complete and its resources are deleted. It recorded 51 complete trials, one aborted update trial and 20 unexecuted trials, producing **NO-GO for the tested origin, location and paced workload**. See [performance results](../reports/KGX-PERFORMANCE-VALIDATION.md), [Go/No-Go](../reports/KGX-GO-NOGO.md), [deployment/cleanup evidence](../reports/KGX-DEPLOYMENT-EVIDENCE.json) and the [bounded plan](../sandbox-lab/performance/plan.json). Worker kgx-perf-20261115-r0-worker and D1 kgx-perf-20261115-r0-db were verified absent at 2026-11-15T05:02:09.325Z; all existing resources were preserved. Generated config contains a historical, deleted D1 UUID and is not a live target. Do not rerun it automatically. No resource from this workflow remains running.

The 2026-11-15 staging experiment is complete. Both benchmark resources are deleted; its historical URL is no longer a live test target. See the [completion report](reports/2026-11-15-staging-auth-deploy.md) and [machine evidence](../sandbox-lab/results/staging-2026-11-15T03-45-43-692Z/evidence.json).

## Target and ownership

[wrangler.benchmark.toml](../sandbox-lab/wrangler.benchmark.toml) records the historical Worker `kgx-benchmark-20261115-worker`, D1 `kgx-benchmark-20261115-db`, database ID `b8355d5c-e1a0-4fe1-80dc-b94f05acef5a`, binding `DB`, and `ARCH=R0`. The config contains no `LAB_KEY` value.

[staging-smoke.mjs](../sandbox-lab/staging-smoke.mjs) is a record of the authorized disposable workflow, with fixed historical target checks and cleanup. Do not rerun it automatically: its D1 no longer exists. A future experiment needs a separately authorized disposable target, updated identity guards/config, and a verified name-to-ID match before schema or deletion commands. Never point this workflow at production. Preserve `kgx-atelier-db` and `oopsla-db`.

## Verified procedure

Run from `sandbox-lab`. The completed run used Wrangler 4.85.0. Confirm the installed CLI help before future CLI-sensitive work.

1. Run `npm run test:auth` and `node --no-warnings run.mjs --adversarial --seconds=1`.
2. Use `wrangler d1 list --json --config wrangler.benchmark.toml` to verify exact database name and UUID. `d1 info` in this version accepts the name/binding, not a raw UUID lookup.
3. Apply only [docs/contracts/schema.sqlite.sql](contracts/schema.sqlite.sql): `wrangler d1 execute kgx-benchmark-20261115-db --remote --file ../docs/contracts/schema.sqlite.sql --yes --config wrangler.benchmark.toml`. The prototype `cloudflare-worker/schema.sql` contains destructive/seed statements and is not the staging schema.
4. Generate a random key in process memory and pipe it through stdin to `wrangler secret put LAB_KEY --config wrangler.benchmark.toml`. Do not print the key or put it in command arguments, source, config, logs, chat or evidence.
5. Deploy with `wrangler deploy --config wrangler.benchmark.toml`. Verify the returned URL belongs to the intended staging Worker before sending any request.
6. Test health, missing/wrong/correct auth, public projects, lead idempotency and atomic job creation, project import/conflict/privacy, job claim/complete and write-origin rejection. Keep the secret in memory for requests.
7. Save timestamps, version ID, target database ID, schema hash, masked config and test outcomes. Delete only the owned staging Worker and database after saving evidence. Verify Worker absence through a deployment lookup and D1 absence through a fresh list; confirm protected databases retain their identities.

The shared core fails closed when the configured key is absent, empty, whitespace-only or not a string. A capability token is an experimental lab control; the slice does not implement the complete production session/auth system or all project CRUD operations.
