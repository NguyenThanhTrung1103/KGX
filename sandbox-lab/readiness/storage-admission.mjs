// Account-wide STORAGE (52MB + backup multiplicity + >=30% headroom) & TRANSFORMS quota admission.
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';

const L = readinessProfile.limits;

export const FREE_R2_STORAGE_LIMIT_BYTES = 10_000_000_000;
export const MAX_STORAGE_HEADROOM_BYTES = 7_000_000_000; // >= 30% headroom on 10GB R2 Free tier
export const FREE_MONTHLY_TRANSFORMS_LIMIT = 5_000;
export const MAX_TRANSFORMS_PLANNING_CEILING = 3_500; // >= 30% headroom on 5,000/month

export function utcMonthStartMs(now) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

export async function computeAccountStorageFootprint(db) {
  const objRow = await db.get(
    `SELECT COALESCE(SUM(
       CASE
         WHEN state='VERIFIED' THEN COALESCE(actual_bytes, 0)
         WHEN state IN ('RESERVED','PUT_UNKNOWN','DELETE_UNKNOWN') THEN COALESCE(actual_bytes, expected_bytes, 0)
         ELSE 0
       END
     ), 0) AS objectBytes
     FROM asset_objects
     WHERE state != 'ABSENT'`,
    []
  );
  const backupRow = await db.get(
    `SELECT COALESCE(SUM(byte_size), 0) AS backupBytes
     FROM backup_objects
     WHERE state IN ('ACTIVE', 'DELETE_UNKNOWN')`,
    []
  );
  const unresolvedRow = await db.get(
    `SELECT COUNT(*) AS unknownCount
     FROM asset_objects
     WHERE state IN ('PUT_UNKNOWN', 'DELETE_UNKNOWN')`,
    []
  );
  const objectBytes = objRow?.objectBytes ?? 0;
  const backupBytes = backupRow?.backupBytes ?? 0;
  return {
    objectBytes,
    backupBytes,
    totalTrackedBytes: objectBytes + backupBytes,
    unresolvedObjects: unresolvedRow?.unknownCount ?? 0
  };
}

