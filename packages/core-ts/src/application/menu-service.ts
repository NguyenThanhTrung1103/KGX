// Dynamic Navigation Menus & Submenu Editorial Articles Service (Owner-approved extension).
import { AppError } from '../domain/errors.ts';
import type { Clock, IdGenerator, SqlDatabase } from '../ports/index.ts';

export interface SiteMenuItemDto {
  id: string;
  parentId: string | null;
  slug: string;
  title: string;
  targetUrl: string | null;
  summary: string;
  articleBody: string;
  sortOrder: number;
  visible: boolean;
  updatedAt: number;
}

export interface SiteMenuGroupDto extends SiteMenuItemDto {
  children: SiteMenuItemDto[];
}

export interface SiteMenuDetailDto {
  item: SiteMenuItemDto;
  parent: SiteMenuItemDto | null;
  siblings: SiteMenuItemDto[];
}

export interface SiteMenuWriteInput {
  parentId?: string | null;
  slug?: string;
  title: string;
  targetUrl?: string | null;
  summary?: string;
  articleBody?: string;
  sortOrder?: number;
  visible?: boolean;
}

export interface MenuServiceDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
}

export interface MenuService {
  ensureSchema(): Promise<void>;
  listTree(includeHidden?: boolean): Promise<SiteMenuGroupDto[]>;
  getBySlug(slug: string): Promise<SiteMenuDetailDto | null>;
  createMenu(input: SiteMenuWriteInput): Promise<SiteMenuItemDto>;
  updateMenu(id: string, input: SiteMenuWriteInput): Promise<SiteMenuItemDto>;
  deleteMenu(id: string): Promise<{ deleted: true }>;
}

interface MenuRow {
  id: string;
  parent_id: string | null;
  slug: string;
  title: string;
  target_url: string | null;
  summary: string;
  article_body: string;
  sort_order: number;
  visible: number;
  updated_at: number;
}

function toDto(r: MenuRow): SiteMenuItemDto {
  return {
    id: r.id,
    parentId: r.parent_id,
    slug: r.slug,
    title: r.title,
    targetUrl: r.target_url,
    summary: r.summary,
    articleBody: r.article_body,
    sortOrder: r.sort_order,
    visible: r.visible === 1,
    updatedAt: r.updated_at
  };
}

function slugifyMenu(raw: string): string {
  const s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || 'muc-menu';
}

function sanitizeTargetUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) throw new AppError('VALIDATION_FAILED');
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new AppError('VALIDATION_FAILED');
    return u.toString();
  } catch {
    throw new AppError('VALIDATION_FAILED');
  }
}

