-- Additive local readiness migration. No production enablement or Pxx approval.
CREATE TABLE readiness_migrations(version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);
CREATE TABLE lead_deletion_requests (
 lead_id TEXT PRIMARY KEY CHECK(length(lead_id)=36 AND length(replace(lead_id,'-',''))=32 AND lower(replace(lead_id,'-','')) NOT GLOB '*[^0-9a-f]*'), event_id TEXT NOT NULL UNIQUE CHECK(length(event_id)=36 AND length(replace(event_id,'-',''))=32 AND lower(replace(event_id,'-','')) NOT GLOB '*[^0-9a-f]*'),
 requested_at INTEGER NOT NULL CHECK(requested_at>=0), hard_delete_due_at INTEGER NOT NULL,
 phase TEXT NOT NULL CHECK(phase IN ('TOMBSTONED','LEDGER_PENDING','LEDGERED','HARD_DELETED')),
 ledger_key TEXT UNIQUE, ledger_digest TEXT, ledger_verified_at INTEGER, hard_deleted_at INTEGER,
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 CHECK(hard_delete_due_at>=requested_at AND hard_delete_due_at<=requested_at+604800000),
 CHECK(phase NOT IN ('LEDGERED','HARD_DELETED') OR (ledger_digest IS NOT NULL AND ledger_verified_at IS NOT NULL)),
 CHECK(phase!='HARD_DELETED' OR hard_deleted_at IS NOT NULL)
);
CREATE INDEX deletion_due ON lead_deletion_requests(phase,hard_delete_due_at,lead_id);
CREATE TRIGGER deletion_no_regression BEFORE UPDATE ON lead_deletion_requests
WHEN NEW.lead_id!=OLD.lead_id OR NEW.event_id!=OLD.event_id OR NEW.requested_at!=OLD.requested_at
 OR (CASE NEW.phase WHEN 'TOMBSTONED' THEN 0 WHEN 'LEDGER_PENDING' THEN 1 WHEN 'LEDGERED' THEN 2 ELSE 3 END)
 < (CASE OLD.phase WHEN 'TOMBSTONED' THEN 0 WHEN 'LEDGER_PENDING' THEN 1 WHEN 'LEDGERED' THEN 2 ELSE 3 END)
BEGIN SELECT RAISE(ABORT,'DELETION_IMMUTABLE'); END;
CREATE TABLE lead_suppressions(lead_id TEXT PRIMARY KEY CHECK(length(lead_id)=36), event_id TEXT NOT NULL UNIQUE, effective_at INTEGER NOT NULL CHECK(effective_at>=0), revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0));
CREATE TABLE ledger_exports (
 event_id TEXT PRIMARY KEY, lead_id TEXT NOT NULL CHECK(length(lead_id)=36),
 state TEXT NOT NULL CHECK(state IN ('PENDING','VERIFY_PENDING','VERIFIED','FAILED')),
 record_document TEXT NOT NULL CHECK(json_valid(record_document) AND json_type(record_document)='object'),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at INTEGER NOT NULL,
 lease_until INTEGER, lease_token TEXT, safe_error TEXT,
 CHECK(safe_error IS NULL OR safe_error IN ('STORAGE_UNAVAILABLE','DEPENDENCY_TIMEOUT','INTEGRITY_MISMATCH'))
);
CREATE INDEX ledger_exports_due ON ledger_exports(state,next_attempt_at,event_id);
CREATE TRIGGER ledger_allowlist_insert BEFORE INSERT ON ledger_exports
WHEN EXISTS(SELECT 1 FROM json_each(NEW.record_document) WHERE key NOT IN ('schemaVersion','eventId','leadId','requestedAt'))
 OR (SELECT count(*) FROM json_each(NEW.record_document))!=4
 OR json_type(NEW.record_document,'$.schemaVersion') IS NOT 'integer' OR json_extract(NEW.record_document,'$.schemaVersion')!=1
 OR json_type(NEW.record_document,'$.requestedAt') IS NOT 'integer' OR json_extract(NEW.record_document,'$.requestedAt')<0
 OR json_extract(NEW.record_document,'$.eventId') IS NOT NEW.event_id OR json_extract(NEW.record_document,'$.leadId') IS NOT NEW.lead_id
BEGIN SELECT RAISE(ABORT,'LEDGER_FIELDS_INVALID'); END;
CREATE TRIGGER ledger_record_immutable BEFORE UPDATE ON ledger_exports
WHEN NEW.record_document!=OLD.record_document OR NEW.lead_id!=OLD.lead_id OR NEW.event_id!=OLD.event_id
BEGIN SELECT RAISE(ABORT,'LEDGER_IMMUTABLE'); END;

