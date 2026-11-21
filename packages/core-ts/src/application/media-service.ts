// WP-05 Media Pipeline & Private Gateway Service (TDD §E.6, §E.7, P05–P07).
// Implements Admin Media CRUD/upload/retry, 4 WebP q80 variant generation,
// and PublicReferencePolicy (404 on unreferenced or DRAFT-only media).
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, ImageTransformPort, R2BucketPort, SqlDatabase } from '../ports/index.ts';
import type { RevisionMatchesFn, RunAtomicFn } from './admin-homepage.ts';
import { constantTimeEqual, decodeUtf8, fromBase64Url, hmacSha256B64u, sha256Hex, toBase64Url } from './auth-crypto.ts';
import { inspectStaticImage } from './media-image-guard.ts';
import type { PublicMediaDto } from './public-read.ts';

export const VARIANT_PROFILES = ['w480', 'w960', 'w1600', 'w2400'] as const;
export type VariantProfile = (typeof VARIANT_PROFILES)[number];
const PROFILE_WIDTHS: Record<VariantProfile, number> = { w480: 480, w960: 960, w1600: 1600, w2400: 2400 };
const PROFILE_ORDER: Record<string, number> = { w480: 0, w960: 1, w1600: 2, w2400: 3 };

export interface MediaAssetDto {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  revision: number;
  defaultAlt: string;
  originalFilename: string;
  detectedType: string | null;
  width: number | null;
  height: number | null;
  errorCode: string | null;
  previewUrl: string | null;
  createdAt: string;
}

export interface MediaServiceDeps {
  db: SqlDatabase;
  bucket: R2BucketPort;
  images?: ImageTransformPort;
  clock: Clock;
  ids: IdGenerator;
  cursorSecret: string;
  runAtomic: RunAtomicFn;
  revisionMatches: RevisionMatchesFn;
}

export interface MediaService {
  listMedia(params: { limit?: number; cursor?: string; status?: MediaAssetDto['status'] }): Promise<{ items: MediaAssetDto[]; nextCursor: string | null }>;
  uploadMedia(params: { filename: string; bytes: Uint8Array; defaultAlt?: string; requestId: string }): Promise<MediaAssetDto>;
  getMedia(id: string): Promise<MediaAssetDto>;
  updateMetadata(params: { id: string; expectedRevision: number; defaultAlt: string; requestId: string }): Promise<MediaAssetDto>;
  retryMedia(params: { id: string; expectedRevision: number; requestId: string }): Promise<MediaAssetDto>;
  processMediaJob(mediaId: string): Promise<void>;
  getPublicMediaMetadata(id: string): Promise<PublicMediaDto>;
  getPublicMediaVariant(id: string, profile: string): Promise<Uint8Array>;
  getPrivateMediaVariant(id: string, profile: string): Promise<Uint8Array>;
}

interface MediaRow {
  id: string;
  private_source_key: string;
  original_filename: string;
  detected_type: string | null;
  width: number | null;
  height: number | null;
  default_alt: string;
  status: MediaAssetDto['status'];
  safe_error: string | null;
  revision: number;
  created_at: number;
}

interface MediaCursor {
  v: 1;
  ca: number;
  id: string;
  f: string;
}

async function encodeCursor(secret: string, payload: MediaCursor): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256B64u(secret, `media:${body}`);
  return `${body}.${sig}`;
}

