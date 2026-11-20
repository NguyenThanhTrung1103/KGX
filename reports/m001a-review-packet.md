# M-001a Independent Review Packet (DEL-03 input)

## Local revision 2 awaiting independent review

The Owner authorized WP-02C checksum remediation on disposable D1. DEL-03 remains PENDING and M-001a remains PROPOSED. The ordered manifest records each SQL file's SHA-256, each unit digest and the previous paths and digests for the two revised files. Verify the manifest SHA-256 `b4187b8a9a1715e2e27bff612402e8264c2620d982ed1248ebe826f60cab853f` and each file before reviewing. [Proposed revision 2 manifest](../sandbox-lab/readiness/migrations/proposed/manifest-r2.json)

U1 combines M-001 and M-001a. M-001a r2 creates the checksum table and its immutability triggers. M-003 r2 removes the former late table creation. Compare each r2 file with its predecessor. Check the runner's single D1 batch includes both U1 SQL files and both evidence rows. Verify the stored unit digest binds the ordered version and file digest of each member. Review identical and conflicting concurrent attempts, lost acknowledgements, interrupted batches, ordinary update/delete and replacement of an existing evidence row. Check the legacy media backfill and all seven TDD §E.11 criteria on these exact inputs.

Old databases may contain file checksums written *after* migration commit. Those rows cannot establish the applied unit even if their text matches current SQL. The runner must stop before further writes. For reconciliation, retain the database and its snapshot, obtain deployment-time manifests and independently attributable apply records, and compare them on a copy. Missing evidence requires a separately approved recovery decision.

## Historical revision 1 evidence

The following original packet and Batch E snapshot document the previous proposal. [Batch E review inputs](batch-E-review-inputs.json)

- Status: **M-001a = PROPOSED · DEL-03 = PENDING · REVIEW_PENDING** (author: Claude Opus 5.5, 2026-11-20; an independent reviewer must be a different model or a human).
- File: `sandbox-lab/readiness/migrations/proposed/M-next-readiness-001a-legacy-media-backfill.sql`
- SHA-256: `c9e8656612eba5d9338cda4aafa7528c0c73baac786159a8d42a8e7e368f77c2`
- Introduced in commit `49b9d2f` (15 lines added, no other migration touched). Diff: `git show 49b9d2f -- sandbox-lab/readiness/migrations/proposed/`.

## Source
```sql
INSERT INTO asset_generations(asset_id,generation,lifecycle)
SELECT m.id,'legacy-v1','ACTIVE' FROM media_assets m
WHERE NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id=m.id);
INSERT INTO transaction_assertions(operation_id,assertion_key,ok)
SELECT 'M-next-readiness-001a','every_media_has_active_generation',CASE WHEN NOT EXISTS(
  SELECT 1 FROM media_assets m WHERE NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id=m.id AND g.lifecycle='ACTIVE')
) THEN 1 ELSE 0 END;
DELETE FROM transaction_assertions WHERE operation_id='M-next-readiness-001a';
INSERT INTO readiness_migrations VALUES('M-next-readiness-001a-legacy-media-backfill',0);
```

## Evidence (all local — Miniflare D1 / SQLite; NOT Cloudflare D1)
| Area | Result | Where |
| :--- | :--- | :--- |
| Fresh DB (no media) | No-op, applies cleanly | `scripts/wp02a/d1-local-remediation.test.mjs` |
| Populated DB | Legacy `sort_order` edit + new placement work; `foreign_key_check` 0; canonical rows unchanged | same + `packages/core-ts/test/d1-migration-runner.test.ts`, `scripts/migration-runner/runner.test.mjs` |
| Trigger behaviour | Unknown media and `DELETING` media still rejected (`MEDIA_REFERENCE_INVALID`); `DELETING→ACTIVE` blocked (`GENERATION_IMMUTABLE`) | same |
| Atomicity | Must run in the same unit as M-001; mid-unit failure rolls back M-001 triggers too; re-run succeeds | migration-runner tests |
| Idempotence | Insert-if-missing; no duplicates on re-evaluation | d1-local tests |
| Rollback / recovery | Snapshot/restore rehearsal reproduces exact data (digest match); tampered snapshot refused | `scripts/migration-runner/runner.test.mjs` |
| Runner checks | Order, checksum (pending + applied), partial unit refused, concurrent runners | core-ts + sandbox runner tests |

## Security implications
- Insert-only; no UPDATE/DELETE of existing rows; no PII touched (only media ids).
- Legacy generations get `unreferenced_since = NULL` → never GC-eligible by this migration; orphan legacy media remain until normal GC marking.
- `applied_at = 0` placeholder in the file; the runner records real time + SHA-256 in `readiness_migration_checksums`.

## Open items for the reviewer
1. Is `'legacy-v1'` acceptable as the generation label for pre-existing media?
2. Should FAILED/PENDING legacy media also be ACTIVE (current choice: yes — they may still be referenced)?
3. Confirm D1 runtime behaviour on a real D1 (write amplification, batch limits) — NOT_TESTED.
Reviewer commands: `node --test scripts/wp02a/*.test.mjs scripts/migration-runner/*.test.mjs packages/core-ts/test/d1-migration-runner.test.ts`.