CREATE TABLE asset_generations (
 asset_id TEXT NOT NULL UNIQUE, generation TEXT NOT NULL,
 lifecycle TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(lifecycle IN ('ACTIVE','DELETING','DELETED')),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0), unreferenced_since INTEGER, eligible_after INTEGER,
 delete_token TEXT, delete_lease_until INTEGER, delete_started_at INTEGER, deleted_at INTEGER,
 PRIMARY KEY(asset_id,generation),
 CHECK(eligible_after IS NULL OR eligible_after>=unreferenced_since+604800000),
 CHECK(lifecycle='ACTIVE' OR delete_token IS NOT NULL), CHECK(lifecycle!='DELETED' OR deleted_at IS NOT NULL)
);
CREATE TRIGGER generation_immutable BEFORE UPDATE ON asset_generations
WHEN NEW.asset_id!=OLD.asset_id OR NEW.generation!=OLD.generation
 OR (OLD.lifecycle IN ('DELETING','DELETED') AND NEW.lifecycle='ACTIVE') OR (OLD.lifecycle='DELETED' AND NEW.lifecycle!='DELETED')
 OR (OLD.lifecycle='ACTIVE' AND NEW.lifecycle='DELETED')
BEGIN SELECT RAISE(ABORT,'GENERATION_IMMUTABLE'); END;
CREATE TABLE asset_objects (
 asset_id TEXT NOT NULL, generation TEXT NOT NULL, profile TEXT NOT NULL CHECK(profile IN ('SOURCE','w480','w960','w1600','w2400')),
 object_key TEXT NOT NULL UNIQUE, expected_bytes INTEGER CHECK(expected_bytes>=0), actual_bytes INTEGER CHECK(actual_bytes>=0), checksum TEXT,
 state TEXT NOT NULL CHECK(state IN ('RESERVED','PUT_UNKNOWN','VERIFIED','DELETE_UNKNOWN','ABSENT')),
 PRIMARY KEY(asset_id,generation,profile), FOREIGN KEY(asset_id,generation) REFERENCES asset_generations(asset_id,generation) ON DELETE RESTRICT,
 CHECK(state!='VERIFIED' OR (actual_bytes IS NOT NULL AND checksum IS NOT NULL))
);
CREATE INDEX object_work ON asset_objects(state,asset_id,generation);
CREATE TRIGGER object_key_immutable BEFORE UPDATE ON asset_objects
WHEN NEW.object_key!=OLD.object_key OR NEW.asset_id!=OLD.asset_id OR NEW.generation!=OLD.generation OR NEW.profile!=OLD.profile
 OR (OLD.state='ABSENT' AND NEW.state!='ABSENT')
 OR (OLD.checksum IS NOT NULL AND NEW.checksum IS NOT OLD.checksum)
 OR (OLD.actual_bytes IS NOT NULL AND NEW.actual_bytes IS NOT OLD.actual_bytes)
