-- PROPOSED — CR-2026-11-20-02 (H-1). NOT a contract, NOT promoted. Owner decision required at WP-02B.
-- Purpose: populated-DB upgrade. Every pre-existing media_assets row gets an ACTIVE asset_generations row so the
-- M-next-readiness-001 lifecycle triggers do not reject legitimate edits of legacy references (MEDIA_REFERENCE_INVALID).
-- MUST be applied in the SAME atomic batch as M-next-readiness-001 (no window where triggers exist without backfill).
-- Idempotent: inserts only missing rows; no UPDATE/DELETE of existing data; legacy rows are not GC-eligible
-- (unreferenced_since/eligible_after stay NULL).
INSERT INTO asset_generations(asset_id,generation,lifecycle)
SELECT m.id,'legacy-v1','ACTIVE' FROM media_assets m
WHERE NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id=m.id);
INSERT INTO transaction_assertions(operation_id,assertion_key,ok)
SELECT 'M-next-readiness-001a','every_media_has_active_generation',CASE WHEN NOT EXISTS(
  SELECT 1 FROM media_assets m WHERE NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id=m.id AND g.lifecycle='ACTIVE')
) THEN 1 ELSE 0 END;
DELETE FROM transaction_assertions WHERE operation_id='M-next-readiness-001a';
INSERT INTO readiness_migrations VALUES('M-next-readiness-001a-legacy-media-backfill',0);
