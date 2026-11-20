// P01-P03 Independent signed deletion ledger exporter, anti-rollback trust anchor,
// restore barrier & replay, 14d physical backup expiry, 30d ledger purge, and key retirement.
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';

const L = readinessProfile.limits;
const ENCODER = new TextEncoder();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORBIDDEN_PII_KEYS = new Set(['email', 'name', 'phone', 'phoneNormalized', 'message', 'rawRequest']);

async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', ENCODER.encode(text)));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSignHex(secret, text) {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new DomainError(503, 'LEDGER_KEY_INVALID');
  }
  const key = await crypto.subtle.importKey('raw', ENCODER.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, ENCODER.encode(text)));
  return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('');
}

export function validateCanonicalLedgerRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new DomainError(422, 'LEDGER_SCHEMA_VIOLATION');
  }
  const keys = Object.keys(record);
  const allowed = ['eventId', 'leadId', 'requestedAt', 'schemaVersion'];
  if (keys.length !== 4 || keys.some(k => FORBIDDEN_PII_KEYS.has(k) || !allowed.includes(k))) {
    throw new DomainError(422, 'LEDGER_SCHEMA_VIOLATION');
  }
  if (
    record.schemaVersion !== 1 ||
    typeof record.eventId !== 'string' ||
    !UUID_RE.test(record.eventId) ||
    typeof record.leadId !== 'string' ||
    !UUID_RE.test(record.leadId) ||
    !Number.isSafeInteger(record.requestedAt) ||
    record.requestedAt < 0
  ) {
    throw new DomainError(422, 'LEDGER_SCHEMA_VIOLATION');
  }
  const canonicalJson = JSON.stringify({
    schemaVersion: 1,
    eventId: record.eventId,
    leadId: record.leadId,
    requestedAt: record.requestedAt
  });
  if (ENCODER.encode(canonicalJson).byteLength > L.ledgerBytes) {
    throw new DomainError(422, 'LEDGER_SCHEMA_VIOLATION');
  }
  return canonicalJson;
}

