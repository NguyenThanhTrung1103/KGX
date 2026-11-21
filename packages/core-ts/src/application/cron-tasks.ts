// WP-09 Staggered Cron Triggers (T1–T4), PROCESS_IMAGE, PROCESS_IMPORT_ROW, T2 ops-inbox, RT-04, RT-02, and BM-09.
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, ImageTransformPort, R2BucketPort, ResendPort, SqlDatabase, SqlStatement } from '../ports/index.ts';
import type { BuildAuditInsertFn, RunAtomicFn } from './admin-homepage.ts';
import { sha256Hex } from './auth-crypto.ts';
import { classifyResendFailure, updateContactEmailLastErrorStmt, updateMediaOrImportJobStateStmt } from './contact-email-last-error.ts';
import { inspectStaticImage } from './media-image-guard.ts';
import type { MediaService } from './media-service.ts';
import { processOpsInboxCommand, type SignedDeletionCommand } from './ops-inbox-deletion.ts';
import { fetchSafeRemoteImage, type FetchLike } from './ssrf-fetch.ts';

export const ALLOWED_TASK_KINDS = new Set(['LEDGER_EXPORT', 'LEAD_DELETE', 'GC_MARK', 'GC_SWEEP', 'LEASE_RECLAIM'] as const);
const AUTO_RETRY_WINDOW_MS = 23 * 3600_000;
const LEASE_TTL_MS = 60_000;
const DAY_7_MS = 7 * 24 * 3600_000;
const DAY_30_MS = 30 * 24 * 3600_000;
const DAY_90_MS = 90 * 24 * 3600_000;
const DAY_365_MS = 365 * 24 * 3600_000;

export type { ResendPort };

