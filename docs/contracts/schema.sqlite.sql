-- KGX Workers SQL design contract v2.1.0; not applied to any database.
-- Canonical initial database: Workers D1. Historical v1 is under history/v1.0.0.
-- Runtime PRAGMA journal_mode/busy_timeout are adapter-specific, not D1 migrations.
-- IDs are application-generated UUID strings; times are Unix milliseconds UTC.
-- JSON fields require json_valid; deeper schemas are validated at application boundary.
-- Foreign keys must be enabled and tested on every adapter.

CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at INTEGER NOT NULL
);
CREATE TABLE admin_users (
  id TEXT PRIMARY KEY,
  normalized_email TEXT NOT NULL UNIQUE,
  identity_issuer TEXT NOT NULL,
  identity_subject TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX one_active_admin ON admin_users(active) WHERE active=1;
CREATE UNIQUE INDEX admin_external_identity ON admin_users(identity_issuer, identity_subject);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_hash TEXT NOT NULL,
  idle_expires_at INTEGER NOT NULL,
  absolute_expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(absolute_expires_at);
CREATE TABLE project_services (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  service_code TEXT NOT NULL CHECK(service_code IN ('thiet-ke-kien-truc','thiet-ke-noi-that','thi-cong')),
  PRIMARY KEY (project_id, service_code)
);
CREATE TABLE project_categories (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  project_code TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category_id TEXT REFERENCES project_categories(id) ON DELETE RESTRICT,
  location TEXT,
  area_m2 REAL CHECK(area_m2 IS NULL OR area_m2>0),
  completion_year INTEGER CHECK(completion_year IS NULL OR completion_year BETWEEN 1900 AND 2100),
  condition_label TEXT,
  summary TEXT NOT NULL,
  body_document TEXT NOT NULL CHECK(json_valid(body_document)),
  climate_concept TEXT,
  materials_document TEXT CHECK(materials_document IS NULL OR json_valid(materials_document)),
  seo_title TEXT,
  seo_description TEXT,
  status TEXT NOT NULL CHECK(status IN ('DRAFT','PUBLISHED')),
  published_at INTEGER,
  revision INTEGER NOT NULL CHECK(revision>=0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK(status!='PUBLISHED' OR published_at IS NOT NULL)
);
CREATE INDEX projects_public ON projects(status, published_at DESC, id DESC);
CREATE INDEX projects_category_public ON projects(category_id,status,published_at DESC,id DESC);
CREATE TABLE media_assets (
  id TEXT PRIMARY KEY,
  source_kind TEXT NOT NULL CHECK(source_kind IN ('UPLOAD','REMOTE')),
  private_source_key TEXT NOT NULL UNIQUE,
  source_url TEXT,
  original_filename TEXT NOT NULL,
  detected_type TEXT,
  byte_size INTEGER CHECK(byte_size IS NULL OR byte_size>=0),
  width INTEGER CHECK(width IS NULL OR width>0),
  height INTEGER CHECK(height IS NULL OR height>0),
  checksum TEXT,
  default_alt TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('PENDING','PROCESSING','READY','FAILED')),
  safe_error TEXT,
  revision INTEGER NOT NULL CHECK(revision>=0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX media_state ON media_assets(status,created_at DESC,id DESC);
CREATE TABLE media_variants (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  profile TEXT NOT NULL CHECK(profile IN ('w480','w960','w1600','w2400')),
  storage_key TEXT NOT NULL UNIQUE,
  format TEXT NOT NULL CHECK(format='webp'),
  width INTEGER NOT NULL CHECK(width>0),
  height INTEGER NOT NULL CHECK(height>0),
  byte_size INTEGER NOT NULL CHECK(byte_size>0),
  checksum TEXT NOT NULL,
  UNIQUE(media_id,profile)
);
CREATE TABLE project_media (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  usage TEXT NOT NULL CHECK(usage IN ('COVER','GALLERY','BEFORE','AFTER')),
  sort_order INTEGER NOT NULL CHECK(sort_order>=0),
  contextual_alt TEXT NOT NULL,
  UNIQUE(project_id,usage,sort_order)
);
CREATE UNIQUE INDEX project_single_media_slot ON project_media(project_id,usage)
  WHERE usage IN ('COVER','BEFORE','AFTER');
CREATE INDEX project_media_asset_refs ON project_media(media_id,project_id);
CREATE TABLE homepage_sections (
  section_key TEXT PRIMARY KEY CHECK(section_key IN ('hero','services','about','factory','contact')),
  schema_version INTEGER NOT NULL,
  content_document TEXT NOT NULL CHECK(json_valid(content_document)),
  revision INTEGER NOT NULL CHECK(revision>=0),
  updated_at INTEGER NOT NULL
);
CREATE TABLE homepage_media_refs (
  section_key TEXT NOT NULL REFERENCES homepage_sections(section_key) ON DELETE RESTRICT,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  slot_path TEXT NOT NULL,
  PRIMARY KEY(section_key,slot_path)
);
CREATE INDEX homepage_media_asset_refs ON homepage_media_refs(media_id);
CREATE TABLE homepage_project_refs (
  section_key TEXT NOT NULL REFERENCES homepage_sections(section_key) ON DELETE RESTRICT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  slot_path TEXT NOT NULL,
  PRIMARY KEY(section_key,slot_path)
);
CREATE INDEX homepage_project_refs_project ON homepage_project_refs(project_id);
CREATE TABLE estimator_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  formula_key TEXT,
  config_document TEXT NOT NULL CHECK(json_valid(config_document)),
  config_schema_version INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>=0),
  approved_revision INTEGER,
  approved_at INTEGER,
  updated_at INTEGER NOT NULL,
  CHECK(enabled=0 OR (formula_key IS NOT NULL AND approved_revision IS NOT NULL
    AND approved_revision=revision AND approved_at IS NOT NULL))
);
CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  public_receipt_code TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_fingerprint TEXT NOT NULL,
  name TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  email TEXT,
  region TEXT,
  message TEXT,
  source_project_id TEXT REFERENCES projects(id) ON DELETE RESTRICT,
  interested_service TEXT CHECK(interested_service IS NULL OR interested_service IN ('thiet-ke-kien-truc','thiet-ke-noi-that','thi-cong')),
  admin_note TEXT CHECK(admin_note IS NULL OR length(admin_note) <= 500),
  status TEXT NOT NULL CHECK(status IN ('NEW','PROCESSED')),
  processed_at INTEGER,
  revision INTEGER NOT NULL CHECK(revision>=0),
  created_at INTEGER NOT NULL,
  CHECK((status='NEW' AND processed_at IS NULL) OR
        (status='PROCESSED' AND processed_at IS NOT NULL))
);
CREATE INDEX leads_inbox ON leads(status,created_at DESC,id DESC);
CREATE TABLE lead_estimates (
  lead_id TEXT PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,
  captured_at INTEGER NOT NULL,
  inputs_document TEXT NOT NULL CHECK(json_valid(inputs_document)),
  amount_vnd INTEGER NOT NULL CHECK(amount_vnd BETWEEN 0 AND 9007199254740991),
  breakdown_document TEXT NOT NULL CHECK(json_valid(breakdown_document)),
  disclaimer_text TEXT NOT NULL,
  configuration_snapshot TEXT NOT NULL CHECK(json_valid(configuration_snapshot)),
  config_fingerprint TEXT NOT NULL,
  formula_key TEXT NOT NULL
);
CREATE TRIGGER no_estimate_update BEFORE UPDATE ON lead_estimates
  BEGIN SELECT RAISE(ABORT,'IMMUTABLE_ESTIMATE'); END;