export async function exportDeletionLedgers(db, {
  ledgerStore,
  trustAnchor,
  keyRegistry,
  activeKeyVersion,
  clock = { now: () => Date.now() },
  pageSize = L.pageSize
}) {
  if (!ledgerStore || !trustAnchor || !keyRegistry || !activeKeyVersion) {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }
  const keyMeta = await db.get(
    "SELECT state FROM key_versions WHERE namespace='LEDGER' AND key_version=?",
    [activeKeyVersion]
  );
  const activeSecret = keyRegistry[activeKeyVersion]?.secret;
  if (!keyMeta || keyMeta.state !== 'ACTIVE' || !activeSecret) {
    throw new DomainError(503, 'LEDGER_KEY_INVALID');
  }

  const now = clock.now();
  const rows = await db.all(
    "SELECT e.event_id, e.lead_id, e.record_document, d.requested_at FROM ledger_exports e JOIN lead_deletion_requests d ON d.event_id=e.event_id WHERE e.state IN ('PENDING','VERIFY_PENDING') AND e.next_attempt_at<=? ORDER BY d.requested_at ASC, e.event_id ASC LIMIT ?",
    [now, Math.min(pageSize, L.pageSize)]
  );

  const exported = [];
  for (const row of rows) {
    const parsed = JSON.parse(row.record_document);
    const canonicalJson = validateCanonicalLedgerRecord(parsed);
    const recordSha256 = await sha256Hex(canonicalJson);
    const signature = await hmacSignHex(activeSecret, `EVENT:${recordSha256}:${activeKeyVersion}`);
    const objectKey = `ledger/events/${row.event_id}.json`;
    const sigKey = `ledger/events/${row.event_id}.sig.json`;

    await ledgerStore.put(objectKey, canonicalJson);
    await ledgerStore.put(
      sigKey,
      JSON.stringify({
        eventId: row.event_id,
        leadId: row.lead_id,
        requestedAt: row.requested_at,
        recordSha256,
        keyVersion: activeKeyVersion,
        signature
      })
    );

    const readBackBody = await ledgerStore.get(objectKey);
    const readBackSigRaw = await ledgerStore.get(sigKey);
    if (!readBackBody || !readBackSigRaw) {
      throw new DomainError(503, 'LEDGER_EXPORT_VERIFY_FAILED');
    }
    if ((await sha256Hex(readBackBody)) !== recordSha256) {
      throw new DomainError(503, 'LEDGER_EXPORT_VERIFY_FAILED');
    }

    const dbCheckpoint = await db.get(
      'SELECT epoch, event_count, manifest_sha256 FROM recovery_catalog_checkpoints ORDER BY epoch DESC LIMIT 1',
      []
    );
    const anchor = await trustAnchor.getCurrent();
    const prevEpoch = dbCheckpoint?.epoch ?? 0;
    const prevCount = dbCheckpoint?.event_count ?? 0;
    const prevManifest = dbCheckpoint?.manifest_sha256 ?? null;

    if (anchor && (anchor.epoch !== prevEpoch || anchor.manifestSha256 !== prevManifest || anchor.eventCount !== prevCount)) {
      throw new DomainError(503, 'LEDGER_ANCHOR_DIVERGENCE');
    }

    const nextEpoch = prevEpoch + 1;
    const nextCount = prevCount + 1;
    const nextManifest = await sha256Hex(`${prevManifest ?? 'GENESIS'}:${nextEpoch}:${row.event_id}:${recordSha256}`);
    const checkpointSig = await hmacSignHex(activeSecret, `CHECKPOINT:${nextEpoch}:${nextCount}:${nextManifest}:${activeKeyVersion}`);

    await trustAnchor.advance({
      expectedEpoch: prevEpoch,
      epoch: nextEpoch,
      eventCount: nextCount,
      manifestSha256: nextManifest,
      previousManifestSha256: prevManifest,
      signature: checkpointSig,
      keyVersion: activeKeyVersion,
      updatedAt: clock.now()
    });

    const verifiedAt = clock.now();
    await db.batch([
      [
        'INSERT INTO recovery_catalog_checkpoints(epoch,event_count,manifest_sha256,previous_manifest_sha256,signature,key_version,created_at) VALUES (?,?,?,?,?,?,?)',
        [nextEpoch, nextCount, nextManifest, prevManifest, checkpointSig, activeKeyVersion, verifiedAt]
      ],
      [
        "INSERT INTO ledger_export_signatures(event_id,record_sha256,signature,key_version,exported_object_key,verified_at) VALUES (?,?,?,?,?,?) ON CONFLICT(event_id) DO NOTHING",
        [row.event_id, recordSha256, signature, activeKeyVersion, objectKey, verifiedAt]
      ],
      [
        "UPDATE lead_deletion_requests SET phase='LEDGERED',ledger_key=?,ledger_digest=?,ledger_verified_at=?,revision=revision+1 WHERE lead_id=? AND phase IN ('TOMBSTONED','LEDGER_PENDING')",
        [objectKey, recordSha256, verifiedAt, row.lead_id]
      ],
      [
        "UPDATE ledger_exports SET state='VERIFIED',safe_error=NULL WHERE event_id=?",
        [row.event_id]
      ]
    ]);

    exported.push({ eventId: row.event_id, leadId: row.lead_id, epoch: nextEpoch, recordSha256 });
  }

  return { exported };
}

export async function checkDeletionSlaRisk(db, { now }) {
  const warnBeforeMs = 5 * 86_400_000;
  const overdue = await db.get(
    "SELECT COUNT(*) AS n, MIN(requested_at) AS oldestRequestedAt FROM lead_deletion_requests WHERE phase != 'HARD_DELETED' AND requested_at <= ?",
    [now - warnBeforeMs]
  );
  return {
    slaRisk: (overdue?.n ?? 0) > 0,
    atRiskCount: overdue?.n ?? 0,
    oldestRequestedAt: overdue?.oldestRequestedAt ?? null
  };
}

export async function assertRestoreClear(db) {
  const active = await db.get("SELECT state, failure_code FROM restore_barriers WHERE state != 'READY' LIMIT 1", []);
  if (active) {
    throw new DomainError(503, active.failure_code || 'RESTORE_BARRIER_ACTIVE');
  }
}

