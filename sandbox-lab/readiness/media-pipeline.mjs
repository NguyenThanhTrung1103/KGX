// Streaming private R2 ingestion & sequential 4-profile WebP Worker pipeline (INT-IN2 / KGX-ST03 / KGX-IN04).
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';
import { parseStreamingMultipartUpload, inspectImageHeader } from './multipart.mjs';
import { reserveMediaUploadQuota, settleMediaUploadQuota } from './storage-admission.mjs';

const L = readinessProfile.limits;
const ENCODER = new TextEncoder();

export const VARIANT_PROFILES = Object.freeze([
  Object.freeze({ name: 'w480', width: 480 }),
  Object.freeze({ name: 'w960', width: 960 }),
  Object.freeze({ name: 'w1600', width: 1600 }),
  Object.freeze({ name: 'w2400', width: 2400 })
]);

async function sha256BytesHex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

async function sha256TextHex(text) {
  return sha256BytesHex(ENCODER.encode(text));
}

export async function ingestMultipartMedia(db, request, {
  mediaStore,
  clock = { now: () => Date.now() },
  operationId = crypto.randomUUID(),
  otherAccountBytes = 0,
  backupMultiplicityFactor = 1
} = {}) {
  if (!mediaStore) {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }
  const parsed = await parseStreamingMultipartUpload(request, {
    maxFileBytes: L.fileBytes,
    maxEnvelopeBytes: L.envelopeBytes,
    maxHeaderBytes: L.partHeaderBytes,
    maxFilenameBytes: L.filenameBytes,
    maxBoundaryChars: L.boundaryChars,
    idleTimeoutMs: L.idleMs,
    wallTimeoutMs: L.uploadMs,
    clock
  });

  const info = inspectImageHeader(parsed.bytes, { maxPixels: L.pixels, maxAxis: L.axis });
  const mediaId = crypto.randomUUID();
  const generationId = crypto.randomUUID();
  const now = clock.now();

  const reservation = await reserveMediaUploadQuota(db, {
    mediaId,
    generationId,
    operationId,
    filename: parsed.filename,
    mimeType: info.mime,
    width: info.width,
    height: info.height,
    sourceKind: 'UPLOAD',
    defaultAlt: '',
    otherAccountBytes,
    backupMultiplicityFactor,
    now
  });

  const sourceKey = `media/${mediaId}/${generationId}/source`;
  const sourceChecksum = await sha256BytesHex(parsed.bytes);

  // Persist PUT_UNKNOWN intent BEFORE touching private R2 store.
  await db.batch([
    [
      "UPDATE asset_objects SET state='PUT_UNKNOWN',expected_bytes=? WHERE asset_id=? AND generation=? AND profile='SOURCE' AND state='RESERVED'",
      [parsed.bytes.byteLength, mediaId, generationId]
    ],
    [
      "UPDATE asset_operation_journal SET stage='UPLOADING' WHERE operation_id=?",
      [operationId]
    ]
  ]);

  try {
    await mediaStore.put(sourceKey, parsed.bytes, { contentType: info.mime, sha256: sourceChecksum });
    const head = await mediaStore.head(sourceKey);
    if (!head || head.present !== true || head.byteSize !== parsed.bytes.byteLength || (head.sha256 && head.sha256 !== sourceChecksum)) {
      throw new DomainError(503, 'MEDIA_STORAGE_VERIFY_FAILED');
    }
  } catch (e) {
    if (e instanceof DomainError) throw e;
    throw new DomainError(503, 'MEDIA_STORAGE_UNKNOWN');
  }

  await db.batch([
    [
      "UPDATE asset_objects SET state='VERIFIED',actual_bytes=?,checksum=? WHERE asset_id=? AND generation=? AND profile='SOURCE' AND state='PUT_UNKNOWN'",
      [parsed.bytes.byteLength, sourceChecksum, mediaId, generationId]
    ],
    [
      "UPDATE asset_operation_journal SET stage='PROCESSING' WHERE operation_id=?",
      [operationId]
    ],
    [
      "UPDATE media_assets SET status='PROCESSING',byte_size=?,checksum=?,updated_at=? WHERE id=?",
      [parsed.bytes.byteLength, sourceChecksum, clock.now(), mediaId]
    ]
  ]);

  return {
    mediaId,
    generationId,
    jobId: reservation.jobId,
    filename: parsed.filename,
    detectedType: info.mime,
    width: info.width,
    height: info.height,
    byteSize: parsed.bytes.byteLength,
    sourceChecksum,
    status: 'PROCESSING'
  };
}

