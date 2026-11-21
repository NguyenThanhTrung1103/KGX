// WP-07 HIGH-3 / RT-02 Unified Provenance Module for background_jobs.last_error (CONTACT_EMAIL).
// This is the ONLY module in the codebase permitted to write background_jobs.last_error for CONTACT_EMAIL.
// Covers all 5 valid provenance branches (TDD §C.3, §M, M-1):
//   1. NOTIFICATION_SUPPRESSED (honeypot)
//   2. LEAD_DELETED_SUPPRESSED (T2 CLI deletion / T3 12m expiry)
//   3. PROVIDER_REJECTED_400 | 401 | 403 | 404 | 422 (explicit allowlisted 4xx with error body)
//   4. EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW (408/409/429/5xx, timeout, T1 23h/reclaim, T4 restore, T3 day-90)
//   5. NOTIFICATION_NOT_STARTED (T3 day-90 when first_attempt_at IS NULL)
import type { SqlDatabase, SqlStatement } from '../ports/index.ts';

export const CONTACT_EMAIL_LAST_ERROR_CODES = [
  'NOTIFICATION_SUPPRESSED',
  'LEAD_DELETED_SUPPRESSED',
  'PROVIDER_REJECTED_400',
  'PROVIDER_REJECTED_401',
  'PROVIDER_REJECTED_403',
  'PROVIDER_REJECTED_404',
  'PROVIDER_REJECTED_422',
  'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW',
  'NOTIFICATION_NOT_STARTED'
] as const;

export type ContactEmailLastErrorCode = (typeof CONTACT_EMAIL_LAST_ERROR_CODES)[number];

const RETRYABLE_LAST_ERROR_CODES = new Set<string>([
  'PROVIDER_REJECTED_400',
  'PROVIDER_REJECTED_401',
  'PROVIDER_REJECTED_403',
  'PROVIDER_REJECTED_404',
  'PROVIDER_REJECTED_422',
  'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW',
  'NOTIFICATION_NOT_STARTED'
]);

const ALLOWLISTED_4XX: Record<number, ContactEmailLastErrorCode> = {
  400: 'PROVIDER_REJECTED_400',
  401: 'PROVIDER_REJECTED_401',
  403: 'PROVIDER_REJECTED_403',
  404: 'PROVIDER_REJECTED_404',
  422: 'PROVIDER_REJECTED_422'
};

export function classifyResendFailure(status: number, hasErrorBody: boolean): ContactEmailLastErrorCode {
  if (hasErrorBody && status in ALLOWLISTED_4XX) {
    return ALLOWLISTED_4XX[status]!;
  }
  return 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW';
}

export function isContactEmailRetryable(state: string, lastError: string | null): boolean {
  if (state !== 'FAILED' || !lastError) return false;
  if (lastError === 'NOTIFICATION_SUPPRESSED' || lastError === 'LEAD_DELETED_SUPPRESSED') return false;
  return RETRYABLE_LAST_ERROR_CODES.has(lastError);
}

export function insertHoneypotSuppressedJobStmt(
  db: SqlDatabase,
  params: { jobId: string; leadId: string; dedupeKey: string; payloadJson: string; now: number }
): SqlStatement {
  return db.prepare(
    `INSERT INTO background_jobs(
       id, job_type, aggregate_id, dedupe_key, payload_document, state, attempts, next_attempt_at, last_error, created_at, completed_at
     ) VALUES(?,'CONTACT_EMAIL',?,?,?,'FAILED',0,?,'NOTIFICATION_SUPPRESSED',?,?)`
  ).bind(params.jobId, params.leadId, params.dedupeKey, params.payloadJson, params.now, params.now, params.now);
}

export function insertPendingContactEmailJobStmt(
  db: SqlDatabase,
  params: { jobId: string; leadId: string; dedupeKey: string; payloadJson: string; now: number }
): SqlStatement {
  return db.prepare(
    `INSERT INTO background_jobs(
       id, job_type, aggregate_id, dedupe_key, payload_document, state, attempts, next_attempt_at, last_error, created_at
     ) VALUES(?,'CONTACT_EMAIL',?,?,?,'PENDING',0,?,NULL,?)`
  ).bind(params.jobId, params.leadId, params.dedupeKey, params.payloadJson, params.now, params.now);
}

export function updateContactEmailLastErrorStmt(
  db: SqlDatabase,
  params: {
    jobId: string;
    state: 'FAILED' | 'PENDING' | 'RETRY_WAIT';
    lastError: ContactEmailLastErrorCode | null;
    completedAt?: number | null;
    nextAttemptAt?: number;
  }
): SqlStatement {
  if (params.lastError !== null && !CONTACT_EMAIL_LAST_ERROR_CODES.includes(params.lastError)) {
    throw new Error(`INVALID_CONTACT_EMAIL_LAST_ERROR:${params.lastError}`);
  }
  if (params.nextAttemptAt !== undefined) {
    return db.prepare(
      "UPDATE background_jobs SET state=?, last_error=?, completed_at=?, next_attempt_at=?, lease_until=NULL, lease_token=NULL WHERE id=? AND job_type='CONTACT_EMAIL'"
    ).bind(params.state, params.lastError, params.completedAt ?? null, params.nextAttemptAt, params.jobId);
  }
  return db.prepare(
    "UPDATE background_jobs SET state=?, last_error=?, completed_at=?, lease_until=NULL, lease_token=NULL WHERE id=? AND job_type='CONTACT_EMAIL'"
  ).bind(params.state, params.lastError, params.completedAt ?? null, params.jobId);
}

export function updateMediaOrImportJobStateStmt(
  db: SqlDatabase,
  params: {
    jobId: string;
    jobType: 'PROCESS_IMAGE' | 'PROCESS_IMPORT_ROW';
    state: 'FAILED' | 'RETRY_WAIT';
    attempts: number;
    nextAttemptAt: number;
    lastError: string;
    completedAt: number | null;
  }
): SqlStatement {
  return db.prepare(
    "UPDATE background_jobs SET state=?, attempts=?, next_attempt_at=?, last_error=?, completed_at=?, lease_until=NULL, lease_token=NULL WHERE id=? AND job_type=?"
  ).bind(params.state, params.attempts, params.nextAttemptAt, params.lastError, params.completedAt, params.jobId, params.jobType);
}