export async function verifyAndReplayRestore(db, {
  service,
  ledgerStore,
  trustAnchor,
  keyRegistry,
  quotaFeed,
  clock = { now: () => Date.now() },
  pageSize = L.pageSize,
  crashAfterEvents = null
}) {
  if (!ledgerStore || !trustAnchor || !keyRegistry) {
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }
  const barrierId = crypto.randomUUID();
  const startedAt = clock.now();
  const anchor = await trustAnchor.getCurrent();

  if (!anchor) {
    await db.batch([[
      "INSERT INTO restore_barriers(id,target_epoch,target_manifest_sha256,target_event_count,replayed_count,state,failure_code,started_at) VALUES (?,0,'MISSING',0,0,'FAILED','RESTORE_ANCHOR_MISMATCH',?)",
      [barrierId, startedAt]
    ]]);
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }

  const anchorKey = keyRegistry[anchor.keyVersion];
  if (!anchorKey || anchorKey.state === 'RETIRED' || !anchorKey.secret) {
    await db.batch([[
      "INSERT INTO restore_barriers(id,target_epoch,target_manifest_sha256,target_event_count,replayed_count,state,failure_code,started_at) VALUES (?,?,?, ?,0,'FAILED','RESTORE_ANCHOR_MISMATCH',?)",
      [barrierId, anchor.epoch ?? 0, anchor.manifestSha256 ?? 'MISSING', anchor.eventCount ?? 0, startedAt]
    ]]);
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }

  const expectedCheckpointSig = await hmacSignHex(
    anchorKey.secret,
    `CHECKPOINT:${anchor.epoch}:${anchor.eventCount}:${anchor.manifestSha256}:${anchor.keyVersion}`
  );
  if (expectedCheckpointSig !== anchor.signature) {
    await db.batch([[
      "INSERT INTO restore_barriers(id,target_epoch,target_manifest_sha256,target_event_count,replayed_count,state,failure_code,started_at) VALUES (?,?,?, ?,0,'FAILED','RESTORE_ANCHOR_MISMATCH',?)",
      [barrierId, anchor.epoch ?? 0, anchor.manifestSha256 ?? 'MISSING', anchor.eventCount ?? 0, startedAt]
    ]]);
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }

  await db.batch([[
    "INSERT INTO restore_barriers(id,target_epoch,target_manifest_sha256,target_event_count,replayed_count,state,started_at) VALUES (?,?,?, ?,0,'BLOCKED',?)",
    [barrierId, anchor.epoch ?? 0, anchor.manifestSha256 ?? 'MISSING', anchor.eventCount ?? 0, startedAt]
  ]]);

  const dbMax = await db.get('SELECT COALESCE(MAX(epoch),0) AS maxEpoch FROM recovery_catalog_checkpoints', []);
  if ((dbMax?.maxEpoch ?? 0) > anchor.epoch) {
    await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='RESTORE_ANCHOR_MISMATCH' WHERE id=?", [barrierId]]]);
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }

  // Page all ledger event metadata from independent store and verify rolling hash chain against anchor.
  const events = [];
  let cursor = null;
  for (;;) {
    const page = await ledgerStore.listMeta({ cursor, limit: pageSize });
    for (const item of page.items) events.push(item);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }

  if (events.length !== anchor.eventCount) {
    await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='LEDGER_INCOMPLETE' WHERE id=?", [barrierId]]]);
    throw new DomainError(503, 'LEDGER_INCOMPLETE');
  }

  events.sort((a, b) => a.epoch - b.epoch);
  let rollingManifest = null;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.epoch !== i + 1) {
      await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='LEDGER_INCOMPLETE' WHERE id=?", [barrierId]]]);
      throw new DomainError(503, 'LEDGER_INCOMPLETE');
    }
    const body = await ledgerStore.get(`ledger/events/${ev.eventId}.json`);
    if (!body) {
      await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='LEDGER_INCOMPLETE' WHERE id=?", [barrierId]]]);
      throw new DomainError(503, 'LEDGER_INCOMPLETE');
    }
    const canonical = validateCanonicalLedgerRecord(JSON.parse(body));
    const digest = await sha256Hex(canonical);
    const keyInfo = keyRegistry[ev.keyVersion];
    if (!keyInfo || !keyInfo.secret || keyInfo.state === 'RETIRED') {
      await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='LEDGER_KEY_INVALID' WHERE id=?", [barrierId]]]);
      throw new DomainError(503, 'LEDGER_KEY_INVALID');
    }
    const expectedSig = await hmacSignHex(keyInfo.secret, `EVENT:${digest}:${ev.keyVersion}`);
    if (expectedSig !== ev.signature) {
      await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='LEDGER_INCOMPLETE' WHERE id=?", [barrierId]]]);
      throw new DomainError(503, 'LEDGER_INCOMPLETE');
    }
    rollingManifest = await sha256Hex(`${rollingManifest ?? 'GENESIS'}:${ev.epoch}:${ev.eventId}:${digest}`);
    ev.digest = digest;
    ev.record = JSON.parse(canonical);
  }

  if (events.length > 0 && rollingManifest !== anchor.manifestSha256) {
    await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='RESTORE_ANCHOR_MISMATCH' WHERE id=?", [barrierId]]]);
    throw new DomainError(503, 'RESTORE_ANCHOR_MISMATCH');
  }

  await db.batch([["UPDATE restore_barriers SET state='REPLAYING' WHERE id=?", [barrierId]]]);

  let replayed = 0;
  for (const ev of events) {
    const existing = await db.get('SELECT * FROM lead_deletion_requests WHERE lead_id=?', [ev.record.leadId]);
    if (existing && existing.phase !== 'HARD_DELETED' && existing.event_id === ev.record.eventId && existing.requested_at === ev.record.requestedAt) {
      await service.replayDeletion(ev.record.leadId, ev.record.eventId, ev.record.requestedAt, ev.digest);
    } else if (existing && existing.event_id !== ev.record.eventId) {
      // Restore snapshot had a different in-flight request or non-matching row -> fail closed rather than silent drop.
      throw new DomainError(409, 'LEDGER_EVENT_CONFLICT');
    } else if (!existing) {
      await service.replayDeletion(ev.record.leadId, ev.record.eventId, ev.record.requestedAt, ev.digest);
    }
    // Sync checkpoint row & signature if missing from restored DB snapshot.
    await db.batch([
      [
        "INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) VALUES (?,?,'VERIFIED',?,0) ON CONFLICT(event_id) DO NOTHING",
        [ev.record.eventId, ev.record.leadId, JSON.stringify(ev.record)]
      ],
      [
        "INSERT INTO ledger_export_signatures(event_id,record_sha256,signature,key_version,exported_object_key,verified_at) VALUES (?,?,?,?,?,?) ON CONFLICT(event_id) DO NOTHING",
        [ev.record.eventId, ev.digest, ev.signature, ev.keyVersion, `ledger/events/${ev.eventId}.json`, clock.now()]
      ],
      [
        "UPDATE restore_barriers SET replayed_count=? WHERE id=?",
        [++replayed, barrierId]
      ]
    ]);
    if (crashAfterEvents !== null && replayed >= crashAfterEvents) {
      throw new DomainError(503, 'SYNTHETIC_RESTORE_CRASH');
    }
  }

  // Reconcile quota windows from independent telemetry feed (never reset blindly to 0).
  if (!Array.isArray(quotaFeed) || quotaFeed.length === 0) {
    await db.batch([["UPDATE restore_barriers SET state='FAILED',failure_code='QUOTA_RECONCILE_REQUIRED' WHERE id=?", [barrierId]]]);
    throw new DomainError(503, 'QUOTA_RECONCILE_REQUIRED');
  }
  const statements = [
    ...(anchor.epoch > (dbMax?.maxEpoch ?? 0)
      ? [[
          'INSERT INTO recovery_catalog_checkpoints(epoch,event_count,manifest_sha256,previous_manifest_sha256,signature,key_version,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(epoch) DO NOTHING',
          [anchor.epoch, anchor.eventCount, anchor.manifestSha256, anchor.previousManifestSha256 ?? null, anchor.signature, anchor.keyVersion, startedAt]
        ]]
      : []),
    ['UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL', [clock.now()]],
    ...quotaFeed.map(q => [
      "INSERT INTO quota_windows(scope,dimension,period_start,window_limit,reserved,charged,observed_at,revision) VALUES (?,?,?,?,?,?,?,1) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET window_limit=excluded.window_limit,reserved=max(quota_windows.reserved,excluded.reserved),charged=max(quota_windows.charged,excluded.charged),observed_at=excluded.observed_at,revision=quota_windows.revision+1",
      [q.scope, q.dimension, q.periodStart, q.windowLimit, q.reserved ?? 0, q.charged ?? 0, q.observedAt ?? clock.now()]
    ]),
    ["UPDATE restore_barriers SET state='READY',failure_code=NULL,completed_at=? WHERE id=?", [clock.now(), barrierId]]
  ];
  await db.batch(statements);

  return {
    barrierId,
    anchorEpoch: anchor.epoch,
    replayedCount: replayed,
    sessionsRevoked: true,
    restoreReady: true
  };
}