export async function reserveMediaUploadQuota(db, {
  mediaId,
  generationId,
  operationId,
  filename,
  mimeType = null,
  width = null,
  height = null,
  sourceKind = 'UPLOAD',
  sourceUrl = null,
  defaultAlt = '',
  otherAccountBytes = 0,
  backupMultiplicityFactor = 1,
  now
}) {
  if (!Number.isSafeInteger(now) || !Number.isFinite(backupMultiplicityFactor) || backupMultiplicityFactor < 1 || !Number.isFinite(otherAccountBytes) || otherAccountBytes < 0) {
    throw new DomainError(422, 'VALIDATION_FAILED');
  }
  const monthStart = utcMonthStartMs(now);
  const reserveBytes = Math.ceil(L.assetReservationBytes * backupMultiplicityFactor);
  const reserveTransforms = 4;

  const storageWin = await db.get(
    "SELECT * FROM quota_windows WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0",
    []
  );
  const transformsWin = await db.get(
    "SELECT * FROM quota_windows WHERE scope='IMAGES_MONTH' AND dimension='TRANSFORMS' AND period_start=?",
    [monthStart]
  );

  const footprint = await computeAccountStorageFootprint(db);

  const staleOrMissing =
    !storageWin ||
    !transformsWin ||
    storageWin.observed_at < now - L.quotaFreshMs ||
    storageWin.observed_at > now ||
    transformsWin.observed_at < now - L.quotaFreshMs ||
    transformsWin.observed_at > now;
  if (staleOrMissing) {
    throw new DomainError(503, 'CAPACITY_EXHAUSTED');
  }

  const effectiveStorageCap = Math.min(storageWin.window_limit, MAX_STORAGE_HEADROOM_BYTES);
  const effectiveTransformsCap = Math.min(transformsWin.window_limit, MAX_TRANSFORMS_PLANNING_CEILING);
  const effectiveUsedBytes = Math.max(storageWin.charged, footprint.totalTrackedBytes) + otherAccountBytes;

  if (
    effectiveUsedBytes + storageWin.reserved + reserveBytes > effectiveStorageCap ||
    storageWin.reserved + storageWin.charged + reserveBytes > storageWin.window_limit ||
    transformsWin.charged + transformsWin.reserved + reserveTransforms > effectiveTransformsCap
  ) {
    throw new DomainError(503, 'CAPACITY_EXHAUSTED');
  }

  const opKey = `media-upload/${generationId}/v1`;
  const prior = await db.get('SELECT asset_id, generation FROM asset_operation_journal WHERE operation_id=?', [operationId]);
  if (prior) {
    if (prior.asset_id !== mediaId || prior.generation !== generationId) {
      throw new DomainError(409, 'IDEMPOTENCY_PAYLOAD_CONFLICT');
    }
    return { mediaId, generationId, operationKey: opKey, idempotent: true };
  }

  const prefix = `media/${mediaId}/${generationId}/`;
  const opAssert = crypto.randomUUID();
  const storageResId = crypto.randomUUID();
  const transformResId = crypto.randomUUID();
  const jobId = crypto.randomUUID();
  const expiresAt = now + L.retryMs;

  const expectedByProfile = {
    SOURCE: L.fileBytes,
    w480: L.variantBytes,
    w960: L.variantBytes,
    w1600: L.variantBytes,
    w2400: L.variantBytes
  };

  try {
    await db.batch([
      [
        "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,?,CASE WHEN " +
          "NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=?) " +
          "AND EXISTS(SELECT 1 FROM quota_windows WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0 AND observed_at>=? AND observed_at<=? AND window_limit<=? AND reserved+charged+?<=window_limit AND reserved+?+?>=0 AND reserved+max(charged,?)+?+?>=?*0) " +
          "AND EXISTS(SELECT 1 FROM quota_windows WHERE scope='IMAGES_MONTH' AND dimension='TRANSFORMS' AND period_start=? AND observed_at>=? AND observed_at<=? AND window_limit<=? AND reserved+charged+?<=window_limit) " +
          'THEN 1 ELSE 0 END',
        [
          opAssert,
          'MEDIA_ADMISSION',
          mediaId,
          now - L.quotaFreshMs,
          now,
          MAX_STORAGE_HEADROOM_BYTES,
          reserveBytes,
          storageWin.charged,
          reserveBytes,
          footprint.totalTrackedBytes,
          otherAccountBytes,
          reserveBytes,
          0,
          monthStart,
          now - L.quotaFreshMs,
          now,
          MAX_TRANSFORMS_PLANNING_CEILING,
          reserveTransforms
        ]
      ],
      [
        "UPDATE quota_windows SET reserved=reserved+?,revision=revision+1 WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0",
        [reserveBytes]
      ],
      [
        "INSERT INTO quota_reservations(reservation_id,operation_key,scope,dimension,period_start,state,amount,expires_at) VALUES (?,?,'ACCOUNT_STORAGE','STORAGE',0,'RESERVED',?,?)",
        [storageResId, opKey, reserveBytes, expiresAt]
      ],
      [
        "UPDATE quota_windows SET reserved=reserved+?,revision=revision+1 WHERE scope='IMAGES_MONTH' AND dimension='TRANSFORMS' AND period_start=?",
        [reserveTransforms, monthStart]
      ],
      [
        "INSERT INTO quota_reservations(reservation_id,operation_key,scope,dimension,period_start,state,amount,expires_at) VALUES (?,?,'IMAGES_MONTH','TRANSFORMS',?,'RESERVED',?,?)",
        [transformResId, opKey, monthStart, reserveTransforms, expiresAt]
      ],
      [
        "INSERT INTO media_assets(id,source_kind,private_source_key,source_url,original_filename,detected_type,width,height,default_alt,status,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,'PENDING',0,?,?)",
        [mediaId, sourceKind, `${prefix}source`, sourceUrl, filename, mimeType, width, height, defaultAlt, now, now]
      ],
      [
        "INSERT INTO asset_generations(asset_id,generation) VALUES (?,?)",
        [mediaId, generationId]
      ],
      ...['SOURCE', 'w480', 'w960', 'w1600', 'w2400'].map(p => [
        "INSERT INTO asset_objects(asset_id,generation,profile,object_key,expected_bytes,state) VALUES (?,?,?,?,?,'RESERVED')",
        [mediaId, generationId, p, `${prefix}${p === 'SOURCE' ? 'source' : `${p}.webp`}`, expectedByProfile[p]]
      ]),
      [
        "INSERT INTO asset_operation_journal(operation_id,fingerprint,asset_id,generation,stage,reserved_bytes) VALUES (?,?,?,?,'RESERVED',?)",
        [operationId, `${mediaId}:${generationId}`, mediaId, generationId, reserveBytes]
      ],
      [
        "INSERT INTO asset_work_pins(asset_id,generation,owner_type,owner_id,deadline) VALUES (?,?,'UPLOAD',?,?)",
        [mediaId, generationId, operationId, now + 180_000]
      ],
      [
        "INSERT INTO background_jobs(id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES (?,'PROCESS_IMAGE',?,?,?,'PENDING',0,?,?)",
        [jobId, mediaId, `process-image:${generationId}`, JSON.stringify({ mediaId, generationId }), now, now]
      ],
      ['DELETE FROM transaction_assertions WHERE operation_id=?', [opAssert]]
    ]);
  } catch (e) {
    if (/CHECK constraint|constraint failed|CHECK_CONSTRAINT|MEDIA_REFERENCE_INVALID/i.test(String(e))) {
      throw new DomainError(503, 'CAPACITY_EXHAUSTED');
    }
    throw e;
  }

  return {
    mediaId,
    generationId,
    jobId,
    operationKey: opKey,
    reservedBytes: reserveBytes,
    reservedTransforms: reserveTransforms,
    monthStart,
    footprint
  };
}

