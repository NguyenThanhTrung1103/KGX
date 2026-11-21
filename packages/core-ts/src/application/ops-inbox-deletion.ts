// WP-08 Path 1 Ed25519 Ops-Inbox Lead Deletion Processor (TDD §E.12, RT-01A conditional, RT-02, RT-06).
// Uses Web Crypto Ed25519 + canonical command_receipts ('cli-plan', 'cli-plan-used', 'cli-nonce').
// Writes LEAD_DELETED_SUPPRESSED only through contact-email-last-error.ts (HIGH-3).
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, SqlDatabase, SqlStatement } from '../ports/index.ts';
import type { AtomicAssertion, BuildAuditInsertFn, RunAtomicFn } from './admin-homepage.ts';
import { sha256Hex } from './auth-crypto.ts';
import { updateContactEmailLastErrorStmt } from './contact-email-last-error.ts';

export const CLI_MAX_TTL_MS = 15 * 60_000;
export const HARD_DELETE_GRACE_MS = 7 * 24 * 3600_000;

export interface SignedDeletionCommand {
  action: 'PLAN' | 'APPLY';
  receiptCode: string;
  planId: string;
  confirmCode?: string;
  nonce: string;
  issuedAt: number;
  expiresAt: number;
  signatureB64u: string;
}

export interface OpsInboxDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
  ownerPublicKeySpkiB64u: string;
  runAtomic: RunAtomicFn;
  buildAuditInsert: BuildAuditInsertFn;
}

function fromB64u(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function canonicalCommandMessage(cmd: Omit<SignedDeletionCommand, 'signatureB64u'>): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({
    action: cmd.action,
    receiptCode: cmd.receiptCode,
    planId: cmd.planId,
    confirmCode: cmd.confirmCode ?? null,
    nonce: cmd.nonce,
    issuedAt: cmd.issuedAt,
    expiresAt: cmd.expiresAt
  }));
}

export async function verifyEd25519Command(cmd: SignedDeletionCommand, spkiB64u: string): Promise<boolean> {
  try {
    const keyBytes = fromB64u(spkiB64u);
    const key = await crypto.subtle.importKey('spki', keyBytes.buffer as ArrayBuffer, { name: 'Ed25519' }, false, ['verify']);
    const sigBytes = fromB64u(cmd.signatureB64u);
    const msg = canonicalCommandMessage(cmd);
    return await crypto.subtle.verify('Ed25519', key, sigBytes.buffer as ArrayBuffer, msg.buffer as ArrayBuffer);
  } catch {
    return false;
  }
}

