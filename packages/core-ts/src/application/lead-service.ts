// WP-07 Lead Capture, Honeypot & Tombstone-Aware Admin Inbox Service (RT-06, RT-02, OD-03=B).
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, SqlDatabase, SqlStatement } from '../ports/index.ts';
import type { AtomicAssertion, BuildAuditInsertFn, RevisionMatchesFn, RunAtomicFn } from './admin-homepage.ts';
import { constantTimeEqual, decodeUtf8, fromBase64Url, hmacSha256B64u, sha256Hex, toBase64Url } from './auth-crypto.ts';
import {
  insertHoneypotSuppressedJobStmt,
  insertPendingContactEmailJobStmt,
  isContactEmailRetryable,
  updateContactEmailLastErrorStmt
} from './contact-email-last-error.ts';

export const LEAD_RETENTION_MS = 365 * 24 * 3600_000;
const VN_PHONE_REGEX = /^\+84[35789][0-9]{8}$/;

export interface LeadSubmitInput {
  name: string;
  phone: string;
  email?: string | null;
  region?: string | null;
  message?: string | null;
  sourceProjectId?: string | null;
  estimateProof?: string | null;
  website?: string;
  interestedService?: string | null;
}

export interface LeadReceiptDto {
  receiptCode: string;
  receivedAt: string;
}

export interface LeadDto {
  id: string;
  revision: number;
  receiptCode: string;
  name: string;
  phone: string;
  email: string | null;
  region: string | null;
  message: string | null;
  sourceProjectId: string | null;
  status: 'NEW' | 'PROCESSED';
  processedAt: string | null;
  createdAt: string;
  estimate: null;
  notification: {
    jobId: string;
    state: 'PENDING' | 'RUNNING' | 'RETRY_WAIT' | 'SUCCEEDED' | 'FAILED';
    attempts: number;
    lastErrorCode: string | null;
  };
  interestedService: string | null;
  adminNote: string | null;
}

export interface LeadServiceDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
  cursorSecret: string;
  runAtomic: RunAtomicFn;
  revisionMatches: RevisionMatchesFn;
  buildAuditInsert: BuildAuditInsertFn;
}

export interface LeadService {
  submitLead(params: { input: LeadSubmitInput; idempotencyKey: string; requestId: string }): Promise<LeadReceiptDto>;
  listLeads(params: { limit?: number; cursor?: string; status?: 'NEW' | 'PROCESSED' }): Promise<{ items: LeadDto[]; nextCursor: string | null }>;
  getLead(id: string): Promise<LeadDto>;
  setLeadStatus(params: {
    id: string;
    expectedRevision: number;
    status: 'NEW' | 'PROCESSED';
    adminNote?: string | null;
    adminId: string;
    requestId: string;
  }): Promise<LeadDto>;
  retryNotification(params: {
    id: string;
    expectedRevision: number;
    adminId: string;
    requestId: string;
  }): Promise<{ accepted: boolean; id: string }>;
}

export function normalizeVnPhone(raw: string): string {
  const cleaned = raw.replace(/[\s.-]/g, '');
  const normalized = cleaned.startsWith('0') ? `+84${cleaned.slice(1)}` : cleaned;
  if (!VN_PHONE_REGEX.test(normalized)) {
    throw new AppError('VALIDATION_FAILED', [{ path: '/phone', code: 'pattern', message: 'Số điện thoại Việt Nam không hợp lệ.' }]);
  }
  return normalized;
}

interface LeadRow {
  id: string;
  public_receipt_code: string;
  name: string;
  phone_normalized: string;
  email: string | null;
  region: string | null;
  message: string | null;
  source_project_id: string | null;
  interested_service: string | null;
  admin_note: string | null;
  status: 'NEW' | 'PROCESSED';
  processed_at: number | null;
  revision: number;
  created_at: number;
  job_id: string;
  job_state: LeadDto['notification']['state'];
  job_attempts: number;
  job_last_error: string | null;
}

