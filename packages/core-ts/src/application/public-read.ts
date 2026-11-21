// WP-04 Public Read Service (TDD §C.1, §C.2, §E.6, §E.9, OD-01=C).
// Strictly queries PUBLISHED projects & READY media; never returns storage keys or DRAFT records.
// Keyset cursors are HMAC-SHA256 signed and bound to sort keys + filter fingerprint + version.
import { AppError } from '../domain/errors.ts';
import type { SqlDatabase } from '../ports/index.ts';
import { constantTimeEqual, decodeUtf8, fromBase64Url, hmacSha256B64u, toBase64Url } from './auth-crypto.ts';

export interface PublicReadDeps {
  db: SqlDatabase;
  cursorSecret: string;
}

export interface CategoryDto {
  code: string;
  label: string;
}

export interface PublicMediaVariantDto {
  profile: string;
  url: string;
  width: number;
  height: number;
}

export interface PublicMediaDto {
  id: string;
  alt: string;
  width: number;
  height: number;
  variants: PublicMediaVariantDto[];
}

export interface ProjectCardDto {
  id: string;
  slug: string;
  projectCode: string;
  title: string;
  category: CategoryDto;
  summary: string;
  cover: PublicMediaDto;
  services: string[];
}

export interface HomepageDto {
  sections: { key: string; revision: number; content: unknown }[];
  featuredProjects: ProjectCardDto[];
  estimatorEnabled: false;
}

export interface PublicProjectDto {
  id: string;
  slug: string;
  projectCode: string;
  title: string;
  category: CategoryDto;
  location: string | null;
  areaM2: number | null;
  completionYear: number | null;
  conditionLabel: string | null;
  summary: string;
  body: unknown;
  climateConcept: string | null;
  materials: unknown | null;
  seoTitle: string | null;
  seoDescription: string | null;
  media: { usage: string; sortOrder: number; asset: PublicMediaDto }[];
  related: ProjectCardDto[];
  services: string[];
}

export interface PublicReadService {
  listCategories(): Promise<{ items: CategoryDto[]; nextCursor: null }>;
  getHomepage(): Promise<HomepageDto>;
  listPublicProjects(params: {
    limit?: number;
    cursor?: string;
    category?: string;
    service?: string;
  }): Promise<{ items: ProjectCardDto[]; nextCursor: string | null }>;
  getPublicProjectBySlug(slug: string): Promise<PublicProjectDto>;
}

const PROFILE_ORDER: Record<string, number> = { w480: 0, w960: 1, w1600: 2, w2400: 3 };
const USAGE_ORDER: Record<string, number> = { COVER: 0, GALLERY: 1, BEFORE: 2, AFTER: 3 };

interface CursorPayload {
  v: 1;
  pa: number;
  id: string;
  f: string;
}

async function encodeCursor(secret: string, payload: CursorPayload): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256B64u(secret, `cursor:${body}`);
  return `${body}.${sig}`;
}

async function decodeCursor(secret: string, cursor: string, expectedFilter: string): Promise<CursorPayload> {
  const dot = cursor.indexOf('.');
  if (dot <= 0 || dot !== cursor.lastIndexOf('.')) throw new AppError('INVALID_CURSOR');
  const body = cursor.slice(0, dot);
  const sig = cursor.slice(dot + 1);
  const expectedSig = await hmacSha256B64u(secret, `cursor:${body}`);
  if (!constantTimeEqual(sig, expectedSig)) throw new AppError('INVALID_CURSOR');

  let parsed: Partial<CursorPayload>;
  try {
    parsed = JSON.parse(decodeUtf8(fromBase64Url(body))) as Partial<CursorPayload>;
  } catch {
    throw new AppError('INVALID_CURSOR');
  }
  if (
    parsed.v !== 1 ||
    typeof parsed.pa !== 'number' || !Number.isFinite(parsed.pa) ||
    typeof parsed.id !== 'string' || !parsed.id ||
    parsed.f !== expectedFilter
  ) {
    throw new AppError('INVALID_CURSOR');
  }
  return parsed as CursorPayload;
}

interface ProjectRow {
  id: string;
  slug: string;
  project_code: string;
  title: string;
  summary: string;
  published_at: number;
  category_code: string;
  category_label: string;
}