export async function processOpsInboxCommand(
  deps: OpsInboxDeps,
  cmd: SignedDeletionCommand,
  requestId: string
): Promise<{ status: 'PLANNED' | 'APPLIED' | 'ALREADY_APPLIED'; leadId: string }> {
  const { db, clock, ids, ownerPublicKeySpkiB64u, runAtomic, buildAuditInsert } = deps;
  const now = clock.now();

  if (cmd.expiresAt <= cmd.issuedAt || cmd.expiresAt - cmd.issuedAt > CLI_MAX_TTL_MS || now >= cmd.expiresAt) {
    throw new AppError('VALIDATION_FAILED');
  }

  const validSig = await verifyEd25519Command(cmd, ownerPublicKeySpkiB64u);
  if (!validSig) throw new AppError('AUTH_REQUIRED');

  const lead = await db.prepare('SELECT id FROM leads WHERE public_receipt_code=?')
    .bind(cmd.receiptCode).first<{ id: string }>();
  if (!lead) throw new AppError('NOT_FOUND');

  if (cmd.action === 'PLAN') {
    if (!cmd.confirmCode) throw new AppError('VALIDATION_FAILED');
    const fp = await sha256Hex(`${cmd.confirmCode}:${cmd.expiresAt}:${cmd.receiptCode}`);
    await runAtomic(db, requestId, {
      assertions: [
        { key: 'nonce-unused', sql: "NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-nonce' AND idempotency_key=?)", binds: [cmd.nonce], onFail: 'REVISION_CONFLICT' },
        { key: 'plan-unused', sql: "NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-plan' AND idempotency_key=?)", binds: [cmd.planId], onFail: 'REVISION_CONFLICT' }
      ],
      statements: [
        db.prepare("INSERT INTO command_receipts(scope,idempotency_key,request_fingerprint,result_id,created_at) VALUES('cli-nonce',?,?,?,?)")
          .bind(cmd.nonce, cmd.planId, lead.id, cmd.expiresAt),
        db.prepare("INSERT INTO command_receipts(scope,idempotency_key,request_fingerprint,result_id,created_at) VALUES('cli-plan',?,?,?,?)")
          .bind(cmd.planId, fp, lead.id, cmd.expiresAt)
      ]
    });
    return { status: 'PLANNED', leadId: lead.id };
  }

  // APPLY
  if (!cmd.confirmCode) throw new AppError('VALIDATION_FAILED');
  const already = await db.prepare("SELECT result_id FROM command_receipts WHERE scope='cli-plan-used' AND idempotency_key=?")
    .bind(cmd.planId).first<{ result_id: string }>();
  if (already) return { status: 'ALREADY_APPLIED', leadId: already.result_id };

  const expectedFp = await sha256Hex(`${cmd.confirmCode}:${cmd.expiresAt}:${cmd.receiptCode}`);
  const eventId = ids.uuid();
  const job = await db.prepare("SELECT id FROM background_jobs WHERE aggregate_id=? AND job_type='CONTACT_EMAIL'")
    .bind(lead.id).first<{ id: string }>();

  const assertions: AtomicAssertion[] = [
    { key: 'nonce-unused', sql: "NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-nonce' AND idempotency_key=?)", binds: [cmd.nonce], onFail: 'REVISION_CONFLICT' },
    { key: 'plan-valid', sql: "EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-plan' AND idempotency_key=? AND request_fingerprint=? AND result_id=? AND created_at>?)", binds: [cmd.planId, expectedFp, lead.id, now], onFail: 'VALIDATION_FAILED' },
    { key: 'plan-not-used', sql: "NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope='cli-plan-used' AND idempotency_key=?)", binds: [cmd.planId], onFail: 'REVISION_CONFLICT' }
  ];

  const ledgerDoc = JSON.stringify({ schemaVersion: 1, eventId, leadId: lead.id, requestedAt: now });
  const statements: SqlStatement[] = [
    db.prepare("INSERT INTO command_receipts(scope,idempotency_key,request_fingerprint,result_id,created_at) VALUES('cli-nonce',?,?,?,?)")
      .bind(cmd.nonce, cmd.planId, lead.id, cmd.expiresAt),
    db.prepare("INSERT INTO command_receipts(scope,idempotency_key,request_fingerprint,result_id,created_at) VALUES('cli-plan-used',?,?,?,?)")
      .bind(cmd.planId, expectedFp, lead.id, now),
    db.prepare("INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase) VALUES(?,?,?,?,'TOMBSTONED')")
      .bind(lead.id, eventId, now, now + HARD_DELETE_GRACE_MS),
    db.prepare('INSERT INTO lead_suppressions(lead_id,event_id,effective_at) VALUES(?,?,?)')
      .bind(lead.id, eventId, now),
    db.prepare("UPDATE leads SET admin_note=NULL, email=NULL, region=NULL, message=NULL, revision=revision+1 WHERE id=?")
      .bind(lead.id),
    db.prepare("INSERT INTO ledger_exports(event_id,lead_id,state,record_document,attempts,next_attempt_at) VALUES(?,?,'PENDING',?,0,?)")
      .bind(eventId, lead.id, ledgerDoc, now),
    ...(job ? [updateContactEmailLastErrorStmt(db, { jobId: job.id, state: 'FAILED', lastError: 'LEAD_DELETED_SUPPRESSED', completedAt: now })] : []),
    buildAuditInsert(db, {
      adminId: null,
      action: 'LEAD_DELETION_REQUESTED',
      targetType: 'lead',
      targetId: lead.id,
      requestId,
      summary: { fields: ['status', 'revision'], reason: 'CLI_DELETION_APPLIED' }
    }, ids, clock)
  ];

  await runAtomic(db, requestId, { assertions, statements });
  return { status: 'APPLIED', leadId: lead.id };
}
