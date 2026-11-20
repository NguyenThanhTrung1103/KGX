import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const APP_DIR = path.join(ROOT_DIR, 'kgx-app');
const ASSETS_DIR = path.join(__dirname, 'assets');
const SQLITE_PATH = path.join(APP_DIR, 'data', 'kgx_production.sqlite');
const SCHEMA_OUT = path.join(__dirname, 'schema.sql');

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

async function hashPasswordPbkdf2(plainPassword, saltHex) {
  const saltBytes = Buffer.from(saltHex, 'hex');
  const enc = new TextEncoder();
  const keyMaterial = await crypto.webcrypto.subtle.importKey(
    'raw',
    enc.encode(plainPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.webcrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const derivedHex = Buffer.from(bits).toString('hex');
  return `pbkdf2$100000$${saltHex}$${derivedHex}`;
}

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '0';
  if (typeof v === 'bigint') return v.toString();
  return `'${String(v).replace(/'/g, "''")}'`;
}

async function main() {
  console.log('[1/2] Syncing static assets into cloudflare-worker/assets...');
  if (fs.existsSync(ASSETS_DIR)) {
    fs.rmSync(ASSETS_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  copyDirRecursive(path.join(APP_DIR, 'public'), ASSETS_DIR);
  copyDirRecursive(path.join(APP_DIR, 'shared'), path.join(ASSETS_DIR, 'shared'));
  copyDirRecursive(path.join(APP_DIR, 'admin'), path.join(ASSETS_DIR, 'admin'));

  // Standalone Interactive Mockup v3.0 (/mockup)
  const mockupV2Path = path.join(
    ROOT_DIR,
    'kgx_interior_architecture_editorial_studio_redesign_v2.html'
  );
  if (fs.existsSync(mockupV2Path)) {
    fs.mkdirSync(path.join(ASSETS_DIR, 'mockup'), { recursive: true });
    fs.copyFileSync(mockupV2Path, path.join(ASSETS_DIR, 'mockup', 'index.html'));
  }

  // Original Baseline Mockup v1 (/mockup-v1) - read-only copy
  const mockupV1Path = path.join(
    ROOT_DIR,
    'kgx_interior_architecture_editorial_studio_redesign.html'
  );
  if (fs.existsSync(mockupV1Path)) {
    fs.mkdirSync(path.join(ASSETS_DIR, 'mockup-v1'), { recursive: true });
    fs.copyFileSync(mockupV1Path, path.join(ASSETS_DIR, 'mockup-v1', 'index.html'));
  }

  console.log('[2/2] Exporting SQLite production dataset to Cloudflare D1 schema.sql...');
  const db = new DatabaseSync(SQLITE_PATH, { readOnly: true });

  const staffPasswords = {
    'admin@khonggianxanh.com': { pw: 'Kgx@Admin2026!', salt: 'a101b202c303d404e505f606a707b808' },
    'editor@khonggianxanh.com': { pw: 'Kgx@Editor2026!', salt: 'b101c202d303e404f505a606b707c808' },
    'sales@khonggianxanh.com': { pw: 'Kgx@Sales2026!', salt: 'c101d202e303f404a505b606c707d808' },
    'viewer@khonggianxanh.com': { pw: 'Kgx@Viewer2026!', salt: 'd101e202f303a404b505c606d707e808' },
  };
  const pbkdf2Map = {};
  for (const [email, cfg] of Object.entries(staffPasswords)) {
    pbkdf2Map[email] = await hashPasswordPbkdf2(cfg.pw, cfg.salt);
  }

  const lines = [
    '-- Auto-generated Cloudflare D1 Schema & Seed for KHÔNG GIAN XANH (KGX)',
    'DROP TABLE IF EXISTS media_blobs;',
    'DROP TABLE IF EXISTS audit_logs;',
    'DROP TABLE IF EXISTS pages;',
    'DROP TABLE IF EXISTS testimonials;',
    'DROP TABLE IF EXISTS appointments;',
    'DROP TABLE IF EXISTS lead_activities;',
    'DROP TABLE IF EXISTS leads;',
    'DROP TABLE IF EXISTS estimator_price_versions;',
    'DROP TABLE IF EXISTS estimator_configurations;',
    'DROP TABLE IF EXISTS services;',
    'DROP TABLE IF EXISTS project_images;',
    'DROP TABLE IF EXISTS projects;',
    'DROP TABLE IF EXISTS media;',
    'DROP TABLE IF EXISTS sessions;',
    'DROP TABLE IF EXISTS users;',
    'DROP TABLE IF EXISTS roles;',
    '',
    `CREATE TABLE roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE CHECK(code IN ('SUPER_ADMIN','CONTENT_EDITOR','SALES_CONSULTANT','VIEWER')),
      name TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );`,
    `CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 1200,
      height INTEGER NOT NULL DEFAULT 800,
      alt_text TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'cong-trinh',
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE media_blobs (
      name TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('biet-thu','nha-pho','can-ho','penthouse','thuong-mai')),
      location TEXT NOT NULL,
      area_m2 INTEGER NOT NULL,
      completion_year INTEGER NOT NULL,
      completion_status TEXT NOT NULL DEFAULT 'Đã bàn giao',
      summary TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      design_concept TEXT NOT NULL DEFAULT '',
      materials TEXT NOT NULL DEFAULT '',
      floor_plan_url TEXT NOT NULL DEFAULT '',
      floor_plan_public INTEGER NOT NULL DEFAULT 1,
      thumbnail_url TEXT NOT NULL,
      before_image_url TEXT NOT NULL DEFAULT '',
      after_image_url TEXT NOT NULL DEFAULT '',
      construction_progress_json TEXT NOT NULL DEFAULT '[]',
      meta_title TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
      featured INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`,
    `CREATE TABLE project_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_role TEXT NOT NULL DEFAULT 'GALLERY' CHECK(image_role IN ('GALLERY','BEFORE','AFTER','FLOORPLAN')),
      sort_order INTEGER NOT NULL DEFAULT 0
    );`,
    `CREATE TABLE services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      numeral_code TEXT NOT NULL DEFAULT '01',
      short_summary TEXT NOT NULL,
      description TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      process_json TEXT NOT NULL DEFAULT '[]',
      deliverables_json TEXT NOT NULL DEFAULT '[]',
      cover_image_url TEXT NOT NULL,
      gallery_json TEXT NOT NULL DEFAULT '[]',
      related_category TEXT NOT NULL DEFAULT 'all',
      display_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED')),
      updated_at TEXT NOT NULL
    );`,
    `CREATE TABLE estimator_configurations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      config_key TEXT NOT NULL UNIQUE,
      active_version_id INTEGER,
      updated_at TEXT NOT NULL
    );`,
    `CREATE TABLE estimator_price_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      config_id INTEGER NOT NULL REFERENCES estimator_configurations(id) ON DELETE CASCADE,
      version_code TEXT NOT NULL UNIQUE,
      base_fee_vnd INTEGER NOT NULL DEFAULT 0,
      base_design_per_m2 INTEGER NOT NULL,
      base_build_per_m2 INTEGER NOT NULL,
      type_multipliers_json TEXT NOT NULL,
      style_multipliers_json TEXT NOT NULL,
      material_grades_json TEXT NOT NULL,
      scope_options_json TEXT NOT NULL,
      turnkey_discount_pct INTEGER NOT NULL DEFAULT 100,
      effective_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      project_location TEXT NOT NULL DEFAULT '',
      project_type TEXT NOT NULL DEFAULT '',
      service_interest TEXT NOT NULL DEFAULT '',
      estimated_budget_vnd INTEGER NOT NULL DEFAULT 0,
      price_version_id INTEGER REFERENCES estimator_price_versions(id) ON DELETE SET NULL,
      estimator_inputs_json TEXT,
      message TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'CONTACT_FORM',
      status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New','Contacted','Qualified','Quotation Sent','Negotiating','Won','Lost')),
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      internal_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`,
    `CREATE TABLE lead_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT 'Hệ thống Website',
      action_type TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      office_location TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      preferred_slot TEXT NOT NULL DEFAULT '09:30 - 11:00',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Confirmed','Completed','Cancelled')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      project_label TEXT NOT NULL,
      quote TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED'))
    );`,
    `CREATE TABLE pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      meta_title TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED')),
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );`,
    `CREATE TABLE audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_email TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      created_at TEXT NOT NULL
    );`,
    'CREATE INDEX idx_projects_status_cat ON projects(status, category);',
    'CREATE INDEX idx_projects_slug ON projects(slug);',
    'CREATE INDEX idx_leads_status_created ON leads(status, created_at DESC);',
    'CREATE INDEX idx_sessions_expires ON sessions(expires_at);',
    'CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);',
    '',
  ];

  const tablesInOrder = [
    'roles',
    'users',
    'media',
    'projects',
    'project_images',
    'services',
    'estimator_configurations',
    'estimator_price_versions',
    'leads',
    'lead_activities',
    'appointments',
    'testimonials',
    'pages',
    'audit_logs',
  ];

  for (const table of tablesInOrder) {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id ASC`).all();
    if (!rows.length) continue;
    lines.push(`-- Data for ${table} (${rows.length} rows)`);
    for (const row of rows) {
      const copy = { ...row };
      if (table === 'users') {
        const emailKey = String(copy.email || '').toLowerCase();
        if (pbkdf2Map[emailKey]) {
          copy.password_hash = pbkdf2Map[emailKey];
        } else {
          copy.password_hash = await hashPasswordPbkdf2(
            'Kgx@Staff2026!',
            crypto.randomBytes(16).toString('hex')
          );
        }
      }
      const cols = Object.keys(copy);
      const vals = cols.map((c) => sqlVal(copy[c]));
      lines.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')});`);
    }
    lines.push('');
  }

  db.close();
  fs.writeFileSync(SCHEMA_OUT, lines.join('\n'), 'utf8');
  console.log(`Done! Exported ${SCHEMA_OUT} (${fs.statSync(SCHEMA_OUT).size.toLocaleString()} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