function toDto(r: LeadRow): LeadDto {
  return {
    id: r.id,
    revision: r.revision,
    receiptCode: r.public_receipt_code,
    name: r.name,
    phone: r.phone_normalized,
    email: r.email,
    region: r.region,
    message: r.message,
    sourceProjectId: r.source_project_id,
    status: r.status,
    processedAt: r.processed_at !== null ? new Date(r.processed_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
    estimate: null,
    notification: {
      jobId: r.job_id,
      state: r.job_state,
      attempts: r.job_attempts,
      lastErrorCode: r.job_last_error
    },
    interestedService: r.interested_service,
    adminNote: r.admin_note
  };
}

async function encodeCursor(secret: string, payload: { ca: number; id: string; f: string }): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify({ v: 1, ...payload })));
  const sig = await hmacSha256B64u(secret, `lead:${body}`);
  return `${body}.${sig}`;
}

async function decodeCursor(secret: string, cursor: string, expectedFilter: string): Promise<{ ca: number; id: string }> {
  const dot = cursor.indexOf('.');
  if (dot <= 0 || dot !== cursor.lastIndexOf('.')) throw new AppError('INVALID_CURSOR');
  const body = cursor.slice(0, dot);
  const sig = cursor.slice(dot + 1);
  const expected = await hmacSha256B64u(secret, `lead:${body}`);
  if (!constantTimeEqual(sig, expected)) throw new AppError('INVALID_CURSOR');
  let parsed: { v?: number; ca?: number; id?: string; f?: string };
  try {
    parsed = JSON.parse(decodeUtf8(fromBase64Url(body))) as { v?: number; ca?: number; id?: string; f?: string };
  } catch {
    throw new AppError('INVALID_CURSOR');
  }
  if (
    parsed.v !== 1 ||
    typeof parsed.ca !== 'number' || !Number.isFinite(parsed.ca) ||
    typeof parsed.id !== 'string' || !parsed.id ||
    parsed.f !== expectedFilter
  ) {
    throw new AppError('INVALID_CURSOR');
  }
  return { ca: parsed.ca, id: parsed.id };
}

