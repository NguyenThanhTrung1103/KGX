-- Additive migration: Dynamic navigation menus & submenu editorial articles (Owner-approved extension)
CREATE TABLE IF NOT EXISTS site_menus (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES site_menus(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  target_url TEXT,
  summary TEXT NOT NULL DEFAULT '',
  article_body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0, 1)),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_menus_parent_sort ON site_menus(parent_id, sort_order ASC, title ASC);
