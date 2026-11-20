-- P01 approved-profile hardening. Apply after M-next-readiness-001.
CREATE TRIGGER ledger_approved_bounds_insert BEFORE INSERT ON ledger_exports
WHEN length(CAST(NEW.record_document AS BLOB))>1024
 OR length(NEW.lead_id)!=36 OR length(replace(NEW.lead_id,'-',''))!=32 OR lower(replace(NEW.lead_id,'-','')) GLOB '*[^0-9a-f]*'
 OR length(NEW.event_id)!=36 OR length(replace(NEW.event_id,'-',''))!=32 OR lower(replace(NEW.event_id,'-','')) GLOB '*[^0-9a-f]*'
 OR substr(NEW.lead_id,9,1)!='-' OR substr(NEW.lead_id,14,1)!='-' OR substr(NEW.lead_id,19,1)!='-' OR substr(NEW.lead_id,24,1)!='-'
 OR substr(NEW.event_id,9,1)!='-' OR substr(NEW.event_id,14,1)!='-' OR substr(NEW.event_id,19,1)!='-' OR substr(NEW.event_id,24,1)!='-'
 OR json_extract(NEW.record_document,'$.requestedAt')>9007199254740991
BEGIN SELECT RAISE(ABORT,'LEDGER_FIELDS_INVALID'); END;
-- No destructive cleanup: an incompatible preexisting ledger blocks readiness for review.
INSERT INTO transaction_assertions(operation_id,assertion_key,ok)
SELECT 'M-next-readiness-002','existing_ledger_bounds',CASE WHEN NOT EXISTS(
 SELECT 1 FROM ledger_exports WHERE length(CAST(record_document AS BLOB))>1024
 OR length(event_id)!=36 OR length(replace(event_id,'-',''))!=32 OR lower(replace(event_id,'-','')) GLOB '*[^0-9a-f]*'
 OR length(lead_id)!=36 OR length(replace(lead_id,'-',''))!=32 OR lower(replace(lead_id,'-','')) GLOB '*[^0-9a-f]*'
 OR substr(lead_id,9,1)!='-' OR substr(lead_id,14,1)!='-' OR substr(lead_id,19,1)!='-' OR substr(lead_id,24,1)!='-'
 OR substr(event_id,9,1)!='-' OR substr(event_id,14,1)!='-' OR substr(event_id,19,1)!='-' OR substr(event_id,24,1)!='-'
 OR json_extract(record_document,'$.requestedAt')>9007199254740991
) THEN 1 ELSE 0 END;
DELETE FROM transaction_assertions WHERE operation_id='M-next-readiness-002';
INSERT INTO readiness_migrations VALUES('M-next-readiness-002-approved-profile',0);