export function createLeadService(deps: LeadServiceDeps): LeadService {
  const { db, clock, ids, cursorSecret, runAtomic, revisionMatches, buildAuditInsert } = deps;

  async function hasTombstoneTables(): Promise<boolean> {
    const res = (await db.prepare(
      "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type='table' AND name IN ('lead_deletion_requests','lead_suppressions')"
    ).first<{ cnt: number }>());
    return (res?.cnt ?? 0) === 2;
  }

  async function inboxFilterSql(): Promise<{ clause: string; binds: unknown[] }> {
    const cutoff = clock.now() - LEAD_RETENTION_MS;
    const hasTables = await hasTombstoneTables();
    const tombstoneClause = hasTables
      ? ' AND NOT EXISTS(SELECT 1 FROM lead_deletion_requests d WHERE d.lead_id=l.id) AND NOT EXISTS(SELECT 1 FROM lead_suppressions s WHERE s.lead_id=l.id)'
      : '';
    return { clause: `l.created_at > ?${tombstoneClause}`, binds: [cutoff] };
  }

  async function loadVisibleLead(id: string): Promise<LeadRow | null> {
    const { clause, binds } = await inboxFilterSql();
    return db.prepare(
      `SELECT l.id, l.public_receipt_code, l.name, l.phone_normalized, l.email, l.region, l.message,
              l.source_project_id, l.interested_service, l.admin_note, l.status, l.processed_at, l.revision, l.created_at,
              j.id AS job_id, j.state AS job_state, j.attempts AS job_attempts, j.last_error AS job_last_error
       FROM leads l
       JOIN background_jobs j ON j.aggregate_id = l.id AND j.job_type = 'CONTACT_EMAIL'
       WHERE l.id = ? AND ${clause}`
    ).bind(id, ...binds).first<LeadRow>();
  }

  return {
    async submitLead({ input, idempotencyKey, requestId }) {
      const phone = normalizeVnPhone(input.phone);
      const fingerprint = await sha256Hex(JSON.stringify({ ...input, phone }));

      const existing = await db.prepare(
        'SELECT public_receipt_code, request_fingerprint, created_at FROM leads WHERE idempotency_key=?'
      ).bind(idempotencyKey).first<{ public_receipt_code: string; request_fingerprint: string; created_at: number }>();

      if (existing) {
        if (existing.request_fingerprint !== fingerprint) throw new AppError('IDEMPOTENCY_PAYLOAD_CONFLICT');
        return { receiptCode: existing.public_receipt_code, receivedAt: new Date(existing.created_at).toISOString() };
      }

      const leadId = ids.uuid();
      const jobId = ids.uuid();
      const now = clock.now();
      const receiptCode = `KGX-${leadId.slice(0, 8).toUpperCase()}`;
      const isHoneypot = typeof input.website === 'string' && input.website.trim().length > 0;

      const assertions: AtomicAssertion[] = [
        {
          key: 'lead-idem-free',
          sql: 'NOT EXISTS(SELECT 1 FROM leads WHERE idempotency_key=?)',
          binds: [idempotencyKey],
          onFail: 'IDEMPOTENCY_PAYLOAD_CONFLICT'
        }
      ];
      if (input.sourceProjectId) {
        assertions.push({
          key: 'source-project-published',
          sql: "EXISTS(SELECT 1 FROM projects WHERE id=? AND status='PUBLISHED')",
          binds: [input.sourceProjectId],
          onFail: 'VALIDATION_FAILED'
        });
      }

      const payloadJson = JSON.stringify({ leadId, receiptCode });
      const statements: SqlStatement[] = [
        db.prepare(
          `INSERT INTO leads(
             id, public_receipt_code, idempotency_key, request_fingerprint, name, phone_normalized,
             email, region, message, source_project_id, interested_service, admin_note,
             status, processed_at, revision, created_at
           ) VALUES(?,?,?,?,?,?,?,?,?,?,?,NULL,'NEW',NULL,0,?)`
        ).bind(
          leadId, receiptCode, idempotencyKey, fingerprint, input.name.trim(), phone,
          input.email ?? null, input.region ?? null, input.message ?? null,
          input.sourceProjectId ?? null, input.interestedService ?? null, now
        )
      ];

      if (isHoneypot) {
        statements.push(
          insertHoneypotSuppressedJobStmt(db, {
            jobId, leadId, dedupeKey: `contact-email:${leadId}`, payloadJson, now
          }),
          buildAuditInsert(db, {
            adminId: null,
            action: 'LEAD_NOTIFICATION_SUPPRESSED',
            targetType: 'lead',
            targetId: leadId,
            requestId,
            summary: { reason: 'HONEYPOT_TRIGGERED' }
          }, ids, clock)
        );
      } else {
        statements.push(
          insertPendingContactEmailJobStmt(db, {
            jobId, leadId, dedupeKey: `contact-email:${leadId}`, payloadJson, now
          })
        );
      }

      try {
        await runAtomic(db, requestId, { assertions, statements });
      } catch (err) {
        if (err instanceof AppError && err.code === 'IDEMPOTENCY_PAYLOAD_CONFLICT') {
          const raced = await db.prepare(
            'SELECT public_receipt_code, request_fingerprint, created_at FROM leads WHERE idempotency_key=?'
          ).bind(idempotencyKey).first<{ public_receipt_code: string; request_fingerprint: string; created_at: number }>();
          if (raced && raced.request_fingerprint === fingerprint) {
            return { receiptCode: raced.public_receipt_code, receivedAt: new Date(raced.created_at).toISOString() };
          }
        }
        throw err;
      }
      return { receiptCode, receivedAt: new Date(now).toISOString() };
    },

    async listLeads({ limit = 20, cursor, status }) {
      const lim = Math.min(Math.max(limit, 1), 100);
      const { clause, binds } = await inboxFilterSql();
      const where = [clause];
      const allBinds: unknown[] = [...binds];
      const filter = status ?? '';
      if (status) {
        where.push('l.status = ?');
        allBinds.push(status);
      }
      if (cursor) {
        const cur = await decodeCursor(cursorSecret, cursor, filter);
        where.push('(l.created_at < ? OR (l.created_at = ? AND l.id < ?))');
        allBinds.push(cur.ca, cur.ca, cur.id);
      }
      const rows = (await db.prepare(
        `SELECT l.id, l.public_receipt_code, l.name, l.phone_normalized, l.email, l.region, l.message,
                l.source_project_id, l.interested_service, l.admin_note, l.status, l.processed_at, l.revision, l.created_at,
                j.id AS job_id, j.state AS job_state, j.attempts AS job_attempts, j.last_error AS job_last_error
         FROM leads l
         JOIN background_jobs j ON j.aggregate_id = l.id AND j.job_type = 'CONTACT_EMAIL'
         WHERE ${where.join(' AND ')}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT ?`
      ).bind(...allBinds, lim + 1).all<LeadRow>()).results;

      const hasMore = rows.length > lim;
      const slice = hasMore ? rows.slice(0, lim) : rows;
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last ? await encodeCursor(cursorSecret, { ca: last.created_at, id: last.id, f: filter }) : null;
      return { items: slice.map(toDto), nextCursor };
    },

    async getLead(id) {
      const row = await loadVisibleLead(id);
      if (!row) throw new AppError('NOT_FOUND');
      return toDto(row);
    },

    async setLeadStatus({ id, expectedRevision, status, adminNote, adminId, requestId }) {
      const existing = await loadVisibleLead(id);
      if (!existing) throw new AppError('NOT_FOUND');

      const now = clock.now();
      const processedAt = status === 'PROCESSED' ? (existing.processed_at ?? now) : null;
      const nextNote = adminNote === undefined ? existing.admin_note : adminNote;

      await runAtomic(db, requestId, {
        assertions: [revisionMatches('leads', id, expectedRevision)],
        statements: [
          db.prepare('UPDATE leads SET status=?, processed_at=?, admin_note=?, revision=revision+1 WHERE id=?')
            .bind(status, processedAt, nextNote, id),
          buildAuditInsert(db, {
            adminId,
            action: 'LEAD_STATUS_CHANGED',
            targetType: 'lead',
            targetId: id,
            requestId,
            summary: { fields: ['status', 'revision'], fromStatus: existing.status, toStatus: status, revision: expectedRevision + 1 }
          }, ids, clock)
        ]
      });

      return toDto((await loadVisibleLead(id))!);
    },

    async retryNotification({ id, expectedRevision, adminId, requestId }) {
      const existing = await loadVisibleLead(id);
      if (!existing) throw new AppError('NOT_FOUND');

      if (!isContactEmailRetryable(existing.job_state, existing.job_last_error)) {
        throw new AppError('NOTIFICATION_NOT_RETRYABLE');
      }

      await runAtomic(db, requestId, {
        assertions: [
          revisionMatches('leads', id, expectedRevision),
          {
            key: 'job-failed',
            sql: "EXISTS(SELECT 1 FROM background_jobs WHERE id=? AND state='FAILED')",
            binds: [existing.job_id],
            onFail: 'NOTIFICATION_NOT_RETRYABLE'
          }
        ],
        statements: [
          db.prepare('UPDATE leads SET revision=revision+1 WHERE id=?').bind(id),
          updateContactEmailLastErrorStmt(db, {
            jobId: existing.job_id,
            state: 'PENDING',
            lastError: null,
            completedAt: null,
            nextAttemptAt: clock.now()
          }),
          buildAuditInsert(db, {
            adminId,
            action: 'NOTIFICATION_RETRY_REQUESTED',
            targetType: 'notification_job',
            targetId: existing.job_id,
            requestId,
            summary: { fields: ['status', 'revision'], revision: expectedRevision + 1 }
          }, ids, clock)
        ]
      });

      return { accepted: true, id: existing.job_id };
    }
  };
}