export async function runT1Dispatcher(deps: {
  db: SqlDatabase;
  resend: ResendPort;
  clock: Clock;
}): Promise<{ processed: number; succeeded: number; failed: number; retried: number }> {
  const { db, resend, clock } = deps;
  const now = clock.now();

  const hasTombstones = (await db.prepare(
    "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type='table' AND name IN ('lead_deletion_requests','lead_suppressions')"
  ).first<{ cnt: number }>())?.cnt === 2;

  const tombstoneClause = hasTombstones
    ? ' AND NOT EXISTS(SELECT 1 FROM lead_deletion_requests d WHERE d.lead_id=j.aggregate_id) AND NOT EXISTS(SELECT 1 FROM lead_suppressions s WHERE s.lead_id=j.aggregate_id)'
    : '';

  const due = (await db.prepare(
    `SELECT j.id, j.aggregate_id, j.payload_document, j.attempts, j.created_at
     FROM background_jobs j
     WHERE j.job_type='CONTACT_EMAIL'
       AND ((j.state IN ('PENDING','RETRY_WAIT') AND j.next_attempt_at <= ?) OR (j.state='RUNNING' AND j.lease_until IS NOT NULL AND j.lease_until <= ?))
       AND (j.last_error IS NULL OR j.last_error NOT IN ('NOTIFICATION_SUPPRESSED','LEAD_DELETED_SUPPRESSED'))${tombstoneClause}
     ORDER BY j.next_attempt_at ASC, j.created_at ASC, j.id ASC LIMIT 1`
  ).bind(now, now).all<{ id: string; aggregate_id: string; payload_document: string; attempts: number; created_at: number }>()).results;

  if (due.length === 0) return { processed: 0, succeeded: 0, failed: 0, retried: 0 };
  const job = due[0]!;

  const leaseToken = crypto.randomUUID();
  const claimRes = await db.prepare(
    "UPDATE background_jobs SET state='RUNNING', lease_until=?, lease_token=? WHERE id=? AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at <= ?) OR (state='RUNNING' AND lease_until <= ?))"
  ).bind(now + LEASE_TTL_MS, leaseToken, job.id, now, now).run() as { meta?: { changes?: number } };
  if ((claimRes?.meta?.changes ?? 1) === 0) {
    return { processed: 0, succeeded: 0, failed: 0, retried: 0 };
  }

  if (now - job.created_at > AUTO_RETRY_WINDOW_MS) {
    await db.batch([
      updateContactEmailLastErrorStmt(db, { jobId: job.id, state: 'FAILED', lastError: 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW', completedAt: now })
    ]);
    return { processed: 1, succeeded: 0, failed: 1, retried: 0 };
  }

  const payload = JSON.parse(job.payload_document) as { receiptCode?: string };
  let res: { ok: boolean; status: number; hasErrorBody: boolean; providerId?: string };
  try {
    res = await resend.sendContactEmail({
      idempotencyKey: `contact-email:${job.aggregate_id}`,
      leadId: job.aggregate_id,
      receiptCode: payload.receiptCode ?? ''
    });
  } catch {
    res = { ok: false, status: 503, hasErrorBody: false };
  }

  if (res.ok) {
    await db.prepare(
      "UPDATE background_jobs SET state='SUCCEEDED', attempts=attempts+1, provider_reference=?, completed_at=?, lease_until=NULL, lease_token=NULL WHERE id=?"
    ).bind(res.providerId ?? null, now, job.id).run();
    return { processed: 1, succeeded: 1, failed: 0, retried: 0 };
  }

  const code = classifyResendFailure(res.status, res.hasErrorBody);
  const isPermanent4xx = code.startsWith('PROVIDER_REJECTED_');
  const nextAttemptAt = now + Math.min(3600_000, 60_000 * (2 ** Math.min(job.attempts, 6)));

  if (!isPermanent4xx && now + 60_000 - job.created_at <= AUTO_RETRY_WINDOW_MS) {
    await db.batch([
      db.prepare('UPDATE background_jobs SET attempts=attempts+1 WHERE id=?').bind(job.id),
      updateContactEmailLastErrorStmt(db, {
        jobId: job.id,
        state: 'RETRY_WAIT',
        lastError: code,
        completedAt: null,
        nextAttemptAt
      })
    ]);
    return { processed: 1, succeeded: 0, failed: 0, retried: 1 };
  }

  await db.batch([
    db.prepare('UPDATE background_jobs SET attempts=attempts+1 WHERE id=?').bind(job.id),
    updateContactEmailLastErrorStmt(db, { jobId: job.id, state: 'FAILED', lastError: code, completedAt: now })
  ]);
  return { processed: 1, succeeded: 0, failed: 1, retried: 0 };
}

export async function runProcessImageJobs(deps: {
  db: SqlDatabase;
  mediaService: Pick<MediaService, 'processMediaJob'>;
  clock: Clock;
}): Promise<{ processed: number; succeeded: number; failed: number }> {
  const { db, mediaService, clock } = deps;
  const now = clock.now();
  const due = (await db.prepare(
    `SELECT id, aggregate_id, attempts FROM background_jobs
     WHERE job_type='PROCESS_IMAGE'
       AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at <= ?) OR (state='RUNNING' AND lease_until IS NOT NULL AND lease_until <= ?))
     ORDER BY next_attempt_at ASC, created_at ASC, id ASC LIMIT 1`
  ).bind(now, now).all<{ id: string; aggregate_id: string; attempts: number }>()).results;

  if (due.length === 0) return { processed: 0, succeeded: 0, failed: 0 };
  const job = due[0]!;
  const leaseToken = crypto.randomUUID();
  const claim = await db.prepare(
    "UPDATE background_jobs SET state='RUNNING', lease_until=?, lease_token=? WHERE id=? AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at <= ?) OR (state='RUNNING' AND lease_until <= ?))"
  ).bind(now + LEASE_TTL_MS, leaseToken, job.id, now, now).run() as { meta?: { changes?: number } };
  if ((claim?.meta?.changes ?? 1) === 0) return { processed: 0, succeeded: 0, failed: 0 };

  try {
    await mediaService.processMediaJob(job.aggregate_id);
    await db.prepare(
      "UPDATE background_jobs SET state='SUCCEEDED', attempts=attempts+1, completed_at=?, lease_until=NULL, lease_token=NULL WHERE id=?"
    ).bind(now, job.id).run();
    return { processed: 1, succeeded: 1, failed: 0 };
  } catch (err) {
    const safeCode = err instanceof AppError ? err.code : 'STORAGE_UNAVAILABLE';
    const attempts = job.attempts + 1;
    const terminal = attempts >= 3;
    await db.batch([
      updateMediaOrImportJobStateStmt(db, {
        jobId: job.id,
        jobType: 'PROCESS_IMAGE',
        state: terminal ? 'FAILED' : 'RETRY_WAIT',
        attempts,
        nextAttemptAt: now + 60_000 * attempts,
        lastError: safeCode,
        completedAt: terminal ? now : null
      }),
      ...(terminal
        ? [db.prepare("UPDATE media_assets SET status='FAILED', safe_error=?, updated_at=? WHERE id=?").bind(safeCode, now, job.aggregate_id)]
        : [])
    ]);
    return { processed: 1, succeeded: 0, failed: 1 };
  }
}

export async function runProcessImportRowJobs(deps: {
  db: SqlDatabase;
  bucket: R2BucketPort;
  images?: ImageTransformPort;
  mediaService: Pick<MediaService, 'processMediaJob'>;
  clock: Clock;
  ids: IdGenerator;
  fetcher?: FetchLike;
}): Promise<{ processed: number; succeeded: number; failed: number }> {
  const { db, bucket, images, mediaService, clock, ids, fetcher } = deps;
  const now = clock.now();
  const due = (await db.prepare(
    `SELECT id, aggregate_id, payload_document, attempts FROM background_jobs
     WHERE job_type='PROCESS_IMPORT_ROW'
       AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at <= ?) OR (state='RUNNING' AND lease_until IS NOT NULL AND lease_until <= ?))
     ORDER BY next_attempt_at ASC, created_at ASC, id ASC LIMIT 1`
  ).bind(now, now).all<{ id: string; aggregate_id: string; payload_document: string; attempts: number }>()).results;

  if (due.length === 0) return { processed: 0, succeeded: 0, failed: 0 };
  const job = due[0]!;
  const leaseToken = crypto.randomUUID();
  const claim = await db.prepare(
    "UPDATE background_jobs SET state='RUNNING', lease_until=?, lease_token=? WHERE id=? AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at <= ?) OR (state='RUNNING' AND lease_until <= ?))"
  ).bind(now + LEASE_TTL_MS, leaseToken, job.id, now, now).run() as { meta?: { changes?: number } };
  if ((claim?.meta?.changes ?? 1) === 0) return { processed: 0, succeeded: 0, failed: 0 };

  const payload = JSON.parse(job.payload_document) as {
    projectId: string;
    refs: { url: string; usage: 'COVER' | 'GALLERY' | 'BEFORE' | 'AFTER'; sortOrder: number; alt: string }[];
  };

  try {
    const hasGenerations = Boolean(await db.prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='asset_generations'"
    ).first<{ ok: number }>());

    for (const ref of payload.refs) {
      // Per-ref idempotency: skip refs already attached to this project from an earlier partial attempt
      const existingAttachment = await db.prepare(
        'SELECT 1 AS ok FROM project_media WHERE project_id=? AND usage=? AND sort_order=?'
      ).bind(payload.projectId, ref.usage, ref.sortOrder).first<{ ok: number }>();
      if (existingAttachment) continue;

      const bytes = await fetchSafeRemoteImage(ref.url, fetcher);
      const info = inspectStaticImage(bytes);
      const checksum = await sha256Hex(bytes);

      // Dedupe identical remote image bytes if already stored (READY or PENDING) to prevent duplicate R2 uploads on retry
      const existingMedia = await db.prepare("SELECT id, status FROM media_assets WHERE checksum=? AND status IN ('READY','PENDING')")
        .bind(checksum).first<{ id: string; status: string }>();

      let mediaId: string;
      const stmts: SqlStatement[] = [];
      if (existingMedia) {
        mediaId = existingMedia.id;
        if (existingMedia.status === 'PENDING' && images) {
          await mediaService.processMediaJob(mediaId);
        }
      } else {
        mediaId = ids.uuid();
        const sourceKey = `media/source/${mediaId}/import.${info.ext}`;
        await bucket.put(sourceKey, bytes, { httpMetadata: { contentType: info.mimeType } });
        stmts.push(
          db.prepare(
            `INSERT INTO media_assets(
               id, source_kind, private_source_key, source_url, original_filename, detected_type,
               byte_size, width, height, checksum, default_alt, status, safe_error, revision, created_at, updated_at
             ) VALUES(?,'REMOTE',?,?,?, ?,?,?,?,?, ?, 'PENDING', NULL, 0, ?, ?)`
          ).bind(mediaId, sourceKey, ref.url, `import.${info.ext}`, info.mimeType, bytes.byteLength, info.width, info.height, checksum, ref.alt, now, now)
        );
        if (hasGenerations) {
          stmts.push(
            db.prepare(
              "INSERT OR IGNORE INTO asset_generations(asset_id, generation, lifecycle, revision) VALUES(?,'g1','ACTIVE',0)"
            ).bind(mediaId)
          );
        }
        if (!images) {
          // Enqueue PROCESS_IMAGE so media_assets never gets stuck PENDING without a background job
          stmts.push(
            db.prepare(
              `INSERT OR IGNORE INTO background_jobs(
                 id, job_type, aggregate_id, dedupe_key, payload_document, state, attempts, next_attempt_at, created_at
               ) VALUES(?,'PROCESS_IMAGE',?,?,?,'PENDING',0,?,?)`
            ).bind(ids.uuid(), mediaId, `process-image:${mediaId}:0`, JSON.stringify({ mediaId }), now, now)
          );
        }
      }

      if (hasGenerations && existingMedia) {
        stmts.push(
          db.prepare(
            "INSERT OR IGNORE INTO asset_generations(asset_id, generation, lifecycle, revision) VALUES(?,'g1','ACTIVE',0)"
          ).bind(mediaId)
        );
      }

      stmts.push(
        db.prepare(
          'INSERT OR IGNORE INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt) VALUES(?,?,?,?,?,?)'
        ).bind(ids.uuid(), payload.projectId, mediaId, ref.usage, ref.sortOrder, ref.alt)
      );

      await db.batch(stmts);

      if (!existingMedia && images) {
        await mediaService.processMediaJob(mediaId);
      }
    }

    await db.prepare(
      "UPDATE background_jobs SET state='SUCCEEDED', attempts=attempts+1, completed_at=?, lease_until=NULL, lease_token=NULL WHERE id=?"
    ).bind(now, job.id).run();
    return { processed: 1, succeeded: 1, failed: 0 };
  } catch (err) {
    const safeCode = err instanceof AppError ? err.code : 'REMOTE_SOURCE_FORBIDDEN';
    const permanent = safeCode === 'REMOTE_SOURCE_FORBIDDEN' || safeCode === 'UNSUPPORTED_MEDIA_TYPE' || safeCode === 'PAYLOAD_TOO_LARGE' || safeCode === 'IMAGE_PIXEL_LIMIT';
    const attempts = job.attempts + 1;
    const terminal = permanent || attempts >= 3;
    await db.prepare('SELECT 1').first(); // keep async flow clean
    await updateMediaOrImportJobStateStmt(db, {
      jobId: job.id,
      jobType: 'PROCESS_IMPORT_ROW',
      state: terminal ? 'FAILED' : 'RETRY_WAIT',
      attempts,
      nextAttemptAt: now + 60_000 * attempts,
      lastError: safeCode,
      completedAt: terminal ? now : null
    }).run();
    return { processed: 1, succeeded: 0, failed: 1 };
  }
}

export async function runT2OpsInboxCron(deps: {
  db: SqlDatabase;
  opsBucket: R2BucketPort;
  ownerPublicKeySpkiB64u: string;
  clock: Clock;
  ids: IdGenerator;
  runAtomic: RunAtomicFn;
  buildAuditInsert: BuildAuditInsertFn;
}): Promise<{ processed: number; applied: number; rejected: number }> {
  const { opsBucket, ...rest } = deps;
  if (!opsBucket.list) return { processed: 0, applied: 0, rejected: 0 };
  const listed = await opsBucket.list({ prefix: 'commands/', limit: 5 });
  let processed = 0, applied = 0, rejected = 0;

  for (const objInfo of listed.objects) {
    const obj = await opsBucket.get(objInfo.key);
    if (!obj) continue;
    processed++;
    try {
      const cmd = JSON.parse(new TextDecoder().decode(await obj.arrayBuffer())) as SignedDeletionCommand;
      const res = await processOpsInboxCommand(rest, cmd, rest.ids.uuid());
      if (res.status === 'APPLIED' || res.status === 'ALREADY_APPLIED' || res.status === 'PLANNED') applied++;
    } catch {
      rejected++;
    } finally {
      await opsBucket.delete(objInfo.key);
    }
  }
  return { processed, applied, rejected };
}

export async function runT3RetentionGc(deps: {
  db: SqlDatabase;
  bucket?: R2BucketPort;
  clock: Clock;
}): Promise<{ expiredCliReceipts: number; purgedAudits: number; gcSwept: number; purgedRateLimitWindows: number; purgedSessions: number }> {
  const { db, bucket, clock } = deps;
  const now = clock.now();

  const resCliPlan = await db.prepare(
    "DELETE FROM command_receipts WHERE scope IN ('cli-plan','cli-nonce') AND created_at <= ?"
  ).bind(now).run() as { meta?: { changes?: number } };
  const resCliUsed = await db.prepare(
    "DELETE FROM command_receipts WHERE scope='cli-plan-used' AND created_at <= ?"
  ).bind(now - DAY_7_MS).run() as { meta?: { changes?: number } };

  const resAudit = await db.prepare(
    'DELETE FROM audit_entries WHERE created_at <= ?'
  ).bind(now - DAY_365_MS).run() as { meta?: { changes?: number } };

  const hasReadiness = (await db.prepare(
    "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type='table' AND name IN ('provider_attempts','provider_intents','job_outbox_checkpoints')"
  ).first<{ cnt: number }>())?.cnt === 3;

  if (hasReadiness) {
    const cutoff90 = now - DAY_90_MS;
    await db.batch([
      db.prepare(
        "DELETE FROM provider_attempts WHERE intent_id IN (SELECT intent_id FROM provider_intents WHERE job_id IN (SELECT id FROM background_jobs WHERE state IN ('SUCCEEDED','FAILED') AND completed_at IS NOT NULL AND completed_at <= ?))"
      ).bind(cutoff90),
      db.prepare(
        "DELETE FROM provider_intents WHERE job_id IN (SELECT id FROM background_jobs WHERE state IN ('SUCCEEDED','FAILED') AND completed_at IS NOT NULL AND completed_at <= ?)"
      ).bind(cutoff90),
      db.prepare(
        "DELETE FROM job_outbox_checkpoints WHERE job_id IN (SELECT id FROM background_jobs WHERE state IN ('SUCCEEDED','FAILED') AND completed_at IS NOT NULL AND completed_at <= ?)"
      ).bind(cutoff90),
      db.prepare(
        "DELETE FROM background_jobs WHERE state IN ('SUCCEEDED','FAILED') AND completed_at IS NOT NULL AND completed_at <= ?"
      ).bind(cutoff90)
    ]);
  } else {
    await db.prepare(
      "DELETE FROM background_jobs WHERE state IN ('SUCCEEDED','FAILED') AND completed_at IS NOT NULL AND completed_at <= ?"
    ).bind(now - DAY_90_MS).run();
  }

  let gcSwept = 0;
  const hasGc = await db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='gc_candidates'")
    .first<{ ok: number }>();
  if (hasGc?.ok === 1) {
    const candidates = (await db.prepare(
      `SELECT g.asset_id, g.generation FROM gc_candidates g
       WHERE g.phase IN ('MARKED','DELETING') AND g.eligible_after <= ?
         AND NOT EXISTS(SELECT 1 FROM asset_work_pins w WHERE w.asset_id=g.asset_id AND w.generation=g.generation AND w.deadline > ?)
         AND NOT EXISTS(SELECT 1 FROM backup_asset_pins b WHERE b.asset_id=g.asset_id AND b.generation=g.generation)
       LIMIT 10`
    ).bind(now, now).all<{ asset_id: string; generation: string }>()).results;

    for (const c of candidates) {
      if (bucket) {
        const asset = await db.prepare('SELECT private_source_key FROM media_assets WHERE id=?').bind(c.asset_id).first<{ private_source_key: string }>();
        const variants = (await db.prepare('SELECT storage_key FROM media_variants WHERE media_id=?').bind(c.asset_id).all<{ storage_key: string }>()).results;
        const keys = [...(asset ? [asset.private_source_key] : []), ...variants.map(v => v.storage_key)];
        if (keys.length > 0) await bucket.delete(keys);
      }
      await db.prepare('DELETE FROM gc_candidates WHERE asset_id=? AND generation=?').bind(c.asset_id, c.generation).run();
      gcSwept++;
    }
  }

  const resRateLimits = await db.prepare(
    'DELETE FROM rate_limit_windows WHERE rowid IN (SELECT rowid FROM rate_limit_windows WHERE expires_at <= ? LIMIT 500)'
  ).bind(now).run() as { meta?: { changes?: number } };

  const resSessions = await db.prepare(
    'DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE absolute_expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?) LIMIT 500)'
  ).bind(now, now - DAY_30_MS).run() as { meta?: { changes?: number } };

  return {
    expiredCliReceipts: (resCliPlan?.meta?.changes ?? 0) + (resCliUsed?.meta?.changes ?? 0),
    purgedAudits: resAudit?.meta?.changes ?? 0,
    gcSwept,
    purgedRateLimitWindows: resRateLimits?.meta?.changes ?? 0,
    purgedSessions: resSessions?.meta?.changes ?? 0
  };
}

export async function createBackupSnapshot(deps: {
  db: SqlDatabase;
  bucket: R2BucketPort;
  resend?: ResendPort;
  clock: Clock;
}): Promise<{ backupKey: string; digest: string; digestEmailSent: boolean }> {
  const { db, bucket, resend, clock } = deps;
  const now = clock.now();
  const leads = (await db.prepare('SELECT id, status, revision, created_at FROM leads').all()).results;
  const projects = (await db.prepare('SELECT id, slug, status, revision FROM projects').all()).results;
  const payload = JSON.stringify({ schemaVersion: 1, createdAt: now, leads, projects });
  const digest = await sha256Hex(payload);
  const backupKey = `recovery/backup-${now}.json`;
  await bucket.put(backupKey, new TextEncoder().encode(JSON.stringify({ payload, digest })), {
    httpMetadata: { contentType: 'application/json' }
  });
  let digestEmailSent = false;
  if (resend?.sendDigestEmail) {
    const r = await resend.sendDigestEmail({ idempotencyKey: `backup-digest:${now}`, backupKey, digest });
    digestEmailSent = r.ok;
  }
  return { backupKey, digest, digestEmailSent };
}

export async function restoreFromBackup(deps: {
  db: SqlDatabase;
  bucket: R2BucketPort;
  backupKey: string;
  expectedDigest: string;
  clock: Clock;
}): Promise<{ cancelledIntents: number; revokedSessions: number }> {
  const { db, bucket, backupKey, expectedDigest, clock } = deps;
  const obj = await bucket.get(backupKey);
  if (!obj) throw new AppError('STORAGE_UNAVAILABLE');
  const parsed = JSON.parse(new TextDecoder().decode(await obj.arrayBuffer())) as { payload: string; digest: string };
  const actualDigest = await sha256Hex(parsed.payload);
  if (actualDigest !== expectedDigest || parsed.digest !== expectedDigest) {
    throw new AppError('VALIDATION_FAILED');
  }

  const now = clock.now();
  const statements: SqlStatement[] = [];
  let cancelledIntents = 0;
  const hasIntents = await db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='provider_intents'")
    .first<{ ok: number }>();

  if (hasIntents?.ok === 1) {
    const started = (await db.prepare(
      "SELECT intent_id, job_id, operation_kind FROM provider_intents WHERE state='CALL_STARTED'"
    ).all<{ intent_id: string; job_id: string; operation_kind: string }>()).results;

    for (const row of started) {
      statements.push(db.prepare("UPDATE provider_intents SET state='CANCELLED' WHERE intent_id=?").bind(row.intent_id));
      if (row.operation_kind === 'CONTACT_EMAIL') {
        statements.push(updateContactEmailLastErrorStmt(db, {
          jobId: row.job_id,
          state: 'FAILED',
          lastError: 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW',
          completedAt: now
        }));
      } else {
        statements.push(
          db.prepare("UPDATE background_jobs SET state='FAILED', completed_at=? WHERE id=? AND job_type='PROCESS_IMAGE'").bind(now, row.job_id)
        );
      }
      cancelledIntents++;
    }
  }

  statements.push(db.prepare('UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL').bind(now));
  const results = await db.batch(statements);
  const sesMeta = (results[results.length - 1] as { meta?: { changes?: number } } | undefined)?.meta;
  return { cancelledIntents, revokedSessions: sesMeta?.changes ?? 0 };
}
