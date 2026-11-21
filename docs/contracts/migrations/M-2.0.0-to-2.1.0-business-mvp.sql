-- Migration version = 2: Upgrade canonical schema v2.0.0 -> v2.1.0 (Business MVP)
-- D1-safe & SQLite-safe with PRAGMA foreign_keys=ON (rebuilds import_rows + import_batches atomically without disabling FK).
CREATE TABLE project_services (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  service_code TEXT NOT NULL CHECK(service_code IN ('thiet-ke-kien-truc','thiet-ke-noi-that','thi-cong')),
  PRIMARY KEY (project_id, service_code)
);
ALTER TABLE leads ADD COLUMN interested_service TEXT CHECK(interested_service IS NULL OR interested_service IN ('thiet-ke-kien-truc','thiet-ke-noi-that','thi-cong'));
ALTER TABLE leads ADD COLUMN admin_note TEXT CHECK(admin_note IS NULL OR length(admin_note) <= 500);

CREATE TABLE import_batches_new (
  id TEXT PRIMARY KEY,
  admin_id TEXT REFERENCES admin_users(id) ON DELETE RESTRICT,
  actor_type TEXT NOT NULL DEFAULT 'HUMAN_ADMIN' CHECK(actor_type IN ('HUMAN_ADMIN','SERVICE_TOKEN')),
  service_token_id TEXT,
  source_file_private_key TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  schema_version INTEGER NOT NULL CHECK(schema_version IN (1,2)),
  status TEXT NOT NULL CHECK(status IN ('UPLOADED','VALIDATED','INVALID','CONFIRMED','PROCESSING','COMPLETED','FAILED')),
  total_rows INTEGER NOT NULL CHECK(total_rows BETWEEN 0 AND 500),
  error_count INTEGER NOT NULL CHECK(error_count>=0),
  revision INTEGER NOT NULL CHECK(revision>=0),
  validated_at INTEGER,
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK((actor_type='HUMAN_ADMIN' AND admin_id IS NOT NULL AND service_token_id IS NULL)
     OR (actor_type='SERVICE_TOKEN' AND admin_id IS NULL AND service_token_id IS NOT NULL))
);
INSERT INTO import_batches_new (id,admin_id,actor_type,service_token_id,source_file_private_key,source_hash,schema_version,status,total_rows,error_count,revision,validated_at,expires_at,created_at)
SELECT id,admin_id,'HUMAN_ADMIN',NULL,source_file_private_key,source_hash,schema_version,status,total_rows,error_count,revision,validated_at,expires_at,created_at FROM import_batches;

CREATE TABLE import_rows_new (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES import_batches_new(id) ON DELETE RESTRICT,
  row_number INTEGER NOT NULL CHECK(row_number BETWEEN 1 AND 500),
  normalized_document TEXT NOT NULL CHECK(json_valid(normalized_document)),
  validation_errors TEXT NOT NULL CHECK(json_valid(validation_errors)),
  state TEXT NOT NULL CHECK(state IN ('PENDING','PROCESSING','SUCCEEDED','FAILED')),
  created_project_id TEXT UNIQUE REFERENCES projects(id) ON DELETE RESTRICT,
  UNIQUE(batch_id,row_number),
  CHECK((state='SUCCEEDED' AND created_project_id IS NOT NULL) OR
        (state!='SUCCEEDED' AND created_project_id IS NULL))
);
INSERT INTO import_rows_new SELECT * FROM import_rows;

DROP TABLE import_rows;
DROP TABLE import_batches;
ALTER TABLE import_batches_new RENAME TO import_batches;
ALTER TABLE import_rows_new RENAME TO import_rows;
CREATE INDEX import_rows_work ON import_rows(batch_id,state,row_number);
