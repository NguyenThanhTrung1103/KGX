// WP-04 Admin Projects Service (TDD §C.1, §C.2, §D.3, DDD DR-P01..09, CR-BW-04).
// Implements listAdminProjects, createProject, getAdminProject, updateProject,
// publishProject (DR-P02), unpublishProject (HOMEPAGE_REFERENCE_CONFLICT), and previewProject data.
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, SqlDatabase, SqlStatement } from '../ports/index.ts';
import { constantTimeEqual, decodeUtf8, fromBase64Url, hmacSha256B64u, sha256Hex, toBase64Url } from './auth-crypto.ts';
import {
  buildHomepageUpdateBatch,
  type AtomicAssertion,
  type BuildAuditInsertFn,
  type RevisionMatchesFn,
  type RunAtomicFn
} from './admin-homepage.ts';

export interface MediaPlacementInput {
  mediaId: string;
  usage: 'COVER' | 'GALLERY' | 'BEFORE' | 'AFTER';
  sortOrder: number;
  alt: string;
}

export interface ProjectInputDto {
  title: string;
  slug: string;
  projectCode: string;
  category: string | null;
  location?: string | null;
  areaM2?: number | null;
  completionYear?: number | null;
  conditionLabel?: string | null;
  summary: string;
  body?: unknown;
  climateConcept?: string | null;
  materials?: unknown | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  media: MediaPlacementInput[];
  services?: string[];
}

export interface AdminProjectDto {
  id: string;
  revision: number;
  status: 'DRAFT' | 'PUBLISHED';
  publishedAt: string | null;
  updatedAt: string;
  content: ProjectInputDto;
}

export interface ProjectPreviewData {
  project: AdminProjectDto;
  categoryLabel: string | null;
}

export interface AdminProjectsDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
  cursorSecret: string;
  runAtomic: RunAtomicFn;
  revisionMatches: RevisionMatchesFn;
  buildAuditInsert: BuildAuditInsertFn;
}

export interface AdminProjectsService {
  listProjects(params: {
    limit?: number;
    cursor?: string;
    status?: 'DRAFT' | 'PUBLISHED';
    q?: string;
  }): Promise<{ items: AdminProjectDto[]; nextCursor: string | null }>;
  createProject(params: {
    content: ProjectInputDto;
    idempotencyKey: string;
    adminId: string;
    requestId: string;
  }): Promise<AdminProjectDto>;
  getProject(id: string): Promise<AdminProjectDto>;
  updateProject(params: {
    id: string;
    expectedRevision: number;
    content: ProjectInputDto;
    acknowledgeUrlChange?: boolean;
    adminId: string;
    requestId: string;
  }): Promise<AdminProjectDto>;
  publishProject(params: {
    id: string;
    expectedRevision: number;
    adminId: string;
    requestId: string;
  }): Promise<AdminProjectDto>;
  unpublishProject(params: {
    id: string;
    expectedRevision: number;
    homepageUpdates?: {
      sectionKey: 'hero';
      expectedRevision: number;
      content: Record<string, unknown>;
    }[];
    adminId: string;
    requestId: string;
  }): Promise<AdminProjectDto>;
  getProjectForPreview(id: string): Promise<ProjectPreviewData>;
}

const CREATE_SCOPE = 'admin:create-project';
const SINGLETON_USAGES = new Set(['COVER', 'BEFORE', 'AFTER']);

interface AdminCursorPayload {
  v: 1;
  ua: number;
  id: string;
  f: string;
}

async function encodeCursor(secret: string, payload: AdminCursorPayload): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256B64u(secret, `admin-proj:${body}`);
  return `${body}.${sig}`;
}

