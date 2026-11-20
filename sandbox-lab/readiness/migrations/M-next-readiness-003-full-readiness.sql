-- Additive full-readiness migration (W1/W2 completion). Preserves M-001 and M-002 untouched.
CREATE TABLE readiness_migration_checksums (
  version TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  applied_at INTEGER NOT NULL CHECK(applied_at>=0)
);

CREATE TABLE cutover_gates (
  gate_key TEXT PRIMARY KEY,
  state TEXT NOT NULL DEFAULT 'LOCKED' CHECK(state IN ('LOCKED','BACKFILLING','READY')),
  media_cursor TEXT,
  import_cursor TEXT,
  min_handler_version INTEGER NOT NULL DEFAULT 2 CHECK(min_handler_version>=1),
  verified_at INTEGER,
  updated_at INTEGER NOT NULL CHECK(updated_at>=0),
  CHECK(state!='READY' OR verified_at IS NOT NULL)
);

CREATE TABLE key_versions (
  namespace TEXT NOT NULL,
  key_version TEXT NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'HMAC-SHA256',
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','RETIRING','RETIRED')),
  created_at INTEGER NOT NULL CHECK(created_at>=0),
  retired_at INTEGER,
  PRIMARY KEY (namespace, key_version),
  CHECK(state!='RETIRED' OR retired_at IS NOT NULL)
);

CREATE TABLE ledger_export_signatures (
  event_id TEXT PRIMARY KEY REFERENCES ledger_exports(event_id) ON DELETE RESTRICT,
  record_sha256 TEXT NOT NULL,
  signature TEXT NOT NULL,
  key_version TEXT NOT NULL,
  exported_object_key TEXT NOT NULL UNIQUE,
  verified_at INTEGER NOT NULL CHECK(verified_at>=0)
);

CREATE TABLE recovery_catalog_checkpoints (
  epoch INTEGER PRIMARY KEY CHECK(epoch>=1),
  event_count INTEGER NOT NULL CHECK(event_count>=0),
  manifest_sha256 TEXT NOT NULL,
  previous_manifest_sha256 TEXT,
  signature TEXT NOT NULL,
  key_version TEXT NOT NULL,
  created_at INTEGER NOT NULL CHECK(created_at>=0)
);

CREATE TRIGGER recovery_checkpoints_no_update BEFORE UPDATE ON recovery_catalog_checkpoints
BEGIN SELECT RAISE(ABORT,'RECOVERY_CHECKPOINT_IMMUTABLE'); END;

CREATE TRIGGER recovery_checkpoints_no_delete BEFORE DELETE ON recovery_catalog_checkpoints
BEGIN SELECT RAISE(ABORT,'RECOVERY_CHECKPOINT_IMMUTABLE'); END;

CREATE TABLE restore_barriers (
  id TEXT PRIMARY KEY,
  target_epoch INTEGER NOT NULL CHECK(target_epoch>=0),
  target_manifest_sha256 TEXT NOT NULL,
  target_event_count INTEGER NOT NULL CHECK(target_event_count>=0),
  replayed_count INTEGER NOT NULL DEFAULT 0 CHECK(replayed_count>=0),
  state TEXT NOT NULL CHECK(state IN ('BLOCKED','REPLAYING','READY','FAILED')),
  failure_code TEXT,
  started_at INTEGER NOT NULL CHECK(started_at>=0),
  completed_at INTEGER,
  CHECK(state!='READY' OR completed_at IS NOT NULL)
);

CREATE TABLE backup_objects (
  set_id TEXT NOT NULL REFERENCES readiness_backup_sets(set_id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK(byte_size>=0),
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','DELETE_UNKNOWN','DELETED')),
  verified_absent_at INTEGER,
  PRIMARY KEY (set_id, object_key),
  CHECK(state!='DELETED' OR verified_absent_at IS NOT NULL)
);

CREATE INDEX backup_objects_state ON backup_objects(set_id, state);

INSERT INTO readiness_migrations VALUES('M-next-readiness-003-full-readiness',0);