export async function processMediaGenerationJob(db, {
  mediaId,
  generationId,
  jobId,
  leaseToken,
  mediaStore,
  imageTransformer,
  clock = { now: () => Date.now() },
  crashAfterProfile = null
}) {
  if (!mediaStore || !imageTransformer) {
    throw new DomainError(503, 'READINESS_PROVIDER_GATES_UNVERIFIED');
  }
  const asset = await db.get('SELECT * FROM media_assets WHERE id=?', [mediaId]);
  const gen = await db.get("SELECT * FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='ACTIVE'", [mediaId, generationId]);
  const ownerJob = await db.get(
    "SELECT * FROM background_jobs WHERE id=? AND state='RUNNING' AND lease_token=? AND lease_until>?",
    [jobId, leaseToken, clock.now()]
  );
  if (!asset || !gen || !ownerJob) {
    throw new DomainError(409, 'LEASE_LOST');
  }

  const sourceObj = await db.get(
    "SELECT * FROM asset_objects WHERE asset_id=? AND generation=? AND profile='SOURCE' AND state='VERIFIED'",
    [mediaId, generationId]
  );
  if (!sourceObj) throw new DomainError(422, 'MEDIA_SOURCE_NOT_VERIFIED');

  const sourceBytes = await mediaStore.get(sourceObj.object_key);
  if (!(sourceBytes instanceof Uint8Array) || sourceBytes.byteLength !== sourceObj.actual_bytes) {
    throw new DomainError(503, 'MEDIA_SOURCE_MISSING');
  }
  const sourceInfo = inspectImageHeader(sourceBytes, { maxPixels: L.pixels, maxAxis: L.axis });
  let totalBytes = sourceObj.actual_bytes;
  let newTransformsCount = 0;
  const variantSummaries = [];

  // Process sequentially one profile at a time to bound Worker memory (never buffer all 4 variants simultaneously).
  for (const profile of VARIANT_PROFILES) {
    const existingObj = await db.get(
      'SELECT * FROM asset_objects WHERE asset_id=? AND generation=? AND profile=?',
      [mediaId, generationId, profile.name]
    );
    if (!existingObj) throw new DomainError(409, 'ASSET_OBJECT_MISSING');

    if (existingObj.state === 'VERIFIED') {
      const head = await mediaStore.head(existingObj.object_key);
      if (head && head.present === true && head.byteSize === existingObj.actual_bytes && (!head.sha256 || head.sha256 === existingObj.checksum)) {
        totalBytes += existingObj.actual_bytes;
        const vRow = await db.get('SELECT * FROM media_variants WHERE media_id=? AND profile=?', [mediaId, profile.name]);
        variantSummaries.push({
          profile: profile.name,
          storageKey: existingObj.object_key,
          byteSize: existingObj.actual_bytes,
          checksum: existingObj.checksum,
          width: vRow?.width ?? Math.min(sourceInfo.width, profile.width),
          height: vRow?.height ?? Math.max(1, Math.round((sourceInfo.height * Math.min(sourceInfo.width, profile.width)) / sourceInfo.width))
        });
        continue;
      }
    }

    const opKey = `images/${generationId}/${profile.name}/v1`;
    const targetW = Math.min(sourceInfo.width, profile.width);
    const targetH = Math.max(1, Math.round((sourceInfo.height * targetW) / sourceInfo.width));
    const payloadDigest = await sha256TextHex(JSON.stringify({
      generationId,
      profile: profile.name,
      targetW,
      targetH,
      format: 'webp',
      quality: 80
    }));

    // Persist IMAGES intent BEFORE external/native transform call (no fake Resend idempotency headers, auto_retry_until MUST stay NULL per M-001).
    const existingIntent = await db.get('SELECT * FROM provider_intents WHERE operation_key=?', [opKey]);
    if (!existingIntent) {
      await db.batch([[
        "INSERT INTO provider_intents(intent_id,job_id,provider,operation_kind,aggregate_id,operation_key,payload_version,payload_digest,template_version,state,first_attempt_at,auto_retry_until,attempt_count,lease_token) VALUES (?,?,'IMAGES','PROCESS_IMAGE',?,?,1,?,'webp-q80','CALL_STARTED',?,NULL,1,?)",
        [crypto.randomUUID(), jobId, mediaId, opKey, payloadDigest, clock.now(), leaseToken]
      ]]);
    } else if (!['CONFIRMED'].includes(existingIntent.state)) {
      await db.batch([[
        "UPDATE provider_intents SET state='CALL_STARTED',attempt_count=attempt_count+1,lease_token=?,revision=revision+1 WHERE operation_key=?",
        [leaseToken, opKey]
      ]]);
    }

    await db.batch([[
      "UPDATE asset_objects SET state='PUT_UNKNOWN' WHERE asset_id=? AND generation=? AND profile=? AND state IN ('RESERVED','PUT_UNKNOWN')",
      [mediaId, generationId, profile.name]
    ]]);

    // Lease check before transform IO
    const freshLease = await db.get(
      "SELECT 1 AS ok FROM background_jobs WHERE id=? AND state='RUNNING' AND lease_token=? AND lease_until>?",
      [jobId, leaseToken, clock.now()]
    );
    if (!freshLease) throw new DomainError(409, 'LEASE_LOST');

    const result = await imageTransformer.transform({
      sourceBytes,
      sourceFormat: sourceInfo.format,
      sourceWidth: sourceInfo.width,
      sourceHeight: sourceInfo.height,
      width: targetW,
      height: targetH,
      format: 'webp',
      quality: 80,
      stripMetadata: true
    });

    const outBytes = result?.bytes;
    if (!(outBytes instanceof Uint8Array) || outBytes.byteLength < 12) {
      throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    }
    if (outBytes.byteLength > L.variantBytes) {
      throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
    }
    // Validate produced bytes are static WebP (no animation, <= variant bounds).
    const outInfo = inspectImageHeader(outBytes, { maxPixels: L.pixels, maxAxis: L.axis });
    if (outInfo.format !== 'webp' || outInfo.width > targetW || outInfo.height > targetH) {
      throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    }

    const outChecksum = await sha256BytesHex(outBytes);
    await mediaStore.put(existingObj.object_key, outBytes, { contentType: 'image/webp', sha256: outChecksum });
    const head = await mediaStore.head(existingObj.object_key);
    if (!head || head.present !== true || head.byteSize !== outBytes.byteLength || (head.sha256 && head.sha256 !== outChecksum)) {
      throw new DomainError(503, 'MEDIA_STORAGE_VERIFY_FAILED');
    }

    newTransformsCount++;
    totalBytes += outBytes.byteLength;
    variantSummaries.push({
      profile: profile.name,
      storageKey: existingObj.object_key,
      byteSize: outBytes.byteLength,
      checksum: outChecksum,
      width: outInfo.width,
      height: outInfo.height
    });

    await db.batch([
      [
        "UPDATE asset_objects SET state='VERIFIED',actual_bytes=?,checksum=? WHERE asset_id=? AND generation=? AND profile=? AND state IN ('RESERVED','PUT_UNKNOWN')",
        [outBytes.byteLength, outChecksum, mediaId, generationId, profile.name]
      ],
      [
        "INSERT INTO media_variants(id,media_id,profile,storage_key,format,width,height,byte_size,checksum) VALUES (?,?,?,?,'webp',?,?,?,?) ON CONFLICT(media_id,profile) DO NOTHING",
        [crypto.randomUUID(), mediaId, profile.name, existingObj.object_key, outInfo.width, outInfo.height, outBytes.byteLength, outChecksum]
      ],
      [
        "UPDATE provider_intents SET state='CONFIRMED',provider_reference=?,revision=revision+1 WHERE operation_key=?",
        [outChecksum, opKey]
      ]
    ]);

    if (crashAfterProfile === profile.name) {
      throw new DomainError(503, 'SYNTHETIC_PIPELINE_CRASH');
    }
  }

  // Finalize: verify all 5 asset_objects are VERIFIED, settle quota reservations, mark READY, release UPLOAD work pin, complete job.
  const now = clock.now();
  await settleMediaUploadQuota(db, {
    generationId,
    verifiedTotalBytes: totalBytes,
    verifiedTransforms: newTransformsCount > 0 ? newTransformsCount : 4,
    now
  });

  const opAssert = crypto.randomUUID();
  await db.batch([
    [
      "INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,'READY_GATE',CASE WHEN " +
        "EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='ACTIVE') " +
        "AND (SELECT COUNT(*) FROM asset_objects WHERE asset_id=? AND generation=? AND state='VERIFIED')=5 " +
        "AND EXISTS(SELECT 1 FROM background_jobs WHERE id=? AND state='RUNNING' AND lease_token=? AND lease_until>?) " +
        'THEN 1 ELSE 0 END',
      [opAssert, mediaId, generationId, mediaId, generationId, jobId, leaseToken, now]
    ],
    [
      "UPDATE media_assets SET status='READY',revision=revision+1,updated_at=? WHERE id=?",
      [now, mediaId]
    ],
    [
      "UPDATE asset_operation_journal SET stage='READY' WHERE asset_id=? AND generation=?",
      [mediaId, generationId]
    ],
    [
      "DELETE FROM asset_work_pins WHERE asset_id=? AND generation=? AND owner_type='UPLOAD'",
      [mediaId, generationId]
    ],
    [
      "UPDATE background_jobs SET state='SUCCEEDED',completed_at=?,lease_token=NULL,lease_until=NULL WHERE id=?",
      [now, jobId]
    ],
    ['DELETE FROM transaction_assertions WHERE operation_id=?', [opAssert]]
  ]);

  return {
    mediaId,
    generationId,
    status: 'READY',
    totalBytes,
    variants: variantSummaries
  };
}