async function decodeCursor(secret: string, cursor: string, expectedFilter: string): Promise<MediaCursor> {
  const dot = cursor.indexOf('.');
  if (dot <= 0 || dot !== cursor.lastIndexOf('.')) throw new AppError('INVALID_CURSOR');
  const body = cursor.slice(0, dot);
  const sig = cursor.slice(dot + 1);
  const expectedSig = await hmacSha256B64u(secret, `media:${body}`);
  if (!constantTimeEqual(sig, expectedSig)) throw new AppError('INVALID_CURSOR');
  let parsed: Partial<MediaCursor>;
  try {
    parsed = JSON.parse(decodeUtf8(fromBase64Url(body))) as Partial<MediaCursor>;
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
  return parsed as MediaCursor;
}

function toDto(r: MediaRow): MediaAssetDto {
  return {
    id: r.id,
    status: r.status,
    revision: r.revision,
    defaultAlt: r.default_alt,
    originalFilename: r.original_filename,
    detectedType: r.detected_type,
    width: r.width,
    height: r.height,
    errorCode: r.safe_error,
    previewUrl: r.status === 'READY' ? `/api/v1/admin/media/${r.id}/w480` : null,
    createdAt: new Date(r.created_at).toISOString()
  };
}

function sanitizeFilename(name: string): string {
  const base = name.replace(/[/\\]/g, '_').trim();
  return (base || 'upload').slice(0, 255);
}

export function createMediaService(deps: MediaServiceDeps): MediaService {
  const { db, bucket, images, clock, ids, cursorSecret, runAtomic, revisionMatches } = deps;

  async function isPubliclyReferenced(mediaId: string): Promise<boolean> {
    const row = await db.prepare(
      `SELECT 1 AS ok WHERE
         EXISTS(SELECT 1 FROM project_media pm JOIN projects p ON p.id = pm.project_id WHERE pm.media_id = ? AND p.status = 'PUBLISHED')
         OR EXISTS(SELECT 1 FROM homepage_media_refs hm WHERE hm.media_id = ?)`
    ).bind(mediaId, mediaId).first<{ ok: number }>();
    return row?.ok === 1;
  }

  return {
    async listMedia(params) {
      const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
      const status = params.status ?? '';
      const where: string[] = [];
      const binds: unknown[] = [];
      if (status) {
        where.push('status = ?');
        binds.push(status);
      }
      if (params.cursor) {
        const cur = await decodeCursor(cursorSecret, params.cursor, status);
        where.push('(created_at < ? OR (created_at = ? AND id < ?))');
        binds.push(cur.ca, cur.ca, cur.id);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const rows = (await db.prepare(
        `SELECT id, private_source_key, original_filename, detected_type, width, height, default_alt, status, safe_error, revision, created_at
         FROM media_assets ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ?`
      ).bind(...binds, limit + 1).all<MediaRow>()).results;

      const hasMore = rows.length > limit;
      const slice = hasMore ? rows.slice(0, limit) : rows;
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last
        ? await encodeCursor(cursorSecret, { v: 1, ca: last.created_at, id: last.id, f: status })
        : null;
      return { items: slice.map(toDto), nextCursor };
    },

    async uploadMedia({ filename, bytes, defaultAlt, requestId }) {
      const info = inspectStaticImage(bytes);
      const id = ids.uuid();
      const now = clock.now();
      const cleanName = sanitizeFilename(filename);
      const alt = (defaultAlt?.trim() || cleanName.replace(/\.[^.]+$/, '') || 'Hình ảnh công trình').slice(0, 300);
      const sourceKey = `media/source/${id}/${requestId}.${info.ext}`;
      const checksum = await sha256Hex(bytes);

      await bucket.put(sourceKey, bytes, { httpMetadata: { contentType: info.mimeType } });

      const jobId = ids.uuid();
      const dedupeKey = `process-image:${id}:0`;
      const hasGenerations = await db.prepare(
        "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='asset_generations'"
      ).first<{ ok: number }>();
      const batchStmts = [
        db.prepare(
          `INSERT INTO media_assets(
             id, source_kind, private_source_key, original_filename, detected_type,
             byte_size, width, height, checksum, default_alt, status, safe_error, revision, created_at, updated_at
           ) VALUES(?,'UPLOAD',?,?,?,?,?,?,?,?,'PENDING',NULL,0,?,?)`
        ).bind(id, sourceKey, cleanName, info.mimeType, bytes.byteLength, info.width, info.height, checksum, alt, now, now),
        db.prepare(
          `INSERT INTO background_jobs(
             id, job_type, aggregate_id, dedupe_key, payload_document, state, attempts, next_attempt_at, created_at
           ) VALUES(?,'PROCESS_IMAGE',?,?,?,'PENDING',0,?,?)`
        ).bind(jobId, id, dedupeKey, JSON.stringify({ mediaId: id }), now, now)
      ];
      if (hasGenerations) {
        batchStmts.push(
          db.prepare("INSERT OR IGNORE INTO asset_generations(asset_id, generation, lifecycle, revision) VALUES(?,'g1','ACTIVE',0)").bind(id)
        );
      }
      await db.batch(batchStmts);

      const row = await db.prepare(
        'SELECT id, private_source_key, original_filename, detected_type, width, height, default_alt, status, safe_error, revision, created_at FROM media_assets WHERE id=?'
      ).bind(id).first<MediaRow>();
      return toDto(row!);
    },

    async getMedia(id) {
      const row = await db.prepare(
        'SELECT id, private_source_key, original_filename, detected_type, width, height, default_alt, status, safe_error, revision, created_at FROM media_assets WHERE id=?'
      ).bind(id).first<MediaRow>();
      if (!row) throw new AppError('NOT_FOUND');
      return toDto(row);
    },

    async updateMetadata({ id, expectedRevision, defaultAlt, requestId }) {
      const existing = await db.prepare('SELECT 1 AS ok FROM media_assets WHERE id=?').bind(id).first<{ ok: number }>();
      if (!existing) throw new AppError('NOT_FOUND');
      const now = clock.now();
      await runAtomic(db, requestId, {
        assertions: [revisionMatches('media_assets', id, expectedRevision)],
        statements: [
          db.prepare('UPDATE media_assets SET default_alt=?, revision=revision+1, updated_at=? WHERE id=?')
            .bind(defaultAlt.trim(), now, id)
        ]
      });
      return this.getMedia(id);
    },

    async retryMedia({ id, expectedRevision, requestId }) {
      const row = await db.prepare('SELECT status, revision FROM media_assets WHERE id=?')
        .bind(id).first<{ status: string; revision: number }>();
      if (!row) throw new AppError('NOT_FOUND');
      if (row.status !== 'FAILED') throw new AppError('VALIDATION_FAILED');
      const now = clock.now();
      const jobId = ids.uuid();
      const dedupeKey = `process-image:${id}:retry:${expectedRevision + 1}`;
      await runAtomic(db, requestId, {
        assertions: [
          revisionMatches('media_assets', id, expectedRevision),
          { key: 'status-failed', sql: "EXISTS(SELECT 1 FROM media_assets WHERE id=? AND status='FAILED')", binds: [id], onFail: 'VALIDATION_FAILED' }
        ],
        statements: [
          db.prepare("UPDATE media_assets SET status='PENDING', safe_error=NULL, revision=revision+1, updated_at=? WHERE id=?").bind(now, id),
          db.prepare(
            "INSERT INTO background_jobs(id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES(?,'PROCESS_IMAGE',?,?,?,'PENDING',0,?,?)"
          ).bind(jobId, id, dedupeKey, JSON.stringify({ mediaId: id }), now, now)
        ]
      });
      return this.getMedia(id);
    },

    async processMediaJob(mediaId) {
      if (!images) throw new AppError('STORAGE_UNAVAILABLE');
      const row = await db.prepare('SELECT id, private_source_key, status FROM media_assets WHERE id=?')
        .bind(mediaId).first<{ id: string; private_source_key: string; status: string }>();
      if (!row) throw new AppError('NOT_FOUND');
      if (row.status === 'READY') return;
      if (row.status !== 'PENDING' && row.status !== 'PROCESSING') return;
      const obj = await bucket.get(row.private_source_key);
      if (!obj) throw new AppError('STORAGE_UNAVAILABLE');
      const sourceBytes = new Uint8Array(await obj.arrayBuffer());

      const variantInserts = [];
      for (const profile of VARIANT_PROFILES) {
        const targetWidth = PROFILE_WIDTHS[profile];
        const out = await images.transformToWebp(sourceBytes, { width: targetWidth, quality: 80 });
        const storageKey = `media/variants/${mediaId}/${profile}.webp`;
        await bucket.put(storageKey, out.bytes, { httpMetadata: { contentType: 'image/webp' } });
        const checksum = await sha256Hex(out.bytes);
        variantInserts.push(
          db.prepare(
            `INSERT OR REPLACE INTO media_variants(id, media_id, profile, storage_key, format, width, height, byte_size, checksum)
             VALUES(?,?,?,?,'webp',?,?,?,?)`
          ).bind(ids.uuid(), mediaId, profile, storageKey, out.width, out.height, out.bytes.byteLength, checksum)
        );
      }

      const now = clock.now();
      await db.batch([
        ...variantInserts,
        db.prepare("UPDATE media_assets SET status='READY', safe_error=NULL, revision=revision+1, updated_at=? WHERE id=? AND status IN ('PENDING','PROCESSING')").bind(now, mediaId)
      ]);
    },

    async getPublicMediaMetadata(id) {
      const asset = await db.prepare(
        "SELECT id, default_alt, width, height FROM media_assets WHERE id=? AND status='READY'"
      ).bind(id).first<{ id: string; default_alt: string; width: number | null; height: number | null }>();
      if (!asset || !asset.width || !asset.height) throw new AppError('NOT_FOUND');
      if (!(await isPubliclyReferenced(id))) throw new AppError('NOT_FOUND');

      const variants = (await db.prepare(
        'SELECT profile, width, height FROM media_variants WHERE media_id=?'
      ).bind(id).all<{ profile: string; width: number; height: number }>()).results;

      variants.sort((a, b) => (PROFILE_ORDER[a.profile] ?? 99) - (PROFILE_ORDER[b.profile] ?? 99));
      return {
        id: asset.id,
        alt: asset.default_alt,
        width: asset.width,
        height: asset.height,
        variants: variants.map(v => ({
          profile: v.profile,
          url: `/media/${asset.id}/${v.profile}`,
          width: v.width,
          height: v.height
        }))
      };
    },

    async getPublicMediaVariant(id, profile) {
      if (!VARIANT_PROFILES.includes(profile as VariantProfile)) throw new AppError('NOT_FOUND');
      if (!(await isPubliclyReferenced(id))) throw new AppError('NOT_FOUND');
      return this.getPrivateMediaVariant(id, profile);
    },

    async getPrivateMediaVariant(id, profile) {
      if (!VARIANT_PROFILES.includes(profile as VariantProfile)) throw new AppError('NOT_FOUND');
      const row = await db.prepare(
        `SELECT mv.storage_key FROM media_variants mv
         JOIN media_assets ma ON ma.id = mv.media_id
         WHERE mv.media_id=? AND mv.profile=? AND ma.status='READY'`
      ).bind(id, profile).first<{ storage_key: string }>();
      if (!row) throw new AppError('NOT_FOUND');
      const obj = await bucket.get(row.storage_key);
      if (!obj) throw new AppError('NOT_FOUND');
      return new Uint8Array(await obj.arrayBuffer());
    }
  };
}