export async function captureBackupSet(db, {
  setId,
  generationPins,
  objects,
  capturedAt,
  retentionMs = L.backupRetentionMs
}) {
  const op = crypto.randomUUID();
  const expiresAt = capturedAt + retentionMs;
  const uniqueGens = new Set(generationPins.map(p => `${p.assetId}:${p.generation}`));
  try {
    await db.batch([
      [
        'INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,\'BACKUP_ACTIVE\',CASE WHEN (SELECT COUNT(*) FROM asset_generations WHERE lifecycle=\'ACTIVE\' AND (' +
          generationPins.map(() => '(asset_id=? AND generation=?)').join(' OR ') +
          '))=? THEN 1 ELSE 0 END',
        [op, ...generationPins.flatMap(p => [p.assetId, p.generation]), uniqueGens.size]
      ],
      [
        "INSERT INTO readiness_backup_sets(set_id,state,captured_at,expires_at,deleted_confirmed_at) VALUES (?,'VERIFIED',?,?,NULL)",
        [setId, capturedAt, expiresAt]
      ],
      ...generationPins.map(p => [
        'INSERT INTO backup_asset_pins(set_id,asset_id,generation) VALUES (?,?,?)',
        [setId, p.assetId, p.generation]
      ]),
      ...objects.map(o => [
        "INSERT INTO backup_objects(set_id,object_key,byte_size,state) VALUES (?,?,?,'ACTIVE')",
        [setId, o.objectKey, o.byteSize]
      ]),
      ['DELETE FROM transaction_assertions WHERE operation_id=?', [op]]
    ]);
  } catch (e) {
    if (/CHECK constraint|constraint failed|MEDIA_REFERENCE_INVALID/i.test(String(e))) {
      throw new DomainError(409, 'GENERATION_NOT_ACTIVE');
    }
    throw e;
  }
  return { setId, expiresAt };
}