export function createPublicReadService(deps: PublicReadDeps): PublicReadService {
  const { db, cursorSecret } = deps;

  async function loadMediaVariants(mediaIds: string[]): Promise<Map<string, PublicMediaVariantDto[]>> {
    const map = new Map<string, PublicMediaVariantDto[]>();
    if (mediaIds.length === 0) return map;
    const placeholders = mediaIds.map(() => '?').join(',');
    const rows = (await db.prepare(
      `SELECT media_id, profile, width, height FROM media_variants WHERE media_id IN (${placeholders})`
    ).bind(...mediaIds).all<{ media_id: string; profile: string; width: number; height: number }>()).results;

    for (const r of rows) {
      const list = map.get(r.media_id) ?? [];
      list.push({
        profile: r.profile,
        url: `/media/${r.media_id}/${r.profile}`,
        width: r.width,
        height: r.height
      });
      map.set(r.media_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (PROFILE_ORDER[a.profile] ?? 9) - (PROFILE_ORDER[b.profile] ?? 9));
    }
    return map;
  }

  async function loadServicesByProject(projectIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (projectIds.length === 0) return map;
    const placeholders = projectIds.map(() => '?').join(',');
    const rows = (await db.prepare(
      `SELECT project_id, service_code FROM project_services WHERE project_id IN (${placeholders}) ORDER BY service_code ASC`
    ).bind(...projectIds).all<{ project_id: string; service_code: string }>()).results;

    for (const r of rows) {
      const list = map.get(r.project_id) ?? [];
      list.push(r.service_code);
      map.set(r.project_id, list);
    }
    return map;
  }

  async function hydrateProjectCards(rows: ProjectRow[]): Promise<ProjectCardDto[]> {
    if (rows.length === 0) return [];
    const ids = rows.map(r => r.id);
    const placeholders = ids.map(() => '?').join(',');

    const covers = (await db.prepare(
      `SELECT pm.project_id, pm.media_id, pm.contextual_alt, m.width, m.height ` +
      `FROM project_media pm JOIN media_assets m ON m.id = pm.media_id ` +
      `WHERE pm.project_id IN (${placeholders}) AND pm.usage = 'COVER' AND m.status = 'READY'`
    ).bind(...ids).all<{
      project_id: string;
      media_id: string;
      contextual_alt: string;
      width: number;
      height: number;
    }>()).results;

    const coverByProject = new Map(covers.map(c => [c.project_id, c]));
    const [variantsByMedia, servicesByProject] = await Promise.all([
      loadMediaVariants([...new Set(covers.map(c => c.media_id))]),
      loadServicesByProject(ids)
    ]);

    const cards: ProjectCardDto[] = [];
    for (const r of rows) {
      const c = coverByProject.get(r.id);
      if (!c) continue;
      cards.push({
        id: r.id,
        slug: r.slug,
        projectCode: r.project_code,
        title: r.title,
        category: { code: r.category_code, label: r.category_label },
        summary: r.summary,
        cover: {
          id: c.media_id,
          alt: c.contextual_alt,
          width: c.width,
          height: c.height,
          variants: variantsByMedia.get(c.media_id) ?? []
        },
        services: servicesByProject.get(r.id) ?? []
      });
    }
    return cards;
  }

  return {
    async listCategories() {
      const rows = (await db.prepare(
        'SELECT code, label FROM project_categories ORDER BY sort_order ASC, code ASC'
      ).all<CategoryDto>()).results;
      return { items: rows, nextCursor: null };
    },

    async getHomepage(): Promise<HomepageDto> {
      const secRows = (await db.prepare(
        'SELECT section_key, revision, content_document FROM homepage_sections ORDER BY section_key ASC'
      ).all<{ section_key: string; revision: number; content_document: string }>()).results;

      const sections = secRows.map(s => ({
        key: s.section_key,
        revision: s.revision,
        content: JSON.parse(s.content_document) as unknown
      }));

      const featuredRows = (await db.prepare(
        'SELECT p.id, p.slug, p.project_code, p.title, p.summary, p.published_at, ' +
        'c.code AS category_code, c.label AS category_label ' +
        'FROM homepage_project_refs r ' +
        'JOIN projects p ON p.id = r.project_id ' +
        'JOIN project_categories c ON c.id = p.category_id ' +
        "WHERE p.status = 'PUBLISHED' " +
        'ORDER BY r.slot_path ASC LIMIT 10'
      ).all<ProjectRow>()).results;

      const featuredProjects = await hydrateProjectCards(featuredRows);
      return { sections, featuredProjects, estimatorEnabled: false };
    },

    async listPublicProjects({ limit = 20, cursor, category, service }) {
      const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
      const filterFingerprint = `${category ?? ''}|${service ?? ''}`;
      const decoded = cursor ? await decodeCursor(cursorSecret, cursor, filterFingerprint) : null;

      const where: string[] = ["p.status = 'PUBLISHED'"];
      const binds: unknown[] = [];

      if (category) {
        where.push('c.code = ?');
        binds.push(category);
      }
      if (service) {
        where.push('EXISTS (SELECT 1 FROM project_services ps WHERE ps.project_id = p.id AND ps.service_code = ?)');
        binds.push(service);
      }
      if (decoded) {
        where.push('(p.published_at < ? OR (p.published_at = ? AND p.id < ?))');
        binds.push(decoded.pa, decoded.pa, decoded.id);
      }

      const sql =
        'SELECT p.id, p.slug, p.project_code, p.title, p.summary, p.published_at, ' +
        'c.code AS category_code, c.label AS category_label ' +
        'FROM projects p JOIN project_categories c ON c.id = p.category_id ' +
        `WHERE ${where.join(' AND ')} ` +
        'ORDER BY p.published_at DESC, p.id DESC LIMIT ?';
      binds.push(safeLimit + 1);

      const rows = (await db.prepare(sql).bind(...binds).all<ProjectRow>()).results;
      const hasMore = rows.length > safeLimit;
      const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;
      const items = await hydrateProjectCards(pageRows);

      let nextCursor: string | null = null;
      if (hasMore && pageRows.length > 0) {
        const last = pageRows[pageRows.length - 1]!;
        nextCursor = await encodeCursor(cursorSecret, {
          v: 1,
          pa: last.published_at,
          id: last.id,
          f: filterFingerprint
        });
      }
      return { items, nextCursor };
    },

    async getPublicProjectBySlug(slug: string): Promise<PublicProjectDto> {
      const row = await db.prepare(
        'SELECT p.id, p.slug, p.project_code, p.title, p.location, p.area_m2, p.completion_year, ' +
        'p.condition_label, p.summary, p.body_document, p.climate_concept, p.materials_document, ' +
        'p.seo_title, p.seo_description, p.category_id, c.code AS category_code, c.label AS category_label ' +
        'FROM projects p JOIN project_categories c ON c.id = p.category_id ' +
        "WHERE p.slug = ? AND p.status = 'PUBLISHED'"
      ).bind(slug).first<{
        id: string;
        slug: string;
        project_code: string;
        title: string;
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
        category_id: string;
        category_code: string;
        category_label: string;
      }>();

      if (!row) throw new AppError('NOT_FOUND');

      const mediaRows = (await db.prepare(
        'SELECT pm.usage, pm.sort_order, pm.media_id, pm.contextual_alt, m.width, m.height ' +
        'FROM project_media pm JOIN media_assets m ON m.id = pm.media_id ' +
        "WHERE pm.project_id = ? AND m.status = 'READY' " +
        'ORDER BY pm.sort_order ASC'
      ).bind(row.id).all<{
        usage: string;
        sort_order: number;
        media_id: string;
        contextual_alt: string;
        width: number;
        height: number;
      }>()).results;

      // WP-04 comparator invariant: hide BEFORE/AFTER if either side is missing.
      const hasBefore = mediaRows.some(m => m.usage === 'BEFORE');
      const hasAfter = mediaRows.some(m => m.usage === 'AFTER');
      const filteredMedia = mediaRows
        .filter(m => (m.usage !== 'BEFORE' && m.usage !== 'AFTER') || (hasBefore && hasAfter))
        .sort((a, b) => (USAGE_ORDER[a.usage] ?? 9) - (USAGE_ORDER[b.usage] ?? 9) || a.sort_order - b.sort_order);

      const relatedRows = (await db.prepare(
        'SELECT p.id, p.slug, p.project_code, p.title, p.summary, p.published_at, ' +
        'c.code AS category_code, c.label AS category_label ' +
        'FROM projects p JOIN project_categories c ON c.id = p.category_id ' +
        "WHERE p.status = 'PUBLISHED' AND p.category_id = ? AND p.id != ? " +
        'ORDER BY p.published_at DESC, p.id DESC LIMIT 6'
      ).bind(row.category_id, row.id).all<ProjectRow>()).results;

      const [variantsByMedia, servicesByProject, related] = await Promise.all([
        loadMediaVariants([...new Set(filteredMedia.map(m => m.media_id))]),
        loadServicesByProject([row.id]),
        hydrateProjectCards(relatedRows)
      ]);

      return {
        id: row.id,
        slug: row.slug,
        projectCode: row.project_code,
        title: row.title,
        category: { code: row.category_code, label: row.category_label },
        location: row.location,
        areaM2: row.area_m2,
        completionYear: row.completion_year,
        conditionLabel: row.condition_label,
        summary: row.summary,
        body: JSON.parse(row.body_document) as unknown,
        climateConcept: row.climate_concept,
        materials: row.materials_document ? (JSON.parse(row.materials_document) as unknown) : null,
        seoTitle: row.seo_title,
        seoDescription: row.seo_description,
        media: filteredMedia.map(m => ({
          usage: m.usage,
          sortOrder: m.sort_order,
          asset: {
            id: m.media_id,
            alt: m.contextual_alt,
            width: m.width,
            height: m.height,
            variants: variantsByMedia.get(m.media_id) ?? []
          }
        })),
        related,
        services: servicesByProject.get(row.id) ?? []
      };
    }
  };
}