CREATE TABLE import_batches (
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
CREATE TABLE import_rows (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES import_batches(id) ON DELETE RESTRICT,
  row_number INTEGER NOT NULL CHECK(row_number BETWEEN 1 AND 500),
  normalized_document TEXT NOT NULL CHECK(json_valid(normalized_document)),
  validation_errors TEXT NOT NULL CHECK(json_valid(validation_errors)),
  state TEXT NOT NULL CHECK(state IN ('PENDING','PROCESSING','SUCCEEDED','FAILED')),
  created_project_id TEXT UNIQUE REFERENCES projects(id) ON DELETE RESTRICT,
  UNIQUE(batch_id,row_number),
  CHECK((state='SUCCEEDED' AND created_project_id IS NOT NULL) OR
        (state!='SUCCEEDED' AND created_project_id IS NULL))
);
CREATE INDEX import_rows_work ON import_rows(batch_id,state,row_number);
CREATE TABLE background_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK(job_type IN ('CONTACT_EMAIL','PROCESS_IMAGE','VALIDATE_IMPORT','PROCESS_IMPORT_ROW')),
  aggregate_id TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  payload_document TEXT NOT NULL CHECK(json_valid(payload_document)),
  state TEXT NOT NULL CHECK(state IN ('PENDING','RUNNING','RETRY_WAIT','SUCCEEDED','FAILED')),
  attempts INTEGER NOT NULL CHECK(attempts>=0),
  next_attempt_at INTEGER NOT NULL,
  lease_until INTEGER,
  lease_token TEXT,
  last_error TEXT,
  provider_reference TEXT,
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  CHECK(state!='RUNNING' OR (lease_until IS NOT NULL AND lease_token IS NOT NULL))
);
CREATE INDEX jobs_due ON background_jobs(state,next_attempt_at,created_at,id);
CREATE INDEX jobs_target ON background_jobs(job_type,aggregate_id);
CREATE TABLE audit_entries (
  id TEXT PRIMARY KEY,
  admin_id TEXT REFERENCES admin_users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  safe_change_summary TEXT NOT NULL CHECK(json_valid(safe_change_summary)),
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_target ON audit_entries(target_type,target_id,created_at);
-- Technical support tables, not new business modules:
CREATE TABLE command_receipts (
  scope TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  result_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(scope,idempotency_key)
);
CREATE TABLE rate_limit_windows (
  bucket_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  counter INTEGER NOT NULL CHECK(counter>=0),
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(bucket_key,window_start)
);
-- Constraint-backed assertion for fixed D1 batch plans; rows deleted before commit.
-- A failed predicate inserts ok=0 and aborts the complete transaction.
CREATE TABLE transaction_assertions (
  operation_id TEXT NOT NULL,
  assertion_key TEXT NOT NULL,
  ok INTEGER NOT NULL CHECK(ok=1),
  PRIMARY KEY(operation_id,assertion_key)
);