async function decodeCursor(secret: string, cursor: string, expectedFilter: string): Promise<AdminCursorPayload> {
  const dot = cursor.indexOf('.');
  if (dot <= 0 || dot !== cursor.lastIndexOf('.')) throw new AppError('INVALID_CURSOR');
  const body = cursor.slice(0, dot);
  const sig = cursor.slice(dot + 1);
  const expectedSig = await hmacSha256B64u(secret, `admin-proj:${body}`);
  if (!constantTimeEqual(sig, expectedSig)) throw new AppError('INVALID_CURSOR');
  let parsed: Partial<AdminCursorPayload>;
  try {
    parsed = JSON.parse(decodeUtf8(fromBase64Url(body))) as Partial<AdminCursorPayload>;
  } catch {
    throw new AppError('INVALID_CURSOR');
  }
  if (
    parsed.v !== 1 ||
    typeof parsed.ua !== 'number' || !Number.isFinite(parsed.ua) ||
    typeof parsed.id !== 'string' || !parsed.id ||
    parsed.f !== expectedFilter
  ) {
    throw new AppError('INVALID_CURSOR');
  }
  return parsed as AdminCursorPayload;
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, ch => `\\${ch}`);
}

function validateMediaPlacements(media: MediaPlacementInput[]): void {
  const seenSlots = new Set<string>();
  const seenSingleton = new Set<string>();
  for (const m of media) {
    const slotKey = `${m.usage}:${m.sortOrder}`;
    if (seenSlots.has(slotKey)) throw new AppError('VALIDATION_FAILED');
    seenSlots.add(slotKey);
    if (SINGLETON_USAGES.has(m.usage)) {
      if (seenSingleton.has(m.usage)) throw new AppError('VALIDATION_FAILED');
      seenSingleton.add(m.usage);
    }
  }
}

function assertPublishRequirements(content: ProjectInputDto): void {
  const hasCategory = typeof content.category === 'string' && content.category.length > 0;
  const hasTitle = content.title.trim().length > 0;
  const hasSummary = content.summary.trim().length > 0;
  const hasService = Array.isArray(content.services) && content.services.length >= 1;
  const hasCover = content.media.some(m => m.usage === 'COVER');
  const hasGallery = content.media.some(m => m.usage === 'GALLERY');
  if (!hasCategory || !hasTitle || !hasSummary || !hasService || !hasCover || !hasGallery) {
    throw new AppError('PUBLICATION_REQUIREMENTS_NOT_MET');
  }
}

function addMediaAndCategoryAssertions(assertions: AtomicAssertion[], content: ProjectInputDto): void {
  if (content.category) {
    assertions.push({
      key: `cat:${content.category}`,
      sql: 'EXISTS(SELECT 1 FROM project_categories WHERE code=?)',
      binds: [content.category],
      onFail: 'VALIDATION_FAILED'
    });
  }
  for (const mediaId of new Set(content.media.map(m => m.mediaId))) {
    assertions.push({
      key: `media-exists:${mediaId}`,
      sql: 'EXISTS(SELECT 1 FROM media_assets WHERE id=?)',
      binds: [mediaId],
      onFail: 'MEDIA_REFERENCE_INVALID'
    });
    assertions.push({
      key: `media-ready:${mediaId}`,
      sql: "EXISTS(SELECT 1 FROM media_assets WHERE id=? AND status='READY')",
      binds: [mediaId],
      onFail: 'MEDIA_NOT_READY'
    });
  }
}

interface ProjectRow {
  id: string;
  project_code: string;
  slug: string;
  title: string;
  category_code: string | null;
  category_label: string | null;
  location: string | null;
  area_m2: number | null;
  completion_year: number | null;
  condition_label: string | null;
  summary: string;
  body_document: string;
  climate_concept: string | null;
  materials_document: string | null;
  seo_title: string | null;
  seo_description: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  published_at: number | null;
  revision: number;
  updated_at: number;
}