BEGIN SELECT RAISE(ABORT,'OBJECT_IMMUTABLE'); END;
CREATE TABLE asset_operation_journal (
 operation_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, asset_id TEXT NOT NULL, generation TEXT NOT NULL,
 stage TEXT NOT NULL CHECK(stage IN ('RESERVED','UPLOADING','VERIFYING','PROCESSING','READY','FAILED')),
 lease_until INTEGER, lease_token TEXT, reserved_bytes INTEGER NOT NULL CHECK(reserved_bytes>=0), actual_bytes INTEGER CHECK(actual_bytes>=0),
 checkpoint_version INTEGER NOT NULL DEFAULT 1 CHECK(checkpoint_version>0), next_due INTEGER NOT NULL DEFAULT 0, safe_error TEXT,
 FOREIGN KEY(asset_id,generation) REFERENCES asset_generations(asset_id,generation) ON DELETE RESTRICT
);
CREATE INDEX asset_operation_due ON asset_operation_journal(stage,next_due,operation_id);
CREATE TABLE asset_work_pins (
 asset_id TEXT NOT NULL, generation TEXT NOT NULL, owner_type TEXT NOT NULL CHECK(owner_type IN ('IMPORT','IMAGE','UPLOAD')),
 owner_id TEXT NOT NULL, deadline INTEGER NOT NULL, PRIMARY KEY(asset_id,generation,owner_type,owner_id),
 FOREIGN KEY(asset_id,generation) REFERENCES asset_generations(asset_id,generation) ON DELETE RESTRICT
);
CREATE TABLE readiness_backup_sets(set_id TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('CAPTURING','VERIFIED','EXPIRING','DELETED','FAILED')), captured_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, deleted_confirmed_at INTEGER, CHECK(state!='DELETED' OR deleted_confirmed_at IS NOT NULL));
CREATE TABLE backup_asset_pins(set_id TEXT NOT NULL REFERENCES readiness_backup_sets(set_id) ON DELETE RESTRICT, asset_id TEXT NOT NULL, generation TEXT NOT NULL, PRIMARY KEY(set_id,asset_id,generation), FOREIGN KEY(asset_id,generation) REFERENCES asset_generations(asset_id,generation) ON DELETE RESTRICT);
CREATE INDEX backup_asset_lookup ON backup_asset_pins(asset_id,generation,set_id);
CREATE TABLE gc_candidates (
 asset_id TEXT NOT NULL, generation TEXT NOT NULL, candidate_version INTEGER NOT NULL DEFAULT 1 CHECK(candidate_version>0), eligible_after INTEGER NOT NULL,
 phase TEXT NOT NULL CHECK(phase IN ('MARKED','DELETING','FINALIZING','DONE')), lease_until INTEGER, lease_token TEXT,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0), next_due INTEGER NOT NULL DEFAULT 0, safe_error TEXT,
 PRIMARY KEY(asset_id,generation), FOREIGN KEY(asset_id,generation) REFERENCES asset_generations(asset_id,generation) ON DELETE RESTRICT
);
CREATE INDEX gc_due ON gc_candidates(phase,eligible_after,next_due,asset_id);
CREATE TABLE maintenance_checkpoints(task_kind TEXT PRIMARY KEY CHECK(task_kind IN ('LEDGER_EXPORT','LEAD_DELETE','GC_MARK','GC_SWEEP','LEASE_RECLAIM')), cursor_key TEXT, schema_version INTEGER NOT NULL CHECK(schema_version>0), lease_until INTEGER, lease_token TEXT, updated_at INTEGER NOT NULL);

CREATE TABLE provider_intents (
 intent_id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES background_jobs(id) ON DELETE RESTRICT,
 provider TEXT NOT NULL CHECK(provider IN ('RESEND','IMAGES')), operation_kind TEXT NOT NULL CHECK(operation_kind IN ('CONTACT_EMAIL','PROCESS_IMAGE')),
 aggregate_id TEXT NOT NULL, operation_key TEXT NOT NULL UNIQUE, payload_version INTEGER NOT NULL CHECK(payload_version>0), payload_digest TEXT NOT NULL,
 template_version TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('PREPARED','CALL_STARTED','UNKNOWN','CONFIRMED','PERMANENT_FAILURE','MANUAL_REVIEW','CANCELLED')),
 first_attempt_at INTEGER CHECK(first_attempt_at>=0), auto_retry_until INTEGER, attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count>=0), provider_reference TEXT,
 last_safe_code TEXT, next_reconcile_at INTEGER NOT NULL DEFAULT 0, lease_token TEXT, revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0), dispatch_suppressed_at INTEGER,
 CHECK((first_attempt_at IS NULL AND auto_retry_until IS NULL) OR (first_attempt_at IS NOT NULL AND (provider!='RESEND' OR (auto_retry_until IS NOT NULL AND auto_retry_until=first_attempt_at+82800000)))),
 CHECK(provider!='RESEND' OR state NOT IN ('CALL_STARTED','UNKNOWN','CONFIRMED') OR (first_attempt_at IS NOT NULL AND auto_retry_until IS NOT NULL)),
 CHECK(provider!='IMAGES' OR auto_retry_until IS NULL),
 CHECK((provider='RESEND' AND operation_kind='CONTACT_EMAIL') OR (provider='IMAGES' AND operation_kind='PROCESS_IMAGE'))
);
CREATE INDEX intent_due ON provider_intents(state,next_reconcile_at,intent_id);
CREATE TRIGGER intent_clock_immutable BEFORE UPDATE ON provider_intents
WHEN (OLD.first_attempt_at IS NOT NULL AND (NEW.first_attempt_at IS NOT OLD.first_attempt_at OR NEW.auto_retry_until IS NOT OLD.auto_retry_until))
 OR NEW.operation_key!=OLD.operation_key OR NEW.payload_digest!=OLD.payload_digest OR NEW.template_version!=OLD.template_version
 OR NEW.job_id!=OLD.job_id OR NEW.aggregate_id!=OLD.aggregate_id OR NEW.provider!=OLD.provider OR NEW.payload_version!=OLD.payload_version OR NEW.operation_kind!=OLD.operation_kind
 OR (OLD.state='UNKNOWN' AND NEW.state='CANCELLED')