export async function settleMediaUploadQuota(db, {
  generationId,
  verifiedTotalBytes,
  verifiedTransforms = 4,
  now
}) {
  if (!Number.isSafeInteger(verifiedTotalBytes) || verifiedTotalBytes <= 0 || !Number.isSafeInteger(verifiedTransforms) || verifiedTransforms < 0) {
    throw new DomainError(422, 'VALIDATION_FAILED');
  }
  const opKey = `media-upload/${generationId}/v1`;
  const unresolved = await db.get(
    "SELECT COUNT(*) AS n FROM asset_objects WHERE generation=? AND state IN ('PUT_UNKNOWN','RESERVED','DELETE_UNKNOWN')",
    [generationId]
  );
  if ((unresolved?.n ?? 0) > 0) {
    throw new DomainError(409, 'UNVERIFIED_ASSET_OBJECTS');
  }

  const storageRes = await db.get(
    "SELECT * FROM quota_reservations WHERE operation_key=? AND scope='ACCOUNT_STORAGE' AND dimension='STORAGE'",
    [opKey]
  );
  const transformRes = await db.get(
    "SELECT * FROM quota_reservations WHERE operation_key=? AND scope='IMAGES_MONTH' AND dimension='TRANSFORMS'",
    [opKey]
  );
  if (!storageRes || !transformRes) {
    throw new DomainError(409, 'MISSING_QUOTA_RESERVATION');
  }
  if (storageRes.state === 'CHARGED' && transformRes.state === 'CHARGED') {
    return { alreadySettled: true, verifiedTotalBytes, verifiedTransforms };
  }
  if (storageRes.state === 'UNKNOWN' || transformRes.state === 'UNKNOWN') {
    throw new DomainError(409, 'UNKNOWN_RESERVATION');
  }

  const opAssert = crypto.randomUUID();
  await db.batch([
    [
      "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'SETTLE_STORAGE',CASE WHEN " +
        "EXISTS(SELECT 1 FROM quota_reservations WHERE reservation_id=? AND state IN ('RESERVED','STARTED')) " +
        "AND EXISTS(SELECT 1 FROM quota_windows WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0 AND reserved>=? AND reserved-?+charged+?<=window_limit) " +
        'THEN 1 ELSE 0 END',
      [opAssert, storageRes.reservation_id, storageRes.amount, storageRes.amount, verifiedTotalBytes]
    ],
    [
      "UPDATE quota_windows SET reserved=reserved-?,charged=charged+?,revision=revision+1 WHERE scope='ACCOUNT_STORAGE' AND dimension='STORAGE' AND period_start=0",
      [storageRes.amount, verifiedTotalBytes]
    ],
    [
      "UPDATE quota_reservations SET state='CHARGED' WHERE reservation_id=?",
      [storageRes.reservation_id]
    ],
    [
      "UPDATE quota_windows SET reserved=reserved-?,charged=charged+?,revision=revision+1 WHERE scope='IMAGES_MONTH' AND dimension='TRANSFORMS' AND period_start=?",
      [transformRes.amount, verifiedTransforms, transformRes.period_start]
    ],
    [
      "UPDATE quota_reservations SET state='CHARGED' WHERE reservation_id=?",
      [transformRes.reservation_id]
    ],
    [
      'UPDATE asset_operation_journal SET actual_bytes=? WHERE generation=?',
      [verifiedTotalBytes, generationId]
    ],
    ['DELETE FROM transaction_assertions WHERE operation_id=?', [opAssert]]
  ]);
  return { alreadySettled: false, verifiedTotalBytes, verifiedTransforms };
}