export function createAdminProjectsService(deps: AdminProjectsDeps): AdminProjectsService {
  const { db, clock, ids, cursorSecret, runAtomic, revisionMatches, buildAuditInsert } = deps;

  async function hydrateProjects(rows: ProjectRow[]): Promise<AdminProjectDto[]> {
    if (rows.length === 0) return [];
    const projectIds = rows.map(r => r.id);
    const placeholders = projectIds.map(() => '?').join(',');

    const [svcRes, mediaRes] = await Promise.all([
      db.prepare(`SELECT project_id, service_code FROM project_services WHERE project_id IN (${placeholders})`)
        .bind(...projectIds).all<{ project_id: string; service_code: string }>(),
      db.prepare(`SELECT project_id, media_id, usage, sort_order, contextual_alt FROM project_media WHERE project_id IN (${placeholders}) ORDER BY sort_order ASC`)
        .bind(...projectIds).all<{ project_id: string; media_id: string; usage: MediaPlacementInput['usage']; sort_order: number; contextual_alt: string }>()
    ]);

    const svcMap = new Map<string, string[]>();
    for (const s of svcRes.results) {
      const list = svcMap.get(s.project_id) ?? [];
      list.push(s.service_code);
      svcMap.set(s.project_id, list);
    }

    const mediaMap = new Map<string, MediaPlacementInput[]>();
    for (const m of mediaRes.results) {
      const list = mediaMap.get(m.project_id) ?? [];
      list.push({ mediaId: m.media_id, usage: m.usage, sortOrder: m.sort_order, alt: m.contextual_alt });
      mediaMap.set(m.project_id, list);
    }

    return rows.map(r => ({
      id: r.id,
      revision: r.revision,
      status: r.status,
      publishedAt: r.published_at !== null ? new Date(r.published_at).toISOString() : null,
      updatedAt: new Date(r.updated_at).toISOString(),
      content: {
        title: r.title,
        slug: r.slug,
        projectCode: r.project_code,
        category: r.category_code,
        location: r.location,
        areaM2: r.area_m2,
        completionYear: r.completion_year,
        conditionLabel: r.condition_label,
        summary: r.summary,
        body: JSON.parse(r.body_document) as unknown,
        climateConcept: r.climate_concept,
        materials: r.materials_document ? JSON.parse(r.materials_document) as unknown : null,
        seoTitle: r.seo_title,
        seoDescription: r.seo_description,
        media: mediaMap.get(r.id) ?? [],
        ...((svcMap.get(r.id) ?? []).length > 0 ? { services: svcMap.get(r.id)! } : {})
      }
    }));
  }

  async function loadProjectRow(id: string): Promise<ProjectRow | null> {
    return db.prepare(
      `SELECT p.id, p.project_code, p.slug, p.title, c.code AS category_code, c.label AS category_label,
              p.location, p.area_m2, p.completion_year, p.condition_label, p.summary, p.body_document,
              p.climate_concept, p.materials_document, p.seo_title, p.seo_description,
              p.status, p.published_at, p.revision, p.updated_at
       FROM projects p LEFT JOIN project_categories c ON c.id = p.category_id
       WHERE p.id = ?`
    ).bind(id).first<ProjectRow>();
  }

  return {
    async listProjects(params) {
      const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
      const status = params.status ?? '';
      const q = (params.q ?? '').trim();
      const filterKey = `s=${status}|q=${q}`;

      const where: string[] = [];
      const binds: unknown[] = [];

      if (status) {
        where.push('p.status = ?');
        binds.push(status);
      }
      if (q) {
        const pattern = `%${escapeLike(q.toLowerCase())}%`;
        where.push("(LOWER(p.title) LIKE ? ESCAPE '\\' OR LOWER(p.project_code) LIKE ? ESCAPE '\\' OR LOWER(p.slug) LIKE ? ESCAPE '\\')");
        binds.push(pattern, pattern, pattern);
      }
      if (params.cursor) {
        const cur = await decodeCursor(cursorSecret, params.cursor, filterKey);
        where.push('(p.updated_at < ? OR (p.updated_at = ? AND p.id < ?))');
        binds.push(cur.ua, cur.ua, cur.id);
      }

      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const rows = (await db.prepare(
        `SELECT p.id, p.project_code, p.slug, p.title, c.code AS category_code, c.label AS category_label,
                p.location, p.area_m2, p.completion_year, p.condition_label, p.summary, p.body_document,
                p.climate_concept, p.materials_document, p.seo_title, p.seo_description,
                p.status, p.published_at, p.revision, p.updated_at
         FROM projects p LEFT JOIN project_categories c ON c.id = p.category_id
         ${whereSql}
         ORDER BY p.updated_at DESC, p.id DESC
         LIMIT ?`
      ).bind(...binds, limit + 1).all<ProjectRow>()).results;

      const hasMore = rows.length > limit;
      const slice = hasMore ? rows.slice(0, limit) : rows;
      const items = await hydrateProjects(slice);
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last
        ? await encodeCursor(cursorSecret, { v: 1, ua: last.updated_at, id: last.id, f: filterKey })
        : null;

      return { items, nextCursor };
    },

    async createProject({ content, idempotencyKey, requestId }) {
      validateMediaPlacements(content.media);
      const fingerprint = await sha256Hex(JSON.stringify(content));

      const existingReceipt = await db.prepare(
        'SELECT request_fingerprint, result_id FROM command_receipts WHERE scope=? AND idempotency_key=?'
      ).bind(CREATE_SCOPE, idempotencyKey).first<{ request_fingerprint: string; result_id: string }>();

      if (existingReceipt) {
        if (existingReceipt.request_fingerprint !== fingerprint) {
          throw new AppError('IDEMPOTENCY_PAYLOAD_CONFLICT');
        }
        const row = await loadProjectRow(existingReceipt.result_id);
        if (!row) throw new AppError('NOT_FOUND');
        return (await hydrateProjects([row]))[0]!;
      }

      const id = ids.uuid();
      const now = clock.now();
      const bodyDoc = JSON.stringify(content.body ?? { schemaVersion: 1, blocks: [] });
      const materialsDoc = content.materials !== undefined && content.materials !== null ? JSON.stringify(content.materials) : null;
      const services = content.services ?? [];

      const assertions: AtomicAssertion[] = [
        {
          key: 'idem-free',
          sql: 'NOT EXISTS(SELECT 1 FROM command_receipts WHERE scope=? AND idempotency_key=?)',
          binds: [CREATE_SCOPE, idempotencyKey],
          onFail: 'IDEMPOTENCY_PAYLOAD_CONFLICT'
        },
        {
          key: 'slug-unique',
          sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE slug=?)',
          binds: [content.slug],
          onFail: 'DUPLICATE_PROJECT_SLUG'
        },
        {
          key: 'code-unique',
          sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE project_code=?)',
          binds: [content.projectCode],
          onFail: 'DUPLICATE_PROJECT_CODE'
        }
      ];
      addMediaAndCategoryAssertions(assertions, content);

      const statements: SqlStatement[] = [
        db.prepare(
          `INSERT INTO projects(
             id, project_code, slug, title, category_id, location, area_m2, completion_year,
             condition_label, summary, body_document, climate_concept, materials_document,
             seo_title, seo_description, status, published_at, revision, created_at, updated_at
           ) VALUES(?,?,?,?,(SELECT id FROM project_categories WHERE code=?),?,?,?,?,?,?,?,?,?,?,'DRAFT',NULL,0,?,?)`
        ).bind(
          id, content.projectCode, content.slug, content.title, content.category,
          content.location ?? null, content.areaM2 ?? null, content.completionYear ?? null,
          content.conditionLabel ?? null, content.summary, bodyDoc, content.climateConcept ?? null,
          materialsDoc, content.seoTitle ?? null, content.seoDescription ?? null, now, now
        ),
        ...services.map(svc => db.prepare('INSERT INTO project_services(project_id, service_code) VALUES(?,?)').bind(id, svc)),
        ...content.media.map(m =>
          db.prepare('INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt) VALUES(?,?,?,?,?,?)')
            .bind(ids.uuid(), id, m.mediaId, m.usage, m.sortOrder, m.alt)
        ),
        db.prepare('INSERT INTO command_receipts(scope, idempotency_key, request_fingerprint, result_id, created_at) VALUES(?,?,?,?,?)')
          .bind(CREATE_SCOPE, idempotencyKey, fingerprint, id, now)
      ];

      try {
        await runAtomic(db, requestId, { assertions, statements });
      } catch (err) {
        if (err instanceof AppError && err.code === 'IDEMPOTENCY_PAYLOAD_CONFLICT') {
          const raced = await db.prepare(
            'SELECT request_fingerprint, result_id FROM command_receipts WHERE scope=? AND idempotency_key=?'
          ).bind(CREATE_SCOPE, idempotencyKey).first<{ request_fingerprint: string; result_id: string }>();
          if (raced && raced.request_fingerprint === fingerprint) {
            const existingRow = await loadProjectRow(raced.result_id);
            if (existingRow) return (await hydrateProjects([existingRow]))[0]!;
          }
        }
        throw err;
      }
      const row = await loadProjectRow(id);
      return (await hydrateProjects([row!]))[0]!;
    },

    async getProject(id) {
      const row = await loadProjectRow(id);
      if (!row) throw new AppError('NOT_FOUND');
      return (await hydrateProjects([row]))[0]!;
    },

    async updateProject({ id, expectedRevision, content, acknowledgeUrlChange, adminId, requestId }) {
      validateMediaPlacements(content.media);
      const existing = await loadProjectRow(id);
      if (!existing) throw new AppError('NOT_FOUND');

      const slugChanged = content.slug !== existing.slug;
      if (existing.status === 'PUBLISHED') {
        if (slugChanged && !acknowledgeUrlChange) {
          throw new AppError('URL_CHANGE_ACK_REQUIRED');
        }
        assertPublishRequirements(content);
      }

      const now = clock.now();
      const bodyDoc = JSON.stringify(content.body ?? { schemaVersion: 1, blocks: [] });
      const materialsDoc = content.materials !== undefined && content.materials !== null ? JSON.stringify(content.materials) : null;
      const services = content.services ?? [];

      const assertions: AtomicAssertion[] = [
        revisionMatches('projects', id, expectedRevision),
        {
          key: 'slug-unique',
          sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE slug=? AND id!=?)',
          binds: [content.slug, id],
          onFail: 'DUPLICATE_PROJECT_SLUG'
        },
        {
          key: 'code-unique',
          sql: 'NOT EXISTS(SELECT 1 FROM projects WHERE project_code=? AND id!=?)',
          binds: [content.projectCode, id],
          onFail: 'DUPLICATE_PROJECT_CODE'
        }
      ];
      addMediaAndCategoryAssertions(assertions, content);

      const statements: SqlStatement[] = [
        db.prepare(
          `UPDATE projects SET
             project_code=?, slug=?, title=?, category_id=(SELECT id FROM project_categories WHERE code=?),
             location=?, area_m2=?, completion_year=?, condition_label=?, summary=?, body_document=?,
             climate_concept=?, materials_document=?, seo_title=?, seo_description=?,
             revision=revision+1, updated_at=?
           WHERE id=?`
        ).bind(
          content.projectCode, content.slug, content.title, content.category,
          content.location ?? null, content.areaM2 ?? null, content.completionYear ?? null,
          content.conditionLabel ?? null, content.summary, bodyDoc, content.climateConcept ?? null,
          materialsDoc, content.seoTitle ?? null, content.seoDescription ?? null, now, id
        ),
        db.prepare('DELETE FROM project_services WHERE project_id=?').bind(id),
        ...services.map(svc => db.prepare('INSERT INTO project_services(project_id, service_code) VALUES(?,?)').bind(id, svc)),
        db.prepare('DELETE FROM project_media WHERE project_id=?').bind(id),
        ...content.media.map(m =>
          db.prepare('INSERT INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt) VALUES(?,?,?,?,?,?)')
            .bind(ids.uuid(), id, m.mediaId, m.usage, m.sortOrder, m.alt)
        )
      ];

      if (slugChanged) {
        statements.push(buildAuditInsert(db, {
          adminId,
          action: 'PROJECT_SLUG_CHANGED',
          targetType: 'project',
          targetId: id,
          requestId,
          summary: { fields: ['slug', 'revision'], revision: expectedRevision + 1 }
        }, ids, clock));
      }

      await runAtomic(db, requestId, { assertions, statements });
      const row = await loadProjectRow(id);
      return (await hydrateProjects([row!]))[0]!;
    },

    async publishProject({ id, expectedRevision, adminId, requestId }) {
      const existingRow = await loadProjectRow(id);
      if (!existingRow) throw new AppError('NOT_FOUND');
      const hydrated = (await hydrateProjects([existingRow]))[0]!;
      assertPublishRequirements(hydrated.content);

      const now = clock.now();
      const assertions: AtomicAssertion[] = [
        revisionMatches('projects', id, expectedRevision)
      ];
      for (const mediaId of new Set(hydrated.content.media.map(m => m.mediaId))) {
        assertions.push({
          key: `media-ready:${mediaId}`,
          sql: "EXISTS(SELECT 1 FROM media_assets WHERE id=? AND status='READY')",
          binds: [mediaId],
          onFail: 'MEDIA_NOT_READY'
        });
      }

      const statements: SqlStatement[] = [
        db.prepare(
          "UPDATE projects SET status='PUBLISHED', published_at=COALESCE(published_at, ?), revision=revision+1, updated_at=? WHERE id=?"
        ).bind(now, now, id),
        buildAuditInsert(db, {
          adminId,
          action: 'PROJECT_PUBLISHED',
          targetType: 'project',
          targetId: id,
          requestId,
          summary: { fields: ['status', 'revision'], fromStatus: existingRow.status, toStatus: 'PUBLISHED', revision: expectedRevision + 1 }
        }, ids, clock)
      ];

      await runAtomic(db, requestId, { assertions, statements });
      const row = await loadProjectRow(id);
      return (await hydrateProjects([row!]))[0]!;
    },

    async unpublishProject({ id, expectedRevision, homepageUpdates, adminId, requestId }) {
      const existingRow = await loadProjectRow(id);
      if (!existingRow) throw new AppError('NOT_FOUND');

      const assertions: AtomicAssertion[] = [
        revisionMatches('projects', id, expectedRevision)
      ];
      const statements: SqlStatement[] = [];

      if (homepageUpdates && homepageUpdates.length > 0) {
        const upd = homepageUpdates[0]!;
        const hpBatch = buildHomepageUpdateBatch(deps, {
          sectionKey: upd.sectionKey,
          expectedRevision: upd.expectedRevision,
          content: upd.content,
          adminId,
          requestId,
          excludeProjectId: id
        });
        assertions.push(...hpBatch.assertions);
        statements.push(...hpBatch.statements);
      } else {
        assertions.push({
          key: 'no-homepage-ref',
          sql: 'NOT EXISTS(SELECT 1 FROM homepage_project_refs WHERE project_id=?)',
          binds: [id],
          onFail: 'HOMEPAGE_REFERENCE_CONFLICT'
        });
      }

      const now = clock.now();
      statements.push(
        db.prepare("UPDATE projects SET status='DRAFT', revision=revision+1, updated_at=? WHERE id=?").bind(now, id),
        buildAuditInsert(db, {
          adminId,
          action: 'PROJECT_UNPUBLISHED',
          targetType: 'project',
          targetId: id,
          requestId,
          summary: { fields: ['status', 'revision'], fromStatus: existingRow.status, toStatus: 'DRAFT', revision: expectedRevision + 1 }
        }, ids, clock)
      );

      await runAtomic(db, requestId, { assertions, statements });
      const row = await loadProjectRow(id);
      return (await hydrateProjects([row!]))[0]!;
    },

    async getProjectForPreview(id) {
      const row = await loadProjectRow(id);
      if (!row) throw new AppError('NOT_FOUND');
      const project = (await hydrateProjects([row]))[0]!;
      return { project, categoryLabel: row.category_label };
    }
  };
}