BEGIN SELECT RAISE(ABORT,'INTENT_IMMUTABLE'); END;
CREATE TABLE provider_attempts (
 intent_id TEXT NOT NULL REFERENCES provider_intents(intent_id) ON DELETE RESTRICT, attempt_no INTEGER NOT NULL CHECK(attempt_no>0),
 started_at INTEGER NOT NULL CHECK(started_at>=0), deadline_at INTEGER NOT NULL, finished_at INTEGER,
 outcome TEXT NOT NULL CHECK(outcome IN ('STARTED','UNKNOWN','CONFIRMED','RETRYABLE','PERMANENT')),
 job_token TEXT NOT NULL, budget_reservation_id TEXT, PRIMARY KEY(intent_id,attempt_no), CHECK(deadline_at>started_at)
);
CREATE TABLE job_outbox_checkpoints(job_id TEXT PRIMARY KEY REFERENCES background_jobs(id) ON DELETE RESTRICT, handler_version INTEGER NOT NULL CHECK(handler_version>0), step TEXT NOT NULL CHECK(step IN ('PREPARED','CALL_STARTED','UNKNOWN','CONFIRMED','MANUAL_REVIEW','SUPPRESSED')), current_intent_id TEXT REFERENCES provider_intents(intent_id), checkpoint_sequence INTEGER NOT NULL DEFAULT 0 CHECK(checkpoint_sequence>=0), revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0));
CREATE TABLE quota_windows(scope TEXT NOT NULL, dimension TEXT NOT NULL CHECK(dimension IN ('EMAIL','STORAGE','TRANSFORMS')), period_start INTEGER NOT NULL, window_limit INTEGER NOT NULL CHECK(window_limit>=0), reserved INTEGER NOT NULL DEFAULT 0 CHECK(reserved>=0), charged INTEGER NOT NULL DEFAULT 0 CHECK(charged>=0), observed_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0), PRIMARY KEY(scope,dimension,period_start), CHECK(reserved+charged<=window_limit));
CREATE TABLE quota_reservations(reservation_id TEXT PRIMARY KEY, operation_key TEXT NOT NULL, scope TEXT NOT NULL, dimension TEXT NOT NULL, period_start INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('RESERVED','STARTED','UNKNOWN','CHARGED','RELEASED')), amount INTEGER NOT NULL CHECK(amount>=0), expires_at INTEGER NOT NULL, UNIQUE(operation_key,scope,dimension,period_start), FOREIGN KEY(scope,dimension,period_start) REFERENCES quota_windows(scope,dimension,period_start) ON DELETE RESTRICT);
CREATE INDEX reservation_due ON quota_reservations(state,expires_at);
CREATE TRIGGER no_unknown_refund BEFORE UPDATE ON quota_reservations WHEN OLD.state='UNKNOWN' AND NEW.state='RELEASED' BEGIN SELECT RAISE(ABORT,'UNKNOWN_RESERVATION'); END;
CREATE INDEX readiness_jobs_reclaim ON background_jobs(state,lease_until,id);

-- All reference insert/update paths enforce lifecycle even if an old caller omits its guard.
CREATE TRIGGER project_media_active_insert BEFORE INSERT ON project_media
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.media_id AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;
CREATE TRIGGER project_media_active_update BEFORE UPDATE ON project_media
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.media_id AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;
CREATE TRIGGER homepage_media_active_insert BEFORE INSERT ON homepage_media_refs
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.media_id AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;
CREATE TRIGGER homepage_media_active_update BEFORE UPDATE ON homepage_media_refs
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.media_id AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;
CREATE TRIGGER project_ref_reset_insert AFTER INSERT ON project_media
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=NEW.media_id;
 DELETE FROM gc_candidates WHERE asset_id=NEW.media_id AND phase='MARKED';
END;
CREATE TRIGGER project_ref_reset_delete AFTER DELETE ON project_media
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=OLD.media_id;
 DELETE FROM gc_candidates WHERE asset_id=OLD.media_id AND phase='MARKED';