export function createMenuService(deps: MenuServiceDeps): MenuService {
  const { db, clock, ids } = deps;

  async function ensureSchema(): Promise<void> {
    await db.batch([
      db.prepare(
        'CREATE TABLE IF NOT EXISTS site_menus (' +
        'id TEXT PRIMARY KEY, ' +
        'parent_id TEXT REFERENCES site_menus(id) ON DELETE CASCADE, ' +
        'slug TEXT NOT NULL UNIQUE, ' +
        'title TEXT NOT NULL, ' +
        'target_url TEXT, ' +
        "summary TEXT NOT NULL DEFAULT '', " +
        "article_body TEXT NOT NULL DEFAULT '', " +
        'sort_order INTEGER NOT NULL DEFAULT 0, ' +
        'visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0, 1)), ' +
        'updated_at INTEGER NOT NULL)'
      ),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_site_menus_parent_sort ON site_menus(parent_id, sort_order ASC, title ASC)')
    ]);
  }

  function validateInput(input: SiteMenuWriteInput): {
    parentId: string | null;
    slug: string;
    title: string;
    targetUrl: string | null;
    summary: string;
    articleBody: string;
    sortOrder: number;
    visible: number;
  } {
    const title = String(input.title ?? '').trim();
    if (!title || title.length > 140) throw new AppError('VALIDATION_FAILED');
    const slug = slugifyMenu(input.slug?.trim() || title);
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) throw new AppError('VALIDATION_FAILED');
    const parentId = typeof input.parentId === 'string' && input.parentId.trim() ? input.parentId.trim() : null;
    const targetUrl = sanitizeTargetUrl(input.targetUrl);
    const summary = String(input.summary ?? '').trim().slice(0, 600);
    const articleBody = String(input.articleBody ?? '').trim().slice(0, 20000);
    const sortOrder = Number.isFinite(Number(input.sortOrder)) ? Math.max(0, Math.min(999, Math.trunc(Number(input.sortOrder)))) : 0;
    const visible = input.visible === false ? 0 : 1;
    return { parentId, slug, title, targetUrl, summary, articleBody, sortOrder, visible };
  }

  return {
    ensureSchema,

    async listTree(includeHidden = false): Promise<SiteMenuGroupDto[]> {
      await ensureSchema();
      const where = includeHidden ? '' : 'WHERE visible = 1 ';
      const rows = (await db.prepare(
        `SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus ${where}ORDER BY sort_order ASC, title ASC`
      ).all<MenuRow>()).results;

      const items = rows.map(toDto);
      const childrenByParent = new Map<string, SiteMenuItemDto[]>();
      const groups: SiteMenuGroupDto[] = [];
      for (const item of items) {
        if (item.parentId) {
          const list = childrenByParent.get(item.parentId) ?? [];
          list.push(item);
          childrenByParent.set(item.parentId, list);
        } else {
          groups.push({ ...item, children: [] });
        }
      }
      for (const g of groups) {
        g.children = childrenByParent.get(g.id) ?? [];
      }
      return groups;
    },

    async getBySlug(slug: string): Promise<SiteMenuDetailDto | null> {
      await ensureSchema();
      const cleanSlug = String(slug ?? '').trim();
      if (!cleanSlug) return null;
      const row = await db.prepare(
        'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE slug = ? AND visible = 1'
      ).bind(cleanSlug).first<MenuRow>();
      if (!row) return null;

      const item = toDto(row);
      let parent: SiteMenuItemDto | null = null;
      let siblings: SiteMenuItemDto[] = [];
      if (item.parentId) {
        const pRow = await db.prepare(
          'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE id = ?'
        ).bind(item.parentId).first<MenuRow>();
        parent = pRow ? toDto(pRow) : null;
        const sibRows = (await db.prepare(
          'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE parent_id = ? AND visible = 1 ORDER BY sort_order ASC, title ASC'
        ).bind(item.parentId).all<MenuRow>()).results;
        siblings = sibRows.map(toDto);
      } else {
        const childRows = (await db.prepare(
          'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE parent_id = ? AND visible = 1 ORDER BY sort_order ASC, title ASC'
        ).bind(item.id).all<MenuRow>()).results;
        siblings = childRows.map(toDto);
      }
      return { item, parent, siblings };
    },

    async createMenu(input: SiteMenuWriteInput): Promise<SiteMenuItemDto> {
      await ensureSchema();
      const v = validateInput(input);
      if (v.parentId) {
        const parent = await db.prepare('SELECT id, parent_id FROM site_menus WHERE id = ?').bind(v.parentId).first<{ id: string; parent_id: string | null }>();
        if (!parent || parent.parent_id !== null) throw new AppError('VALIDATION_FAILED');
      }
      const dup = await db.prepare('SELECT id FROM site_menus WHERE slug = ?').bind(v.slug).first<{ id: string }>();
      if (dup) throw new AppError('DUPLICATE_PROJECT_SLUG');

      const id = ids.uuid();
      const now = clock.now();
      await db.prepare(
        'INSERT INTO site_menus(id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)'
      ).bind(id, v.parentId, v.slug, v.title, v.targetUrl, v.summary, v.articleBody, v.sortOrder, v.visible, now).run();

      const created = await db.prepare(
        'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE id = ?'
      ).bind(id).first<MenuRow>();
      return toDto(created!);
    },

    async updateMenu(id: string, input: SiteMenuWriteInput): Promise<SiteMenuItemDto> {
      await ensureSchema();
      const existing = await db.prepare('SELECT id FROM site_menus WHERE id = ?').bind(id).first<{ id: string }>();
      if (!existing) throw new AppError('NOT_FOUND');

      const v = validateInput(input);
      if (v.parentId === id) throw new AppError('VALIDATION_FAILED');
      if (v.parentId) {
        const parent = await db.prepare('SELECT id, parent_id FROM site_menus WHERE id = ?').bind(v.parentId).first<{ id: string; parent_id: string | null }>();
        if (!parent || parent.parent_id !== null) throw new AppError('VALIDATION_FAILED');
      }
      const dup = await db.prepare('SELECT id FROM site_menus WHERE slug = ? AND id != ?').bind(v.slug, id).first<{ id: string }>();
      if (dup) throw new AppError('DUPLICATE_PROJECT_SLUG');

      const now = clock.now();
      await db.prepare(
        'UPDATE site_menus SET parent_id=?, slug=?, title=?, target_url=?, summary=?, article_body=?, sort_order=?, visible=?, updated_at=? WHERE id=?'
      ).bind(v.parentId, v.slug, v.title, v.targetUrl, v.summary, v.articleBody, v.sortOrder, v.visible, now, id).run();

      const updated = await db.prepare(
        'SELECT id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at FROM site_menus WHERE id = ?'
      ).bind(id).first<MenuRow>();
      return toDto(updated!);
    },

    async deleteMenu(id: string): Promise<{ deleted: true }> {
      await ensureSchema();
      const existing = await db.prepare('SELECT id FROM site_menus WHERE id = ?').bind(id).first<{ id: string }>();
      if (!existing) throw new AppError('NOT_FOUND');
      await db.batch([
        db.prepare('DELETE FROM site_menus WHERE parent_id = ?').bind(id),
        db.prepare('DELETE FROM site_menus WHERE id = ?').bind(id)
      ]);
      return { deleted: true };
    }
  };
}
