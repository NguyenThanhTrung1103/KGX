// WP-04 Admin Homepage Service (TDD §C.1, §C.2, §D.3, §E.1, CR-BW-05, CR-BW-06).
// Updates homepage_sections atomically with homepage_media_refs, homepage_project_refs,
// expectedRevision conflict check, media READY verification, and HOMEPAGE_SECTION_UPDATED audit.
import { AppError, type SafeErrorCode } from '../domain/errors.ts';
import type { Clock, IdGenerator, SqlDatabase, SqlStatement } from '../ports/index.ts';

export type HomepageSectionKey = 'hero' | 'services' | 'about' | 'factory' | 'contact';

export interface AtomicAssertion {
  key: string;
  sql: string;
  binds: unknown[];
  onFail: SafeErrorCode;
}

export interface AtomicBatchPlan {
  assertions: AtomicAssertion[];
  statements: SqlStatement[];
}

export type RunAtomicFn = (db: SqlDatabase, operationId: string, plan: AtomicBatchPlan) => Promise<void>;
export type RevisionMatchesFn = (
  table: 'projects' | 'media_assets' | 'homepage_sections' | 'leads' | 'import_batches',
  id: string,
  expectedRevision: number
) => AtomicAssertion;

export interface AdminAuditEntry {
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  requestId: string;
  summary: {
    fields?: string[];
    fromStatus?: string;
    toStatus?: string;
    revision?: number;
    count?: number;
    reason?: string;
  };
}

export type BuildAuditInsertFn = (
  db: SqlDatabase,
  entry: AdminAuditEntry,
  ids: IdGenerator,
  clock: Clock
) => SqlStatement;

export interface AdminHomepageDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
  runAtomic: RunAtomicFn;
  revisionMatches: RevisionMatchesFn;
  buildAuditInsert: BuildAuditInsertFn;
}

export interface HomepageSectionDto {
  key: HomepageSectionKey;
  revision: number;
  content: Record<string, unknown>;
}

export interface AdminHomepageService {
  getSection(sectionKey: HomepageSectionKey): Promise<HomepageSectionDto>;
  updateSection(params: {
    sectionKey: HomepageSectionKey;
    expectedRevision: number;
    content: Record<string, unknown>;
    adminId: string;
    requestId: string;
  }): Promise<HomepageSectionDto>;
}

const SECTION_KEYS = new Set<HomepageSectionKey>(['hero', 'services', 'about', 'factory', 'contact']);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function extractHomepageRefs(
  sectionKey: HomepageSectionKey,
  content: Record<string, unknown>
): { mediaRefs: { mediaId: string; slotPath: string }[]; projectRefs: { projectId: string; slotPath: string }[] } {
  const mediaRefs: { mediaId: string; slotPath: string }[] = [];
  const projectRefs: { projectId: string; slotPath: string }[] = [];

  if (sectionKey === 'hero') {
    if (!Array.isArray(content.featuredProjectIds) || !Array.isArray(content.pillars)) {
      throw new AppError('VALIDATION_FAILED');
    }
    content.featuredProjectIds.forEach((id, i) => {
      if (typeof id === 'string') projectRefs.push({ projectId: id, slotPath: `featuredProjectIds:${i}` });
    });
    if (Array.isArray(content.slides)) {
      content.slides.forEach((s, i) => {
        if (isObj(s) && typeof s.mediaId === 'string') {
          mediaRefs.push({ mediaId: s.mediaId, slotPath: `slides:${i}` });
        }
      });
    }
    return { mediaRefs, projectRefs };
  }

  if (sectionKey === 'services') {
    if (!Array.isArray(content.items)) throw new AppError('VALIDATION_FAILED');
    content.items.forEach((item, i) => {
      if (isObj(item) && typeof item.mediaId === 'string') {
        mediaRefs.push({ mediaId: item.mediaId, slotPath: `items:${i}` });
      }
    });
    return { mediaRefs, projectRefs };
  }

  if (sectionKey === 'about') {
    if (!Array.isArray(content.philosophies) || !Array.isArray(content.testimonials)) {
      throw new AppError('VALIDATION_FAILED');
    }
    content.philosophies.forEach((p, i) => {
      if (isObj(p) && typeof p.mediaId === 'string') {
        mediaRefs.push({ mediaId: p.mediaId, slotPath: `philosophies:${i}` });
      }
    });
    content.testimonials.forEach((t, i) => {
      if (isObj(t) && typeof t.mediaId === 'string') {
        mediaRefs.push({ mediaId: t.mediaId, slotPath: `testimonials:${i}` });
      }
    });
    return { mediaRefs, projectRefs };
  }

  if (sectionKey === 'factory') {
    if (!Array.isArray(content.specifications) || !('beforeMediaId' in content) || !('afterMediaId' in content)) {
      throw new AppError('VALIDATION_FAILED');
    }
    if (typeof content.beforeMediaId === 'string') {
      mediaRefs.push({ mediaId: content.beforeMediaId, slotPath: 'beforeMediaId' });
    }
    if (typeof content.afterMediaId === 'string') {
      mediaRefs.push({ mediaId: content.afterMediaId, slotPath: 'afterMediaId' });
    }
    return { mediaRefs, projectRefs };
  }

  if (sectionKey === 'contact') {
    if (typeof content.hotline !== 'string' || !Array.isArray(content.offices) || typeof content.privacyNotice !== 'string') {
      throw new AppError('VALIDATION_FAILED');
    }
    return { mediaRefs, projectRefs };
  }

  throw new AppError('VALIDATION_FAILED');
}

