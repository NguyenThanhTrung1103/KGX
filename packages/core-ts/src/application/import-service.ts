// WP-06 Import Service (OD-02=B, CSV v2 24 cols, Bulk JSON API, principal-scoped Idempotency-Key & ownership).
import { AppError } from '../domain/errors.ts';
import type { Principal } from '../domain/principal.ts';
import type { Clock, IdGenerator, R2BucketPort, SqlDatabase, SqlStatement } from '../ports/index.ts';
import type { AtomicAssertion, BuildAuditInsertFn, RevisionMatchesFn, RunAtomicFn } from './admin-homepage.ts';
import { constantTimeEqual, decodeUtf8, fromBase64Url, hmacSha256B64u, sha256Hex, toBase64Url } from './auth-crypto.ts';
import { assertSafeImportRow, buildCsvV2Template, parseCsvV2, type ImportRowInput } from './csv-v2-parser.ts';
import { assertSafeRemoteUrl } from './ssrf-fetch.ts';

export interface ImportBatchDto {
  id: string;
  revision: number;
  status: 'UPLOADED' | 'VALIDATED' | 'INVALID' | 'CONFIRMED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  totalRows: number;
  errorCount: number;
  successCount: number;
  failedCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface ImportValidationErrorDto {
  row: number;
  column: string;
  code: string;
  message: string;
}

export interface ImportRowDto {
  rowNumber: number;
  state: 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  previewTitle: string;
  errors: ImportValidationErrorDto[];
  remoteImagesPending: boolean;
  createdProjectId: string | null;
}

export interface ImportServiceDeps {
  db: SqlDatabase;
  bucket: R2BucketPort;
  clock: Clock;
  ids: IdGenerator;
  cursorSecret: string;
  runAtomic: RunAtomicFn;
  revisionMatches: RevisionMatchesFn;
  buildAuditInsert: BuildAuditInsertFn;
}

export interface ImportService {
  getTemplateCsv(): string;
  listImports(params: { principal: Principal; limit?: number; cursor?: string }): Promise<{ items: ImportBatchDto[]; nextCursor: string | null }>;
  uploadImport(params: { csvBytes: Uint8Array; principal: Principal; requestId: string }): Promise<ImportBatchDto>;
  createBulkImport(params: { rows: ImportRowInput[]; idempotencyKey: string; principal: Principal; requestId: string }): Promise<ImportBatchDto>;
  getImport(params: { id: string; principal: Principal }): Promise<ImportBatchDto>;
  getImportRows(params: { id: string; principal: Principal; limit?: number; cursor?: string; state?: string }): Promise<{ items: ImportRowDto[]; nextCursor: string | null }>;
  validateImport(params: { id: string; expectedRevision: number; principal: Principal; requestId: string }): Promise<ImportBatchDto>;
  confirmImport(params: { id: string; expectedRevision: number; principal: Principal; requestId: string }): Promise<ImportBatchDto>;
  retryImportRows(params: { id: string; expectedRevision: number; rowNumbers: number[]; principal: Principal; requestId: string }): Promise<ImportBatchDto>;
}

const PREVIEW_TTL_MS = 24 * 3600_000;
const UUID_REF = /^media:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

interface BatchRow {
  id: string;
  admin_id: string | null;
  actor_type: 'HUMAN_ADMIN' | 'SERVICE_TOKEN';
  service_token_id: string | null;
  source_file_private_key: string;
  source_hash: string;
  status: ImportBatchDto['status'];
  total_rows: number;
  error_count: number;
  revision: number;
  expires_at: number | null;
  created_at: number;
}

interface RowRecord {
  id: string;
  row_number: number;
  normalized_document: string;
  validation_errors: string;
  state: ImportRowDto['state'];
  created_project_id: string | null;
}

function idempotencyScope(p: Principal): string {
  if (p.kind === 'SERVICE_TOKEN') return `bulk-import:token:${p.serviceTokenId}`;
  if (p.kind === 'HUMAN_ADMIN') return `bulk-import:admin:${p.adminId}`;
  throw new AppError('AUTH_REQUIRED');
}

function assertBatchAccess(batch: BatchRow | null, principal: Principal): BatchRow {
  if (!batch) throw new AppError('NOT_FOUND');
  if (principal.kind === 'SERVICE_TOKEN') {
    if (batch.actor_type !== 'SERVICE_TOKEN' || batch.service_token_id !== principal.serviceTokenId) {
      throw new AppError('NOT_FOUND');
    }
  }
  return batch;
}

async function encodeCursor(secret: string, scope: string, payload: Record<string, unknown>): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256B64u(secret, `${scope}:${body}`);
  return `${body}.${sig}`;
}