export async function expireBackupSet(db, { setId, backupStore, now }) {
  const setRow = await db.get('SELECT * FROM readiness_backup_sets WHERE set_id=?', [setId]);
  if (!setRow) throw new DomainError(404, 'NOT_FOUND');
  if (setRow.state === 'DELETED') return { setId, state: 'DELETED', releasedPins: 0 };
  if (now < setRow.expires_at) throw new DomainError(409, 'BACKUP_NOT_EXPIRED');

  await db.batch([[
    "UPDATE readiness_backup_sets SET state='EXPIRING' WHERE set_id=? AND state IN ('VERIFIED','EXPIRING')",
    [setId]
  ]]);

  const objects = await db.all('SELECT * FROM backup_objects WHERE set_id=? ORDER BY object_key ASC', [setId]);
  let allConfirmedAbsent = true;
  for (const obj of objects) {
    if (obj.state === 'DELETED') continue;
    try {
      await backupStore.delete(obj.object_key);
    } catch {
      // Fall through to strict head confirmation.
    }
    let stillPresent;
    try {
      stillPresent = await backupStore.head(obj.object_key);
    } catch {
      allConfirmedAbsent = false;
      await db.batch([[
        "UPDATE backup_objects SET state='DELETE_UNKNOWN' WHERE set_id=? AND object_key=? AND state!='DELETED'",
        [setId, obj.object_key]
      ]]);
      continue;
    }
    const stillPresentObj = Boolean(stillPresent && (typeof stillPresent !== 'object' || stillPresent.present !== false));
    if (stillPresentObj) {
      allConfirmedAbsent = false;
      await db.batch([[
        "UPDATE backup_objects SET state='DELETE_UNKNOWN' WHERE set_id=? AND object_key=? AND state!='DELETED'",
        [setId, obj.object_key]
      ]]);
      continue;
    }
    await db.batch([[
      "UPDATE backup_objects SET state='DELETED',verified_absent_at=? WHERE set_id=? AND object_key=?",
      [now, setId, obj.object_key]
    ]]);
  }

  if (!allConfirmedAbsent) {
    return { setId, state: 'EXPIRING', pinsRetained: true };
  }

  const pinCountRow = await db.get('SELECT COUNT(*) AS n FROM backup_asset_pins WHERE set_id=?', [setId]);
  await db.batch([
    ['DELETE FROM backup_asset_pins WHERE set_id=?', [setId]],
    ["UPDATE readiness_backup_sets SET state='DELETED',deleted_confirmed_at=? WHERE set_id=?", [now, setId]]
  ]);
  return { setId, state: 'DELETED', releasedPins: pinCountRow?.n ?? 0 };
}