export function buildHomepageUpdateBatch(
  deps: Pick<AdminHomepageDeps, 'db' | 'clock' | 'ids' | 'revisionMatches' | 'buildAuditInsert'>,
  params: {
    sectionKey: HomepageSectionKey;
    expectedRevision: number;
    content: Record<string, unknown>;
    adminId: string;
    requestId: string;
    excludeProjectId?: string;
  }
): { assertions: AtomicAssertion[]; statements: SqlStatement[]; nextRevision: number } {
  const { db, clock, ids, revisionMatches, buildAuditInsert } = deps;
  const { sectionKey, expectedRevision, content, adminId, requestId } = params;
  const { mediaRefs, projectRefs } = extractHomepageRefs(sectionKey, content);

  if (params.excludeProjectId && projectRefs.some(r => r.projectId === params.excludeProjectId)) {
    throw new AppError('HOMEPAGE_REFERENCE_CONFLICT');
  }

  const assertions: AtomicAssertion[] = [
    revisionMatches('homepage_sections', sectionKey, expectedRevision)
  ];

  for (const mediaId of new Set(mediaRefs.map(r => r.mediaId))) {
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

  for (const projectId of new Set(projectRefs.map(r => r.projectId))) {
    assertions.push({
      key: `project-published:${projectId}`,
      sql: "EXISTS(SELECT 1 FROM projects WHERE id=? AND status='PUBLISHED')",
      binds: [projectId],
      onFail: 'VALIDATION_FAILED'
    });
  }

  const now = clock.now();
  const nextRevision = expectedRevision + 1;
  const statements: SqlStatement[] = [
    db.prepare('UPDATE homepage_sections SET content_document=?, revision=revision+1, updated_at=? WHERE section_key=?')
      .bind(JSON.stringify(content), now, sectionKey),
    db.prepare('DELETE FROM homepage_media_refs WHERE section_key=?').bind(sectionKey),
    ...mediaRefs.map(r =>
      db.prepare('INSERT INTO homepage_media_refs(section_key, media_id, slot_path) VALUES(?,?,?)')
        .bind(sectionKey, r.mediaId, r.slotPath)
    ),
    db.prepare('DELETE FROM homepage_project_refs WHERE section_key=?').bind(sectionKey),
    ...projectRefs.map(r =>
      db.prepare('INSERT INTO homepage_project_refs(section_key, project_id, slot_path) VALUES(?,?,?)')
        .bind(sectionKey, r.projectId, r.slotPath)
    ),
    buildAuditInsert(db, {
      adminId,
      action: 'HOMEPAGE_SECTION_UPDATED',
      targetType: 'homepage_section',
      targetId: sectionKey,
      requestId,
      summary: { fields: ['content', 'revision'], revision: nextRevision }
    }, ids, clock)
  ];

  return { assertions, statements, nextRevision };
}

export function createAdminHomepageService(deps: AdminHomepageDeps): AdminHomepageService {
  const { db, runAtomic } = deps;

  return {
    async getSection(sectionKey: HomepageSectionKey): Promise<HomepageSectionDto> {
      if (!SECTION_KEYS.has(sectionKey)) throw new AppError('NOT_FOUND');
      const row = await db.prepare(
        'SELECT section_key, content_document, revision FROM homepage_sections WHERE section_key=?'
      ).bind(sectionKey).first<{ section_key: HomepageSectionKey; content_document: string; revision: number }>();

      if (!row) throw new AppError('NOT_FOUND');
      return {
        key: row.section_key,
        revision: row.revision,
        content: JSON.parse(row.content_document) as Record<string, unknown>
      };
    },

    async updateSection(params): Promise<HomepageSectionDto> {
      if (!SECTION_KEYS.has(params.sectionKey)) throw new AppError('NOT_FOUND');
      const existing = await db.prepare('SELECT 1 AS ok FROM homepage_sections WHERE section_key=?')
        .bind(params.sectionKey).first<{ ok: number }>();
      if (!existing) throw new AppError('NOT_FOUND');

      const { assertions, statements, nextRevision } = buildHomepageUpdateBatch(deps, params);
      await runAtomic(db, params.requestId, { assertions, statements });

      return {
        key: params.sectionKey,
        revision: nextRevision,
        content: params.content
      };
    }
  };
}