END;
CREATE TRIGGER work_pin_active BEFORE INSERT ON asset_work_pins
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.asset_id AND generation=NEW.generation AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;
CREATE TRIGGER backup_pin_active BEFORE INSERT ON backup_asset_pins
WHEN NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=NEW.asset_id AND generation=NEW.generation AND lifecycle='ACTIVE')
BEGIN SELECT RAISE(ABORT,'MEDIA_REFERENCE_INVALID'); END;

-- PROPOSED ISSUE-03 GC grace-period reset triggers (CR-RG-03; OPEN until D1/app verified)
CREATE TRIGGER project_ref_reset_update AFTER UPDATE OF media_id ON project_media
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id IN (OLD.media_id,NEW.media_id);
 DELETE FROM gc_candidates WHERE asset_id IN (OLD.media_id,NEW.media_id) AND phase='MARKED';
END;
CREATE TRIGGER homepage_ref_reset_insert AFTER INSERT ON homepage_media_refs
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=NEW.media_id;
 DELETE FROM gc_candidates WHERE asset_id=NEW.media_id AND phase='MARKED';
END;
CREATE TRIGGER homepage_ref_reset_update AFTER UPDATE OF media_id ON homepage_media_refs
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id IN (OLD.media_id,NEW.media_id);
 DELETE FROM gc_candidates WHERE asset_id IN (OLD.media_id,NEW.media_id) AND phase='MARKED';
END;
CREATE TRIGGER homepage_ref_reset_delete AFTER DELETE ON homepage_media_refs
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=OLD.media_id;
 DELETE FROM gc_candidates WHERE asset_id=OLD.media_id AND phase='MARKED';
END;
CREATE TRIGGER work_pin_reset_insert AFTER INSERT ON asset_work_pins
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=NEW.asset_id AND generation=NEW.generation;
 DELETE FROM gc_candidates WHERE asset_id=NEW.asset_id AND generation=NEW.generation AND phase='MARKED';
END;
CREATE TRIGGER work_pin_reset_delete AFTER DELETE ON asset_work_pins
BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=OLD.asset_id AND generation=OLD.generation;
 DELETE FROM gc_candidates WHERE asset_id=OLD.asset_id AND generation=OLD.generation AND phase='MARKED';
END;

-- PROPOSED ISSUE-02 v2 retry evidence guards (CR-RG-02; OPEN until HIGH-3 & Resend/D1 verified)
CREATE TRIGGER attempt_purge_requires_carried_ambiguity BEFORE DELETE ON provider_attempts
WHEN OLD.outcome IN ('STARTED','UNKNOWN','RETRYABLE') AND NOT EXISTS(
 SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id
 WHERE p.intent_id=OLD.intent_id AND j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW')
BEGIN SELECT RAISE(ABORT,'ATTEMPT_OUTCOME_NOT_CARRIED'); END;
CREATE TRIGGER attempt_purge_requires_carried_rejection BEFORE DELETE ON provider_attempts
WHEN OLD.outcome='PERMANENT' AND NOT EXISTS(
 SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id
 WHERE p.intent_id=OLD.intent_id AND (j.last_error IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422') OR j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW'))
BEGIN SELECT RAISE(ABORT,'ATTEMPT_OUTCOME_NOT_CARRIED'); END;
CREATE TRIGGER intent_purge_requires_no_attempts BEFORE DELETE ON provider_intents
WHEN EXISTS(SELECT 1 FROM provider_attempts a WHERE a.intent_id=OLD.intent_id)
BEGIN SELECT RAISE(ABORT,'INTENT_HAS_ATTEMPTS'); END;
CREATE TRIGGER intent_purge_requires_carried_outcome BEFORE DELETE ON provider_intents
WHEN OLD.provider='RESEND' AND OLD.first_attempt_at IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM background_jobs j WHERE j.id=OLD.job_id AND (
   j.state='SUCCEEDED' OR j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW' OR j.last_error IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422')))
BEGIN SELECT RAISE(ABORT,'INTENT_OUTCOME_NOT_CARRIED'); END;
CREATE TRIGGER job_ambiguity_sticky BEFORE UPDATE OF last_error ON background_jobs
WHEN OLD.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW' AND NEW.last_error IS NOT OLD.last_error
BEGIN SELECT RAISE(ABORT,'JOB_AMBIGUITY_IMMUTABLE'); END;

INSERT INTO readiness_migrations VALUES('M-next-readiness-001',0);
