// DOD-L3-07 PREPARATION: audit writer. Produces ONE statement to be placed inside the same runAtomic batch as the
// mutation (TDD §D.3: audit in the same transaction). Summary is a closed, typed allowlist so PII/tokens cannot be
// stored (no free-text field). Insert-only API: this module never updates or deletes audit rows.
import type { Clock, IdGenerator, SqlDatabase, SqlStatement } from '../../ports/index.ts';

// Contract names: LEAD_NOTIFICATION_SUPPRESSED (TDD §E.3a), LEAD_DELETION_REQUESTED (TDD §E.12).
// Other names are implementation identifiers for the DOD-L3-07 event catalog.
export const AUDIT_ACTIONS = new Set([
  'ADMIN_LOGIN', 'ADMIN_LOGOUT', 'ADMIN_SESSION_REVOKED', 'ADMIN_RECOVERED',
  'CLI_KEY_ROTATED', 'CLI_KEY_REVOKED',
  'PROJECT_PUBLISHED', 'PROJECT_UNPUBLISHED', 'PROJECT_SLUG_CHANGED',
  'HOMEPAGE_SECTION_UPDATED', 'IMPORT_CONFIRMED',
  'LEAD_STATUS_CHANGED', 'NOTIFICATION_RETRY_REQUESTED',
  'LEAD_NOTIFICATION_SUPPRESSED', 'LEAD_DELETION_REQUESTED'
]);
const TARGET_TYPES = new Set(['admin_session', 'admin', 'cli_key', 'project', 'homepage_section', 'import_batch', 'lead', 'notification_job']);
const SECTION_KEYS = new Set(['hero', 'services', 'about', 'factory', 'contact']);
// Field names that may be listed as "changed"; contact/PII fields are deliberately absent.
const FIELD_NAMES = new Set(['status', 'slug', 'title', 'summary', 'body', 'category', 'services', 'media', 'seo', 'content', 'revision', 'session', 'key']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Z][A-Z0-9_]{0,63}$/;
const MAX_SUMMARY_BYTES = 1024;

export interface AuditSummary {
  fields?: string[];
  fromStatus?: string;
  toStatus?: string;
  revision?: number;
  count?: number;
  reason?: string;
}

export interface AuditEntry {
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  requestId: string;
  summary: AuditSummary;
}

function fail(code: string): never {
  throw new Error(code);
}

export function validateAuditEntry(e: AuditEntry): string {
  if (!AUDIT_ACTIONS.has(e.action)) fail('AUDIT_ACTION_NOT_ALLOWED');
  if (!TARGET_TYPES.has(e.targetType)) fail('AUDIT_TARGET_TYPE_NOT_ALLOWED');
  if (!(UUID.test(e.targetId) || (e.targetType === 'homepage_section' && SECTION_KEYS.has(e.targetId)))) fail('AUDIT_TARGET_ID_INVALID');
  if (!UUID.test(e.requestId)) fail('AUDIT_REQUEST_ID_INVALID');
  const s = e.summary ?? {};
  const allowed = new Set(['fields', 'fromStatus', 'toStatus', 'revision', 'count', 'reason']);
  for (const k of Object.keys(s)) if (!allowed.has(k)) fail('AUDIT_SUMMARY_KEY_NOT_ALLOWED');
  if (s.fields !== undefined && (!Array.isArray(s.fields) || s.fields.length > 20 || s.fields.some(f => !FIELD_NAMES.has(f)))) fail('AUDIT_SUMMARY_FIELDS_INVALID');
  for (const k of ['fromStatus', 'toStatus', 'reason'] as const) if (s[k] !== undefined && !(typeof s[k] === 'string' && CODE.test(s[k]!))) fail('AUDIT_SUMMARY_CODE_INVALID');
  for (const k of ['revision', 'count'] as const) if (s[k] !== undefined && !(Number.isSafeInteger(s[k]) && s[k]! >= 0)) fail('AUDIT_SUMMARY_NUMBER_INVALID');
  const json = JSON.stringify(s);
  if (new TextEncoder().encode(json).length > MAX_SUMMARY_BYTES) fail('AUDIT_SUMMARY_TOO_LARGE');
  return json;
}

export function auditInsert(db: SqlDatabase, e: AuditEntry, ids: IdGenerator, clock: Clock): SqlStatement {
  const summary = validateAuditEntry(e);
  return db
    .prepare('INSERT INTO audit_entries(id, admin_id, action, target_type, target_id, request_id, safe_change_summary, created_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(ids.uuid(), e.adminId, e.action, e.targetType, e.targetId, e.requestId, summary, clock.now());
}