export async function purgeExpiredLedgerRecords(db, {
  ledgerStore,
  now,
  retentionMs = L.ledgerMinRetentionMs,
  pageSize = L.pageSize
}) {
  await assertRestoreClear(db);
  const cutoff = now - retentionMs;
  const candidates = await db.all(
    `SELECT d.lead_id, d.event_id, d.requested_at, d.hard_deleted_at, s.exported_object_key
     FROM lead_deletion_requests d
     JOIN ledger_export_signatures s ON s.event_id = d.event_id
     WHERE d.phase = 'HARD_DELETED'
       AND d.requested_at <= ?
       AND d.hard_deleted_at IS NOT NULL
     ORDER BY d.requested_at ASC, d.event_id ASC
     LIMIT ?`,
    [cutoff, pageSize]
  );

  const purged = [];
  const skipped = [];

  for (const row of candidates) {
    // Check if any non-DELETED backup or backup deleted more recently than ledger allows could resurrect lead.
    const blockingBackup = await db.get(
      `SELECT set_id, state FROM readiness_backup_sets
       WHERE state != 'DELETED'
         AND captured_at <= ?
       LIMIT 1`,
      [row.hard_deleted_at]
    );
    if (blockingBackup) {
      skipped.push({ eventId: row.event_id, reason: 'ACTIVE_RELEVANT_BACKUP_SET', setId: blockingBackup.set_id });
      continue;
    }
    try {
      await ledgerStore.delete(row.exported_object_key);
      await ledgerStore.delete(`ledger/events/${row.event_id}.sig.json`);
      const stillPresent = await ledgerStore.head(row.exported_object_key);
      const stillPresentObj = Boolean(stillPresent && (typeof stillPresent !== 'object' || stillPresent.present !== false));
    if (stillPresentObj) {
        skipped.push({ eventId: row.event_id, reason: 'LEDGER_OBJECT_STILL_PRESENT' });
        continue;
      }
    } catch {
      skipped.push({ eventId: row.event_id, reason: 'LEDGER_DELETE_UNKNOWN' });
      continue;
    }

    await db.batch([
      ['DELETE FROM ledger_export_signatures WHERE event_id=?', [row.event_id]],
      ['DELETE FROM ledger_exports WHERE event_id=?', [row.event_id]]
    ]);
    purged.push(row.event_id);
  }
  return { purged, skipped };
}

export async function retireKeyVersion(db, { namespace = 'LEDGER', keyVersion, now }) {
  const target = await db.get(
    'SELECT * FROM key_versions WHERE namespace=? AND key_version=?',
    [namespace, keyVersion]
  );
  if (!target) throw new DomainError(404, 'NOT_FOUND');
  if (target.state === 'RETIRED') return { keyVersion, state: 'RETIRED' };

  const activeOthers = await db.get(
    "SELECT COUNT(*) AS n FROM key_versions WHERE namespace=? AND key_version!=? AND state='ACTIVE'",
    [namespace, keyVersion]
  );
  if ((activeOthers?.n ?? 0) < 1) {
    throw new DomainError(409, 'NO_REPLACEMENT_ACTIVE_KEY');
  }

  const refSig = await db.get(
    'SELECT COUNT(*) AS n FROM ledger_export_signatures WHERE key_version=?',
    [keyVersion]
  );
  if ((refSig?.n ?? 0) > 0) {
    throw new DomainError(409, 'KEY_VERSION_IN_USE');
  }

  // Also check if the latest recovery catalog checkpoint still depends on this key version while any ledger exports remain.
  const latestCp = await db.get(
    'SELECT key_version FROM recovery_catalog_checkpoints ORDER BY epoch DESC LIMIT 1',
    []
  );
  const liveLedgerCount = await db.get('SELECT COUNT(*) AS n FROM ledger_export_signatures', []);
  if (latestCp?.key_version === keyVersion && (liveLedgerCount?.n ?? 0) > 0) {
    throw new DomainError(409, 'KEY_VERSION_IN_USE');
  }

  await db.batch([[
    "UPDATE key_versions SET state='RETIRED',retired_at=? WHERE namespace=? AND key_version=?",
    [now, namespace, keyVersion]
  ]]);
  return { keyVersion, state: 'RETIRED', retiredAt: now };
}
