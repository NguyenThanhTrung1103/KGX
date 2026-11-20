// Bounded scheduler orchestrator enforcing priority order, pageSize=10, externalUnits=1,
// restore barrier check, GC cutover gate, and mandatory admission proof on RESEND intents.
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';
import { exportDeletionLedgers, assertRestoreClear, checkDeletionSlaRisk } from './ledger-recovery.mjs';
import { processMediaGenerationJob } from './media-pipeline.mjs';
import { assertHandlerCompatible } from './backfill.mjs';

const L = readinessProfile.limits;

export function createBoundedOrchestrator(db, {
  service,
  clock = { now: () => Date.now() },
  ports = {},
  handlerVersion = 2
}) {
  async function claimSpecific(job) {
    return service.claim(job.id);
  }

  return {
    async runTick({ pageSize = L.pageSize, externalUnits = L.externalUnits } = {}) {
      if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > L.pageSize || !Number.isSafeInteger(externalUnits) || externalUnits < 1) {
        throw new DomainError(422, 'VALIDATION_FAILED');
      }

      // 1. Fail closed if restore reconciliation barrier is active.
      await assertRestoreClear(db);
      await assertHandlerCompatible(db, { handlerVersion, gcEnabled: false });

      const now = clock.now();
      let remainingExternal = externalUnits;

      // 2. Bounded reclaim of expired RUNNING leases only (never steals freshly PENDING jobs).
      const expiredRows = await db.all(
        "SELECT id FROM background_jobs WHERE state='RUNNING' AND lease_until<=? ORDER BY created_at ASC, id ASC LIMIT ?",
        [now, pageSize]
      );
      for (const row of expiredRows) {
        await db.batch([
          [
            "UPDATE provider_attempts SET outcome='UNKNOWN' WHERE outcome='STARTED' AND intent_id IN (SELECT p.intent_id FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id WHERE j.id=? AND j.state='RUNNING' AND j.lease_until<=?)",
            [row.id, now]
          ],
          [
            "UPDATE provider_intents SET state='UNKNOWN' WHERE state='CALL_STARTED' AND job_id IN (SELECT id FROM background_jobs WHERE id=? AND state='RUNNING' AND lease_until<=?)",
            [row.id, now]
          ],
          [
            "UPDATE background_jobs SET state='FAILED',completed_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND attempts>=5 AND state='RUNNING' AND lease_until<=?",
            [now, row.id, now]
          ],
          [
            "UPDATE background_jobs SET state='RETRY_WAIT',next_attempt_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND attempts<5 AND state='RUNNING' AND lease_until<=?",
            [now, row.id, now]
          ]
        ]);
      }
      await db.batch([[
        "INSERT INTO maintenance_checkpoints(task_kind,cursor_key,schema_version,updated_at) VALUES ('LEASE_RECLAIM',?,1,?) ON CONFLICT(task_kind) DO UPDATE SET cursor_key=excluded.cursor_key,updated_at=excluded.updated_at",
        [expiredRows.at(-1)?.id ?? null, now]
      ]]);
      const summary = {
        reclaimed: expiredRows.length,
        ledgerExported: 0,
        leadsHardDeleted: 0,
        emailsAttempted: 0,
        imagesProcessed: 0,
        gcMarked: 0,
        gcSwept: 0,
        slaRisk: false
      };

      // 3. Priority 1: <=7d deletion SLA (export pending ledgers + hard-delete LEDGERED leads).
      const pendingLedgers = await db.all(
        "SELECT event_id FROM ledger_exports WHERE state IN ('PENDING','VERIFY_PENDING') AND next_attempt_at<=? ORDER BY next_attempt_at ASC, event_id ASC LIMIT 1",
        [now]
      );
      if (pendingLedgers.length > 0 && remainingExternal > 0 && ports.ledger && ports.trustAnchor && ports.keyRegistry) {
        const exp = await exportDeletionLedgers(db, {
          ledgerStore: ports.ledger,
          trustAnchor: ports.trustAnchor,
          keyRegistry: ports.keyRegistry,
          activeKeyVersion: ports.activeKeyVersion,
          clock,
          pageSize: 1
        });
        summary.ledgerExported = exp.exported.length;
        if (exp.exported.length > 0) remainingExternal--;
      }

      const dueDeletes = await db.all(
        "SELECT lead_id FROM lead_deletion_requests WHERE phase='LEDGERED' ORDER BY hard_delete_due_at ASC, lead_id ASC LIMIT ?",
        [pageSize]
      );
      for (const row of dueDeletes) {
        await service.hardDelete(row.lead_id);
        summary.leadsHardDeleted++;
      }
      if (dueDeletes.length > 0) {
        await db.batch([[
          "INSERT INTO maintenance_checkpoints(task_kind,cursor_key,schema_version,updated_at) VALUES ('LEAD_DELETE',?,1,?) ON CONFLICT(task_kind) DO UPDATE SET cursor_key=excluded.cursor_key,updated_at=excluded.updated_at",
          [dueDeletes.at(-1).lead_id, clock.now()]
        ]]);
      }

      // 4. Priority 2: CONTACT_EMAIL outbox dispatch (requires admission proof!).
      if (remainingExternal > 0 && ports.email) {
        const dueEmailJob = await db.get(
          "SELECT j.id, p.intent_id FROM background_jobs j JOIN provider_intents p ON p.job_id=j.id WHERE j.job_type='CONTACT_EMAIL' AND ((j.state IN ('PENDING','RETRY_WAIT') AND j.next_attempt_at<=?) OR (j.state='RUNNING' AND j.lease_until<=?)) AND j.attempts<5 AND p.state IN ('PREPARED','UNKNOWN') AND p.dispatch_suppressed_at IS NULL ORDER BY j.created_at ASC, j.id ASC LIMIT 1",
          [clock.now(), clock.now()]
        );
        if (dueEmailJob) {
          const claimed = await claimSpecific(dueEmailJob);
          if (claimed) {
            // Mandatory trust-boundary enforcement: rejects bare fixture intents lacking admission reservation!
            const dispatch = await service.dispatchEmail(dueEmailJob.intent_id, claimed.lease_token, ports.email, { requireAdmissionProof: true });
            if (dispatch.providerCalls > 0) {
              remainingExternal = Math.max(0, remainingExternal - 1);
              summary.emailsAttempted++;
              summary.lastEmailOutcome = dispatch.outcome;
            }
          }
        }
      }

      // 5. Priority 3: PROCESS_IMAGE pipeline job.
      if (remainingExternal > 0 && ports.objects && ports.imageTransformer) {
        const dueImageJob = await db.get(
          "SELECT id, payload_document FROM background_jobs WHERE job_type='PROCESS_IMAGE' AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?)) AND attempts<5 ORDER BY created_at ASC, id ASC LIMIT 1",
          [clock.now(), clock.now()]
        );
        if (dueImageJob) {
          const claimed = await claimSpecific(dueImageJob);
          if (claimed) {
            remainingExternal--;
            const payload = JSON.parse(dueImageJob.payload_document);
            await processMediaGenerationJob(db, {
              mediaId: payload.mediaId,
              generationId: payload.generationId,
              jobId: claimed.id,
              leaseToken: claimed.lease_token,
              mediaStore: ports.objects,
              imageTransformer: ports.imageTransformer,
              clock
            });
            summary.imagesProcessed++;
          }
        }
      }

      // 6. Priority 4: Bounded GC mark & sweep ONLY when GC_CUTOVER gate is READY.
      const cutover = await db.get("SELECT state FROM cutover_gates WHERE gate_key='GC_CUTOVER'", []);
      if (cutover?.state === 'READY') {
        const candidates = await db.all(
          `SELECT g.asset_id, g.generation
           FROM asset_generations g
           WHERE g.lifecycle='ACTIVE'
             AND g.unreferenced_since IS NULL
             AND NOT EXISTS(SELECT 1 FROM project_media pm WHERE pm.media_id=g.asset_id)
             AND NOT EXISTS(SELECT 1 FROM homepage_media_refs hm WHERE hm.media_id=g.asset_id)
             AND NOT EXISTS(SELECT 1 FROM asset_work_pins wp WHERE wp.asset_id=g.asset_id AND wp.generation=g.generation)
             AND NOT EXISTS(SELECT 1 FROM backup_asset_pins bp JOIN readiness_backup_sets bs ON bs.set_id=bp.set_id WHERE bp.asset_id=g.asset_id AND bp.generation=g.generation AND bs.state!='DELETED')
           ORDER BY g.asset_id ASC
           LIMIT ?`,
          [pageSize]
        );
        for (const c of candidates) {
          await service.mark(c.asset_id, c.generation);
          summary.gcMarked++;
        }

        if (ports.objects && remainingExternal > 0) {
          const sweepable = await db.get(
            "SELECT g.asset_id, g.generation FROM asset_generations g WHERE (g.lifecycle='ACTIVE' AND g.eligible_after<=?) OR (g.lifecycle='DELETING' AND g.delete_lease_until<=?) ORDER BY g.asset_id ASC LIMIT 1",
            [clock.now(), clock.now()]
          );
          if (sweepable) {
            const token = await service.sweep(sweepable.asset_id, sweepable.generation);
            const objs = await db.all('SELECT profile, state FROM asset_objects WHERE asset_id=? AND generation=? ORDER BY profile ASC', [sweepable.asset_id, sweepable.generation]);
            let allAbsent = true;
            for (const o of objs) {
              if (o.state === 'ABSENT') continue;
              if (remainingExternal <= 0) {
                allAbsent = false;
                break;
              }
              remainingExternal--;
              const res = await service.gcObject(sweepable.asset_id, sweepable.generation, o.profile, token, ports.objects);
              if (res.outcome !== 'ABSENT') allAbsent = false;
            }
            if (allAbsent) {
              await service.finalize(sweepable.asset_id, sweepable.generation, token);
              summary.gcSwept++;
            }
          }
        }
      }

      const sla = await checkDeletionSlaRisk(db, { now: clock.now() });
      summary.slaRisk = sla.slaRisk;
      return summary;
    }
  };
}
