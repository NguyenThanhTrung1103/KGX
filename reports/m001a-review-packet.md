# M-001a Independent Review Packet (DEL-03 input)

Current review basis: `docs/reviews/2026-11-20-safe-cook-review-addendum.md` and `reports/batch-B-review-inputs.json`. All seven TDD E.11 criteria must be evaluated, not only the three implementation questions below. No review signature or promotion is implied.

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