async function decodeCursor<T>(secret: string, scope: string, cursor: string): Promise<T> {
  const dot = cursor.indexOf('.');
  if (dot <= 0 || dot !== cursor.lastIndexOf('.')) throw new AppError('INVALID_CURSOR');
  const body = cursor.slice(0, dot);
  const sig = cursor.slice(dot + 1);
  const expected = await hmacSha256B64u(secret, `${scope}:${body}`);
  if (!constantTimeEqual(sig, expected)) throw new AppError('INVALID_CURSOR');
  try {
    return JSON.parse(decodeUtf8(fromBase64Url(body))) as T;
  } catch {
    throw new AppError('INVALID_CURSOR');
  }
}

export function createImportService(deps: ImportServiceDeps): ImportService {
  const { db, bucket, clock, ids, cursorSecret, runAtomic, revisionMatches, buildAuditInsert } = deps;

  async function hydrateBatch(b: BatchRow): Promise<ImportBatchDto> {
    const counts = (await db.prepare(
      'SELECT state, COUNT(*) AS cnt FROM import_rows WHERE batch_id=? GROUP BY state'
    ).bind(b.id).all<{ state: string; cnt: number }>()).results;
    let successCount = 0;
    let failedCount = 0;
    for (const c of counts) {
      if (c.state === 'SUCCEEDED') successCount = c.cnt;
      if (c.state === 'FAILED') failedCount = c.cnt;
    }
    return {
      id: b.id,
      revision: b.revision,
      status: b.status,
      totalRows: b.total_rows,
      errorCount: b.error_count,
      successCount,
      failedCount,
      expiresAt: b.expires_at !== null ? new Date(b.expires_at).toISOString() : null,
      createdAt: new Date(b.created_at).toISOString()
    };
  }

  async function loadBatch(id: string): Promise<BatchRow | null> {
    return db.prepare(
      'SELECT id, admin_id, actor_type, service_token_id, source_file_private_key, source_hash, status, total_rows, error_count, revision, expires_at, created_at FROM import_batches WHERE id=?'
    ).bind(id).first<BatchRow>();
  }

  async function insertBatchAndRows(params: {
    batchId: string;
    principal: Principal;
    sourceKey: string;
    sourceHash: string;
    rows: ImportRowInput[];
    extraStatements?: SqlStatement[];
    extraAssertions?: AtomicAssertion[];
    requestId: string;
  }): Promise<ImportBatchDto> {
    const { batchId, principal, sourceKey, sourceHash, rows, extraStatements = [], extraAssertions = [], requestId } = params;
    const now = clock.now();
    const actorType = principal.kind === 'SERVICE_TOKEN' ? 'SERVICE_TOKEN' : 'HUMAN_ADMIN';
    const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : null;
    const tokenId = principal.kind === 'SERVICE_TOKEN' ? principal.serviceTokenId : null;

    const statements: SqlStatement[] = [
      db.prepare(
        `INSERT INTO import_batches(
           id, admin_id, actor_type, service_token_id, source_file_private_key, source_hash,
           schema_version, status, total_rows, error_count, revision, validated_at, expires_at, created_at
         ) VALUES(?,?,?,?,?,?,2,'UPLOADED',?,0,0,NULL,NULL,?)`
      ).bind(batchId, adminId, actorType, tokenId, sourceKey, sourceHash, rows.length, now),
      ...rows.map((r, idx) =>
        db.prepare(
          `INSERT INTO import_rows(id, batch_id, row_number, normalized_document, validation_errors, state, created_project_id)
           VALUES(?,?,?,?,'[]','PENDING',NULL)`
        ).bind(ids.uuid(), batchId, idx + 1, JSON.stringify(r))
      ),
      ...extraStatements
    ];

    await runAtomic(db, requestId, { assertions: extraAssertions, statements });
    const row = await loadBatch(batchId);
    return hydrateBatch(row!);
  }

  async function validateImageRef(ref: string, rowNum: number, col: string, errors: ImportValidationErrorDto[]): Promise<void> {
    const m = UUID_REF.exec(ref);
    if (m) {
      const media = await db.prepare("SELECT status FROM media_assets WHERE id=?").bind(m[1]!).first<{ status: string }>();
      if (!media || media.status !== 'READY') {
        errors.push({ row: rowNum, column: col, code: 'MEDIA_NOT_READY', message: 'Ảnh tham chiếu chưa sẵn sàng.' });
      }
      return;
    }
    try {
      assertSafeRemoteUrl(ref);
    } catch {
      errors.push({ row: rowNum, column: col, code: 'REMOTE_SOURCE_FORBIDDEN', message: 'URL ảnh không hợp lệ hoặc bị chặn.' });
    }
  }

  return {
    getTemplateCsv: () => buildCsvV2Template(),

    async listImports({ principal, limit = 20, cursor }) {
      const lim = Math.min(Math.max(limit, 1), 100);
      const where: string[] = [];
      const binds: unknown[] = [];
      if (principal.kind === 'SERVICE_TOKEN') {
        where.push("actor_type='SERVICE_TOKEN' AND service_token_id=?");
        binds.push(principal.serviceTokenId);
      }
      const actorKey = principal.kind === 'SERVICE_TOKEN' ? `tok:${principal.serviceTokenId}` : 'admin';
      if (cursor) {
        const c = await decodeCursor<{ v?: number; ca?: number; id?: string; f?: string }>(cursorSecret, 'imp-list', cursor);
        if (
          c.v !== 1 ||
          typeof c.ca !== 'number' || !Number.isFinite(c.ca) ||
          typeof c.id !== 'string' || !c.id ||
          c.f !== actorKey
        ) {
          throw new AppError('INVALID_CURSOR');
        }
        where.push('(created_at < ? OR (created_at = ? AND id < ?))');
        binds.push(c.ca, c.ca, c.id);
      }
      const wSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const rows = (await db.prepare(
        `SELECT id, admin_id, actor_type, service_token_id, source_file_private_key, source_hash, status, total_rows, error_count, revision, expires_at, created_at
         FROM import_batches ${wSql} ORDER BY created_at DESC, id DESC LIMIT ?`
      ).bind(...binds, lim + 1).all<BatchRow>()).results;

      const hasMore = rows.length > lim;
      const slice = hasMore ? rows.slice(0, lim) : rows;
      const items = await Promise.all(slice.map(hydrateBatch));
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last
        ? await encodeCursor(cursorSecret, 'imp-list', { v: 1, ca: last.created_at, id: last.id, f: actorKey })
        : null;
      return { items, nextCursor };
    },

    async uploadImport({ csvBytes, principal, requestId }) {
      if (principal.kind !== 'HUMAN_ADMIN') throw new AppError('AUTH_REQUIRED');
      const rows = parseCsvV2(csvBytes);
      const batchId = ids.uuid();
      const sourceKey = `imports/csv/${batchId}.csv`;
      const sourceHash = await sha256Hex(csvBytes);
      await bucket.put(sourceKey, csvBytes, { httpMetadata: { contentType: 'text/csv' } });
      return insertBatchAndRows({ batchId, principal, sourceKey, sourceHash, rows, requestId });
    },

    async createBulkImport({ rows, idempotencyKey, principal, requestId }) {
      const scope = idempotencyScope(principal);
      const rawJson = new TextEncoder().encode(JSON.stringify(rows));
      const fingerprint = await sha256Hex(rawJson);

      const existing = await db.prepare(
        'SELECT request_fingerprint, result_id FROM command_receipts WHERE scope=? AND idempotency_key=?'
      ).bind(scope, idempotencyKey).first<{ request_fingerprint: string; result_id: string }>();

      if (existing) {
        if (existing.request_fingerprint !== fingerprint) throw new AppError('IDEMPOTENCY_PAYLOAD_CONFLICT');
        const batch = assertBatchAccess(await loadBatch(existing.result_id), principal);
        return hydrateBatch(batch);
      }

      const seenCodes = new Set<string>();
      const seenSlugs = new Set<string>();
      for (const r of rows) {
        assertSafeImportRow(r);
        if (seenCodes.has(r.projectCode) || seenSlugs.has(r.slug)) throw new AppError('CSV_DUPLICATE_ROW');
        seenCodes.add(r.projectCode);
        seenSlugs.add(r.slug);
      }

      const batchId = ids.uuid();
      const sourceKey = `imports/bulk/${batchId}.json`;
      await bucket.put(sourceKey, rawJson, { httpMetadata: { contentType: 'application/json' } });

      try {
        return await insertBatchAndRows({
          batchId,
          principal,
          sourceKey,
          sourceHash: fingerprint,
          rows,
          requestId,
          extraAssertions: [{
            key: 'idem-free',
            sql: 'NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope=? AND idempotency_key=?)',
            binds: [scope, idempotencyKey],
            onFail: 'IDEMPOTENCY_PAYLOAD_CONFLICT'
          }],
          extraStatements: [
            db.prepare('INSERT INTO command_receipts(scope, idempotency_key, request_fingerprint, result_id, created_at) VALUES(?,?,?,?,?)')
              .bind(scope, idempotencyKey, fingerprint, batchId, clock.now())
          ]
        });
      } catch (err) {
        if (err instanceof AppError && err.code === 'IDEMPOTENCY_PAYLOAD_CONFLICT') {
          const raced = await db.prepare(
            'SELECT request_fingerprint, result_id FROM command_receipts WHERE scope=? AND idempotency_key=?'
          ).bind(scope, idempotencyKey).first<{ request_fingerprint: string; result_id: string }>();
          if (raced && raced.request_fingerprint === fingerprint) {
            const batch = assertBatchAccess(await loadBatch(raced.result_id), principal);
            return hydrateBatch(batch);
          }
        }
        throw err;
      }
    },

    async getImport({ id, principal }) {
      const batch = assertBatchAccess(await loadBatch(id), principal);
      return hydrateBatch(batch);
    },

    async getImportRows({ id, principal, limit = 50, cursor, state }) {
      assertBatchAccess(await loadBatch(id), principal);
      const lim = Math.min(Math.max(limit, 1), 100);
      const where = ['batch_id=?'];
      const binds: unknown[] = [id];
      if (state) {
        where.push('state=?');
        binds.push(state);
      }
      const stateFilter = state ?? '';
      if (cursor) {
        const c = await decodeCursor<{ v?: number; rn?: number; b?: string; s?: string }>(cursorSecret, 'imp-rows', cursor);
        if (
          c.v !== 1 ||
          typeof c.rn !== 'number' || !Number.isFinite(c.rn) ||
          c.b !== id || c.s !== stateFilter
        ) {
          throw new AppError('INVALID_CURSOR');
        }
        where.push('row_number > ?');
        binds.push(c.rn);
      }
      const rows = (await db.prepare(
        `SELECT id, row_number, normalized_document, validation_errors, state, created_project_id
         FROM import_rows WHERE ${where.join(' AND ')} ORDER BY row_number ASC LIMIT ?`
      ).bind(...binds, lim + 1).all<RowRecord>()).results;

      const hasMore = rows.length > lim;
      const slice = hasMore ? rows.slice(0, lim) : rows;
      const items: ImportRowDto[] = slice.map(r => {
        const doc = JSON.parse(r.normalized_document) as ImportRowInput;
        return {
          rowNumber: r.row_number,
          state: r.state,
          previewTitle: doc.title,
          errors: JSON.parse(r.validation_errors) as ImportValidationErrorDto[],
          remoteImagesPending: !UUID_REF.test(doc.coverRef) || doc.galleryRefs.some(g => !UUID_REF.test(g)),
          createdProjectId: r.created_project_id
        };
      });
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last
        ? await encodeCursor(cursorSecret, 'imp-rows', { v: 1, rn: last.row_number, b: id, s: stateFilter })
        : null;
      return { items, nextCursor };
    },

    async validateImport({ id, expectedRevision, principal, requestId }) {
      const batch = assertBatchAccess(await loadBatch(id), principal);
      if (batch.status !== 'UPLOADED' && batch.status !== 'VALIDATED' && batch.status !== 'INVALID') {
        throw new AppError('IMPORT_NOT_CONFIRMABLE');
      }
      const srcObj = await bucket.get(batch.source_file_private_key);
      if (!srcObj) throw new AppError('STORAGE_UNAVAILABLE');
      const srcBytes = new Uint8Array(await srcObj.arrayBuffer());
      if ((await sha256Hex(srcBytes)) !== batch.source_hash) throw new AppError('STORAGE_UNAVAILABLE');

      const rowRecords = (await db.prepare(
        'SELECT id, row_number, normalized_document FROM import_rows WHERE batch_id=? ORDER BY row_number ASC'
      ).bind(id).all<{ id: string; row_number: number; normalized_document: string }>()).results;

      let totalErrors = 0;
      const rowUpdates: SqlStatement[] = [];
      for (const rr of rowRecords) {
        const doc = JSON.parse(rr.normalized_document) as ImportRowInput;
        const errs: ImportValidationErrorDto[] = [];
        const dup = await db.prepare('SELECT 1 AS ok FROM projects WHERE slug=? OR project_code=?')
          .bind(doc.slug, doc.projectCode).first<{ ok: number }>();
        if (dup) errs.push({ row: rr.row_number, column: 'slug', code: 'DUPLICATE_PROJECT_SLUG', message: 'Mã hoặc slug đã tồn tại.' });

        await validateImageRef(doc.coverRef, rr.row_number, 'cover_ref', errs);
        for (const g of doc.galleryRefs) await validateImageRef(g, rr.row_number, 'gallery_refs', errs);
        if (errs.length > 0) totalErrors++;
        rowUpdates.push(db.prepare('UPDATE import_rows SET validation_errors=? WHERE id=?').bind(JSON.stringify(errs), rr.id));
      }

      const now = clock.now();
      const nextStatus = totalErrors > 0 ? 'INVALID' : 'VALIDATED';
      await runAtomic(db, requestId, {
        assertions: [revisionMatches('import_batches', id, expectedRevision)],
        statements: [
          ...rowUpdates,
          db.prepare('UPDATE import_batches SET status=?, error_count=?, validated_at=?, expires_at=?, revision=revision+1 WHERE id=?')
            .bind(nextStatus, totalErrors, now, now + PREVIEW_TTL_MS, id)
        ]
      });

      return hydrateBatch((await loadBatch(id))!);
    },

    async confirmImport({ id, expectedRevision, principal, requestId }) {
      const batch = assertBatchAccess(await loadBatch(id), principal);
      if (batch.status !== 'VALIDATED') throw new AppError('IMPORT_NOT_CONFIRMABLE');
      const now = clock.now();
      if (batch.expires_at !== null && now > batch.expires_at) throw new AppError('IMPORT_PREVIEW_EXPIRED');

      const rowRecords = (await db.prepare(
        'SELECT id, row_number, normalized_document FROM import_rows WHERE batch_id=? ORDER BY row_number ASC'
      ).bind(id).all<{ id: string; row_number: number; normalized_document: string }>()).results;

      const projectStatements: SqlStatement[] = [];
      const confirmAssertions: AtomicAssertion[] = [
        revisionMatches('import_batches', id, expectedRevision),
        { key: 'status-validated', sql: "EXISTS(SELECT 1 FROM import_batches WHERE id=? AND status='VALIDATED')", binds: [id], onFail: 'IMPORT_NOT_CONFIRMABLE' }
      ];

      for (const rr of rowRecords) {
        const doc = JSON.parse(rr.normalized_document) as ImportRowInput;
        const projId = ids.uuid();
        const bodyDoc = JSON.stringify({
          schemaVersion: 1,
          blocks: doc.bodyText ? [{ type: 'paragraph', text: doc.bodyText }] : []
        });
        const materialsDoc = doc.materialsText ? JSON.stringify({ schemaVersion: 1, blocks: [{ type: 'paragraph', text: doc.materialsText }] }) : null;

        confirmAssertions.push(
          { key: `slug-free:${rr.row_number}`, sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE slug=?)', binds: [doc.slug], onFail: 'DUPLICATE_PROJECT_SLUG' },
          { key: `code-free:${rr.row_number}`, sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE project_code=?)', binds: [doc.projectCode], onFail: 'DUPLICATE_PROJECT_CODE' }
        );

        const mediaInserts: SqlStatement[] = [];
        const remoteRefs: { url: string; usage: 'COVER' | 'GALLERY' | 'BEFORE' | 'AFTER'; sortOrder: number; alt: string }[] = [];
        const addMediaRef = (ref: string | null, usage: 'COVER' | 'GALLERY' | 'BEFORE' | 'AFTER', sortOrder: number, alt: string | null) => {
          if (!ref) return;
          const m = UUID_REF.exec(ref);
          if (m) {
            mediaInserts.push(
              db.prepare('INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt) VALUES(?,?,?,?,?,?)')
                .bind(ids.uuid(), projId, m[1]!, usage, sortOrder, alt ?? doc.title)
            );
          } else {
            remoteRefs.push({ url: ref, usage, sortOrder, alt: alt ?? doc.title });
          }
        };
        addMediaRef(doc.coverRef, 'COVER', 0, doc.coverAlt);
        doc.galleryRefs.forEach((g, idx) => addMediaRef(g, 'GALLERY', idx + 1, doc.galleryAlts[idx] ?? doc.title));
        addMediaRef(doc.beforeRef, 'BEFORE', 0, doc.beforeAlt);
        addMediaRef(doc.afterRef, 'AFTER', 0, doc.afterAlt);

        const importJobStmts: SqlStatement[] = remoteRefs.length > 0
          ? [
              db.prepare(
                "INSERT INTO background_jobs(id, job_type, aggregate_id, dedupe_key, payload_document, state, attempts, next_attempt_at, created_at) VALUES(?,'PROCESS_IMPORT_ROW',?,?,?,'PENDING',0,?,?)"
              ).bind(
                ids.uuid(),
                projId,
                `import-row:${id}:${rr.row_number}`,
                JSON.stringify({ projectId: projId, batchId: id, rowNumber: rr.row_number, refs: remoteRefs }),
                now,
                now
              )
            ]
          : [];

        projectStatements.push(
          db.prepare(
            `INSERT INTO projects(
               id, project_code, slug, title, category_id, location, area_m2, completion_year,
               condition_label, summary, body_document, climate_concept, materials_document,
               seo_title, seo_description, status, published_at, revision, created_at, updated_at
             ) VALUES(?,?,?,?,(SELECT id FROM project_categories WHERE code=?),?,?,?,?,?,?,?,?,?,?,'DRAFT',NULL,0,?,?)`
          ).bind(
            projId, doc.projectCode, doc.slug, doc.title, doc.category,
            doc.location ?? null, doc.areaM2 ?? null, doc.completionYear ?? null, doc.conditionLabel ?? null, doc.summary,
            bodyDoc, doc.climateConcept ?? null, materialsDoc, doc.seoTitle ?? null, doc.seoDescription ?? null, now, now
          ),
          ...doc.services.map(svc => db.prepare('INSERT INTO project_services(project_id, service_code) VALUES(?,?)').bind(projId, svc)),
          ...mediaInserts,
          ...importJobStmts,
          db.prepare("UPDATE import_rows SET state='SUCCEEDED', created_project_id=? WHERE id=?").bind(projId, rr.id)
        );
      }

      await runAtomic(db, requestId, {
        assertions: confirmAssertions,
        statements: [
          ...projectStatements,
          db.prepare("UPDATE import_batches SET status='COMPLETED', revision=revision+1 WHERE id=?").bind(id),
          buildAuditInsert(db, {
            adminId: principal.kind === 'HUMAN_ADMIN' ? principal.adminId : null,
            action: 'IMPORT_CONFIRMED',
            targetType: 'import_batch',
            targetId: id,
            requestId,
            summary: { fields: ['status', 'revision'], fromStatus: 'VALIDATED', toStatus: 'COMPLETED', count: rowRecords.length, revision: expectedRevision + 1 }
          }, ids, clock)
        ]
      });

      return hydrateBatch((await loadBatch(id))!);
    },

    async retryImportRows({ id, expectedRevision, rowNumbers, principal, requestId }) {
      const batch = assertBatchAccess(await loadBatch(id), principal);
      if (batch.status === 'UPLOADED' || batch.status === 'INVALID') {
        throw new AppError('IMPORT_NOT_CONFIRMABLE');
      }
      const placeholders = rowNumbers.map(() => '?').join(',');
      await runAtomic(db, requestId, {
        assertions: [revisionMatches('import_batches', id, expectedRevision)],
        statements: [
          ...(rowNumbers.length > 0
            ? [db.prepare(`UPDATE import_rows SET state='PENDING', validation_errors='[]' WHERE batch_id=? AND state='FAILED' AND row_number IN (${placeholders})`).bind(id, ...rowNumbers)]
            : []),
          db.prepare("UPDATE import_batches SET status='PROCESSING', revision=revision+1 WHERE id=?").bind(id)
        ]
      });
      return hydrateBatch((await loadBatch(id))!);
    }
  };
}
