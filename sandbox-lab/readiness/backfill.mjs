// Resumable populated-DB backfill, migration checksum verification & mixed-version cutover gate (INT-ST3 / KGX-DI04).
import { DomainError } from './service.mjs';

const ENCODER = new TextEncoder();

async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', ENCODER.encode(text)));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyAndRecordMigrations(db, migrationEntries, now) {
  const verified = [];
  for (const entry of migrationEntries) {
    const applied = await db.get('SELECT version FROM readiness_migrations WHERE version=?', [entry.version]);
    if (!applied) {
      throw new DomainError(503, 'READINESS_MIGRATION_REQUIRED');
    }
    const digest = await sha256Hex(entry.sql);
    const recorded = await db.get('SELECT sha256 FROM readiness_migration_checksums WHERE version=?', [entry.version]);
    if (recorded) {
      if (recorded.sha256 !== digest) {
        throw new DomainError(503, 'MIGRATION_CHECKSUM_MISMATCH');
      }
    } else {
      await db.batch([[
        'INSERT INTO readiness_migration_checksums(version,sha256,applied_at) VALUES (?,?,?)',
        [entry.version, digest, now]
      ]]);
    }
    verified.push({ version: entry.version, sha256: digest });
  }
  return verified;
}

export async function assertHandlerCompatible(db, { handlerVersion = 2, gcEnabled = false } = {}) {
  const gate = await db.get("SELECT * FROM cutover_gates WHERE gate_key='GC_CUTOVER'", []);
  const minVer = gate?.min_handler_version ?? 2;
  if (handlerVersion < minVer) {
    throw new DomainError(409, 'MIXED_VERSION_FORBIDDEN');
  }
  if (gcEnabled && (!gate || gate.state !== 'READY')) {
    throw new DomainError(503, 'GC_CUTOVER_LOCKED');
  }
  return { compatible: true, gateState: gate?.state ?? 'LOCKED', minHandlerVersion: minVer };
}

export async function runPopulatedDbBackfillPage(db, {
  pageSize = 10,
  now,
  handlerVersion = 2
}) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 10) {
    throw new DomainError(422, 'VALIDATION_FAILED');
  }
  await assertHandlerCompatible(db, { handlerVersion, gcEnabled: false });

  await db.batch([[
    "INSERT INTO cutover_gates(gate_key,state,min_handler_version,updated_at) VALUES ('GC_CUTOVER','BACKFILLING',2,?) ON CONFLICT(gate_key) DO UPDATE SET state=CASE WHEN state='READY' THEN 'READY' ELSE 'BACKFILLING' END,updated_at=excluded.updated_at",
    [now]
  ]]);

  const gate = await db.get("SELECT * FROM cutover_gates WHERE gate_key='GC_CUTOVER'", []);
  const mediaCursor = gate?.media_cursor ?? '';
  const importCursor = gate?.import_cursor ?? '';

  // 1. Backfill unmanifested media_assets via deterministic keyset pagination.
  const mediaRows = await db.all(
    `SELECT m.id, m.private_source_key, m.byte_size, m.checksum, m.status
     FROM media_assets m
     WHERE m.id > ?
       AND NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id = m.id)
     ORDER BY m.id ASC
     LIMIT ?`,
    [mediaCursor, pageSize]
  );

  let lastMediaId = mediaCursor;
  for (const m of mediaRows) {
    lastMediaId = m.id;
    const genId = m.id;
    const variants = await db.all(
      'SELECT profile, storage_key, byte_size, checksum FROM media_variants WHERE media_id=? ORDER BY profile ASC',
      [m.id]
    );
    const sourceState = m.checksum && m.byte_size !== null ? 'VERIFIED' : 'RESERVED';
    const statements = [
      ["INSERT INTO asset_generations(asset_id,generation,lifecycle) VALUES (?,?,'ACTIVE')", [m.id, genId]],
      [
        'INSERT INTO asset_objects(asset_id,generation,profile,object_key,actual_bytes,checksum,state) VALUES (?,?,\'SOURCE\',?,?,?,?)',
        [m.id, genId, m.private_source_key, sourceState === 'VERIFIED' ? m.byte_size : null, sourceState === 'VERIFIED' ? m.checksum : null, sourceState]
      ]
    ];
    for (const v of variants) {
      statements.push([
        "INSERT INTO asset_objects(asset_id,generation,profile,object_key,actual_bytes,checksum,state) VALUES (?,?,?,?,?,?,'VERIFIED')",
        [m.id, genId, v.profile, v.storage_key, v.byte_size, v.checksum]
      ]);
    }
    await db.batch(statements);
  }

  // Check remaining unmanifested media_assets BEFORE scanning import_rows so IMPORT pins never skip media awaiting backfill.
  const remainingMedia = await db.get(
    'SELECT COUNT(*) AS n FROM media_assets m WHERE NOT EXISTS(SELECT 1 FROM asset_generations g WHERE g.asset_id=m.id)',
    []
  );

  // 2. Backfill work pins for any in-flight import_batches referencing media:<uuid> once all media assets have generations.
  let importRows = [];
  let lastImportId = importCursor;
  if ((remainingMedia?.n ?? 0) === 0) {
    importRows = await db.all(
      `SELECT r.id AS row_id, r.batch_id, r.row_number, r.normalized_document
       FROM import_rows r
       JOIN import_batches b ON b.id = r.batch_id
       WHERE r.id > ?
         AND b.status IN ('UPLOADED','VALIDATED','CONFIRMED','PROCESSING')
         AND r.state IN ('PENDING','PROCESSING')
       ORDER BY r.id ASC
       LIMIT ?`,
      [importCursor, pageSize]
    );

    const mediaUuidPattern = /media:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
    for (const r of importRows) {
      lastImportId = r.row_id;
      const matchedIds = new Set();
      for (const match of String(r.normalized_document).matchAll(mediaUuidPattern)) {
        matchedIds.add(match[1].toLowerCase());
      }
      for (const mediaId of matchedIds) {
        const gen = await db.get("SELECT generation FROM asset_generations WHERE asset_id=? AND lifecycle='ACTIVE'", [mediaId]);
        if (!gen) continue;
        await db.batch([[
          "INSERT INTO asset_work_pins(asset_id,generation,owner_type,owner_id,deadline) VALUES (?,?,'IMPORT',?,?) ON CONFLICT DO NOTHING",
          [mediaId, gen.generation, `${r.batch_id}:${r.row_number}`, now + 86_400_000]
        ]]);
      }
    }
  }

  const complete = (remainingMedia?.n ?? 0) === 0 && importRows.length < pageSize;
  const nextState = complete ? 'READY' : 'BACKFILLING';

  await db.batch([[
    'UPDATE cutover_gates SET state=?,media_cursor=?,import_cursor=?,verified_at=CASE WHEN ?=\'READY\' THEN coalesce(verified_at,?) ELSE verified_at END,updated_at=? WHERE gate_key=\'GC_CUTOVER\'',
    [nextState, lastMediaId, lastImportId, nextState, now, now]
  ]]);

  return {
    backfilledMedia: mediaRows.length,
    scannedImports: importRows.length,
    remainingMedia: remainingMedia?.n ?? 0,
    cutoverState: nextState
  };
}
