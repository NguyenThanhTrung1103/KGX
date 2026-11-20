import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import type { EstimatorPriceVersionRecord } from './estimator.ts';

export function initDatabase(dbFilePath: string): DatabaseSync {
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbFilePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE CHECK(code IN ('SUPER_ADMIN','CONTENT_EDITOR','SALES_CONSULTANT','VIEWER')),
      name TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media (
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
    );

    CREATE TABLE IF NOT EXISTS projects (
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
    );

    CREATE TABLE IF NOT EXISTS project_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_role TEXT NOT NULL DEFAULT 'GALLERY' CHECK(image_role IN ('GALLERY','BEFORE','AFTER','FLOORPLAN')),
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS services (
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
    );

    CREATE TABLE IF NOT EXISTS estimator_configurations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      config_key TEXT NOT NULL UNIQUE,
      active_version_id INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS estimator_price_versions (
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
    );

    CREATE TABLE IF NOT EXISTS leads (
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
    );

    CREATE TABLE IF NOT EXISTS lead_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT 'Hệ thống Website',
      action_type TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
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
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      project_label TEXT NOT NULL,
      quote TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED'))
    );

    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      meta_title TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED')),
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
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
    );

    CREATE INDEX IF NOT EXISTS idx_projects_status_cat ON projects(status, category);
    CREATE INDEX IF NOT EXISTS idx_projects_slug ON projects(slug);
    CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
  `);

  const existingRoles = db.prepare(`SELECT COUNT(*) AS cnt FROM roles`).get() as { cnt: number };
  if (existingRoles.cnt === 0) {
    seedInitialData(db);
  }

  return db;
}

export function getActivePriceVersion(db: DatabaseSync): EstimatorPriceVersionRecord {
  const row = db
    .prepare(
      `SELECT pv.*
       FROM estimator_configurations cfg
       JOIN estimator_price_versions pv ON pv.id = cfg.active_version_id
       WHERE cfg.config_key = 'default'
       LIMIT 1`
    )
    .get() as Record<string, unknown> | undefined;

  const fallback =
    row ||
    (db
      .prepare(`SELECT * FROM estimator_price_versions ORDER BY id DESC LIMIT 1`)
      .get() as Record<string, unknown>);

  return mapPriceVersionRow(fallback);
}

export function mapPriceVersionRow(row: Record<string, unknown>): EstimatorPriceVersionRecord {
  return {
    id: Number(row.id),
    versionCode: String(row.version_code),
    baseFeeVnd: Number(row.base_fee_vnd),
    baseDesignPerM2: Number(row.base_design_per_m2),
    baseBuildPerM2: Number(row.base_build_per_m2),
    typeMultipliers: JSON.parse(String(row.type_multipliers_json)),
    styleMultipliers: JSON.parse(String(row.style_multipliers_json)),
    materialGrades: JSON.parse(String(row.material_grades_json)),
    scopeOptions: JSON.parse(String(row.scope_options_json)),
    turnkeyDiscountPct: Number(row.turnkey_discount_pct),
    effectiveDate: String(row.effective_date),
    notes: String(row.notes || ''),
  };
}

function makeFloorPlanSvgDataUri(code: string, area: string, rooms: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 540" fill="none">
    <rect width="900" height="540" fill="#F4F1EA"/>
    <rect x="28" y="28" width="844" height="484" stroke="#171715" stroke-width="2"/>
    <rect x="36" y="36" width="828" height="468" stroke="#D6D0C4" stroke-width="1"/>
    <line x1="60" y1="80" x2="840" y2="80" stroke="#171715" stroke-width="1"/>
    <text x="60" y="64" fill="#236130" font-family="'Be Vietnam Pro', sans-serif" font-size="14" font-weight="bold">BẢN VẼ MẶT BẰNG BỐ TRÍ CÔNG NĂNG — ${code}</text>
    <text x="840" y="64" text-anchor="end" fill="#565249" font-family="'Be Vietnam Pro', sans-serif" font-size="13">QUY MÔ: ${area}</text>
    <rect x="70" y="110" width="460" height="250" fill="#EAE5DA" stroke="#171715" stroke-width="2"/>
    <rect x="530" y="110" width="300" height="165" fill="#F4F1EA" stroke="#171715" stroke-width="2"/>
    <rect x="530" y="275" width="300" height="195" fill="#EAE5DA" stroke="#171715" stroke-width="2"/>
    <rect x="70" y="360" width="240" height="110" fill="#F4F1EA" stroke="#171715" stroke-width="1.5" stroke-dasharray="6 4"/>
    <rect x="310" y="360" width="220" height="110" fill="#F4F1EA" stroke="#171715" stroke-width="2"/>
    <path d="M260 360 A45 45 0 0 1 305 315" stroke="#236130" stroke-width="1.5"/>
    <path d="M530 215 A40 40 0 0 0 570 255" stroke="#236130" stroke-width="1.5"/>
    <text x="92" y="146" fill="#171715" font-family="'Be Vietnam Pro', sans-serif" font-size="13" font-weight="bold">01. KHÔNG GIAN KHÁCH &amp; THÔNG TẦNG</text>
    <text x="92" y="168" fill="#565249" font-family="'Be Vietnam Pro', sans-serif" font-size="11">Đón nắng sớm Đông Nam • Đối lưu tự nhiên</text>
    <text x="550" y="146" fill="#171715" font-family="'Be Vietnam Pro', sans-serif" font-size="13" font-weight="bold">02. BẾP ĐẢO &amp; BÀN ĂN GIA ĐÌNH</text>
    <text x="550" y="310" fill="#171715" font-family="'Be Vietnam Pro', sans-serif" font-size="13" font-weight="bold">03. PHÒNG NGỦ MASTER SUITE</text>
    <text x="92" y="405" fill="#236130" font-family="'Be Vietnam Pro', sans-serif" font-size="12" font-weight="bold">04. KHOẢNG XANH / HIÊN TĨNH</text>
    <text x="330" y="405" fill="#171715" font-family="'Be Vietnam Pro', sans-serif" font-size="12" font-weight="bold">05. SẢNH ĐỆM &amp; THANG</text>
    <text x="60" y="496" fill="#565249" font-family="'Be Vietnam Pro', sans-serif" font-size="11">CẤU HÌNH: ${rooms} • TỶ LỆ THAM KHẢO — KHÔNG GIAN XANH STUDIO</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function seedInitialData(db: DatabaseSync): void {
  const now = '2026-11-10T09:00:00.000Z';

  // 1. Roles
  const insertRole = db.prepare(
    `INSERT INTO roles (code, name, permissions_json) VALUES (?, ?, ?)`
  );
  insertRole.run(
    'SUPER_ADMIN',
    'Super Admin (Quản trị tối cao)',
    JSON.stringify(['*'])
  );
  insertRole.run(
    'CONTENT_EDITOR',
    'Content Editor (Biên tập nội dung)',
    JSON.stringify(['projects:write', 'media:write', 'services:write', 'content:write'])
  );
  insertRole.run(
    'SALES_CONSULTANT',
    'Sales / Consultant (Tư vấn khách hàng)',
    JSON.stringify(['leads:write', 'appointments:write', 'leads:export'])
  );
  insertRole.run(
    'VIEWER',
    'Viewer (Xem báo cáo)',
    JSON.stringify(['overview:read', 'projects:read', 'leads:read', 'audit:read'])
  );

  // 2. Users
  const insertUser = db.prepare(
    `INSERT INTO users (email, full_name, password_hash, role_id, is_active, created_at)
     VALUES (?, ?, ?, ?, 1, ?)`
  );
  insertUser.run(
    'admin@khonggianxanh.com',
    'KTS. Nguyễn Thành Trung',
    hashPassword('Kgx@Admin2026!'),
    1,
    now
  );
  insertUser.run(
    'editor@khonggianxanh.com',
    'Lê Minh Thư (Ban Biên tập)',
    hashPassword('Kgx@Editor2026!'),
    2,
    now
  );
  insertUser.run(
    'sales@khonggianxanh.com',
    'Trần Hoàng Khôi (Chuyên viên Tư vấn)',
    hashPassword('Kgx@Sales2026!'),
    3,
    now
  );
  insertUser.run(
    'viewer@khonggianxanh.com',
    'Phạm Thảo Vy (Ban Kiểm soát)',
    hashPassword('Kgx@Viewer2026!'),
    4,
    now
  );

  // 3. Media Library
  const mediaItems = [
    {
      filename: 'lvilla-thao-dien-hero.jpg',
      url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=82',
      alt: 'Không gian phòng khách biệt thự L’Villa Thảo Điền với nội thất gỗ Óc Chó tự nhiên',
      cat: 'cong-trinh',
      size: 384200,
    },
    {
      filename: 'lavida-vung-tau-completed.jpg',
      url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82',
      alt: 'Thực tế bàn giao nội thất Lavida Residences Vũng Tàu',
      cat: 'truoc-sau',
      size: 412500,
    },
    {
      filename: 'lavida-vung-tau-raw-site.jpg',
      url: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1400&q=80',
      alt: 'Hiện trạng khung bê tông thô và bản vẽ kỹ thuật trước khi hoàn thiện nội thất',
      cat: 'truoc-sau',
      size: 356800,
    },
    {
      filename: 'xuong-moc-kgx-2500m2.jpg',
      url: 'https://images.unsplash.com/photo-1581428982868-e410dd047a90?auto=format&fit=crop&w=1200&q=80',
      alt: 'Xưởng chế tác đồ gỗ nội thất Không Gian Xanh quy mô 2.500m²',
      cat: 'xuong-moc',
      size: 329400,
    },
    {
      filename: 'the-river-penthouse-sky.jpg',
      url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1300&q=82',
      alt: 'Không gian mở Penthouse ven sông Sài Gòn tại Thủ Thiêm',
      cat: 'cong-trinh',
      size: 371000,
    },
    {
      filename: 'an-maison-showroom-commercial.jpg',
      url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1300&q=82',
      alt: 'Không gian văn phòng sáng tạo và lounge tiếp khách thương mại An Maison',
      cat: 'cong-trinh',
      size: 342100,
    },
  ];
  const insertMedia = db.prepare(
    `INSERT INTO media (filename, url, mime_type, file_size, width, height, alt_text, category, uploaded_by, created_at)
     VALUES (?, ?, 'image/jpeg', ?, 1400, 933, ?, ?, 1, ?)`
  );
  for (const m of mediaItems) {
    insertMedia.run(m.filename, m.url, m.size, m.alt, m.cat, now);
  }

  // 4. Projects (7 PUBLISHED across all categories + 1 DRAFT for testing workflow)
  const projectsSeed = [
    {
      code: 'KGX—01',
      name: 'Lavida Residences — Biệt thự Song lập 3 Thế hệ',
      slug: 'lavida-residences-biet-thu-vung-tau',
      category: 'biet-thu',
      location: 'Đường 3/2, TP. Vũng Tàu',
      area: 360,
      year: 2025,
      completionStatus: 'Đã bàn giao',
      summary:
        'Mở rộng tối đa tầm nhìn ra dải sân vườn nhiệt đới chạy dọc hông nhà, kết hợp gỗ Óc Chó Bắc Mỹ sắc trầm và đá Travertine mộc.',
      description:
        'Công trình được thiết kế cho gia đình 3 thế hệ sinh sống thường xuyên tại phố biển Vũng Tàu. Kiến trúc sư Không Gian Xanh tái cấu trúc toàn bộ trục giao thông tầng trệt để liên thông phòng khách, bàn ăn 10 ghế và hiên trà ngoài trời, giúp gió biển đối lưu xuyên suốt công trình.',
      concept:
        'Kiến trúc Nhiệt đới Đương đại (Modern Tropical) đặt trọng tâm vào sự tĩnh tại: hạn chế vách ngăn cứng, sử dụng hệ lam gỗ chắn bức xạ hướng Tây và kịch bản chiếu sáng ấm 2700K–3000K CRI > 95.',
      materials:
        'Gỗ Óc Chó Bắc Mỹ tẩm sấy, Đá Travertine lỗ mộc tự nhiên, Vải bố Bỉ chống bám bẩn, Sơn Inchem 5 lớp mờ, Phụ kiện Blum chính hãng.',
      rooms: '01 Khách thông tầng • 04 Phòng ngủ Suite • Phòng thờ & Hiên trà',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1300&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1300&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1300&q=82',
      progress: [
        { phase: '01. Khảo sát hiện trạng & Đo kiểm vi khí hậu', date: '02/2025', state: 'done' },
        { phase: '02. Phê duyệt Concept 3D & Trình mẫu vật liệu thật', date: '03/2025', state: 'done' },
        { phase: '03. Gia công mộc tinh tại xưởng KGX 2.500m²', date: '05/2025', state: 'done' },
        { phase: '04. Lắp đặt hoàn thiện & Nghiệm thu bàn giao', date: '07/2025', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1300&q=82',
          caption: 'Mặt tiền biệt thự với hệ lam chắn nắng và khoảng lùi cây xanh nhiệt đới',
        },
        {
          url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1300&q=82',
          caption: 'Không gian phòng khách – bếp ăn liên thông sau khi bàn giao thực tế',
        },
        {
          url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1300&q=82',
          caption: 'Chi tiết hệ tủ gỗ Óc Chó âm tường chế tác tại xưởng KGX',
        },
      ],
      status: 'PUBLISHED',
      featured: 1,
    },
    {
      code: 'KGX—02',
      name: 'The River Sky Penthouse — Tĩnh lặng Giữa Tầng Không',
      slug: 'the-river-sky-penthouse-thu-thiem',
      category: 'penthouse',
      location: 'Thủ Thiêm, TP. Thủ Đức, TP.HCM',
      area: 295,
      year: 2025,
      completionStatus: 'Đã bàn giao',
      summary:
        'Penthouse thông tầng ôm trọn tầm nhìn sông Sài Gòn, sử dụng Veneer Sồi xông khói, đá thạch anh đối vân và hệ thang thép mảnh.',
      description:
        'Tháo dỡ toàn bộ vách ngăn chia nhỏ nguyên bản để mở ra tầm nhìn panorama 270 độ hướng sông Sài Gòn. Sảnh thang máy riêng được xử lý như một phòng trưng bày nghệ thuật tối giản dẫn vào không gian sinh hoạt chính.',
      concept:
        'Quiet Luxury — Sang trọng thầm lặng thông qua sự chuẩn xác của đường ghép mí đá – gỗ và hệ điều hòa âm trần khe tuyến tính giấu kín.',
      materials:
        'Veneer Sồi xông khói, Đá nung kết khổ lớn, Kính sọc trà khung nhôm Anodized, Da bò Ý tự nhiên, Chiếu sáng DALI thông minh.',
      rooms: 'Penthouse Duplex • 03 Phòng ngủ Master • Wine Lounge & Sky Terrace',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1300&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1300&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1300&q=82',
      progress: [
        { phase: '01. Khảo sát kết cấu sàn Duplex & Hồ sơ BQL tòa nhà', date: '04/2025', state: 'done' },
        { phase: '02. Thiết kế chi tiết M&E & Nội thất Bespoke', date: '05/2025', state: 'done' },
        { phase: '03. Sản xuất cấu kiện tại xưởng & Vận chuyển thang hàng', date: '07/2025', state: 'done' },
        { phase: '04. Bàn giao hoàn thiện & Cân chỉnh ánh sáng', date: '09/2025', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1300&q=82',
          caption: 'Tầm nhìn thoáng rộng kết nối đảo bếp đá tự nhiên và phòng khách',
        },
        {
          url: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1300&q=82',
          caption: 'Phòng ngủ Master với bảng màu trầm tĩnh giúp tái tạo năng lượng',
        },
      ],
      status: 'PUBLISHED',
      featured: 1,
    },
    {
      code: 'KGX—03',
      name: 'H’House — Khoảng Thở Giếng Trời Giữa Lòng Phố Thị',
      slug: 'h-house-nha-pho-xanh-phu-nhuan',
      category: 'nha-pho',
      location: 'Quận Phú Nhuận, TP.HCM',
      area: 260,
      year: 2024,
      completionStatus: 'Đã bàn giao',
      summary:
        'Giải bài toán nhà ống hẹp ngang bằng khoảng thông tầng lệch kết hợp vườn trong nhà, đưa gió tươi và nắng tự nhiên xuống tận tầng trệt.',
      description:
        'Trên khu đất 4,5×18m nằm trong hẻm yên tĩnh Phú Nhuận, đội ngũ KGX bố trí hai giếng trời so le kết hợp cầu thang rỗng bậc gỗ Tần Bì, tạo hiệu ứng ống khói nhiệt hút khí nóng lên mái và giữ nhiệt độ trong nhà luôn dịu mát.',
      concept:
        'Tropical Breathing Tube — Nhà phố tự thở thích ứng khí hậu nhiệt đới gió mùa Nam Bộ, giảm 40% thời gian phụ thuộc điều hòa ban ngày.',
      materials:
        'Gỗ Tần Bì tự nhiên, Gạch gốm nung thủ công, Đá mài Terrazzo hạt nhỏ, Bê tông trần mộc, Hệ lam thép sơn tĩnh điện.',
      rooms: '01 Trệt 03 Lầu • Giếng trời kép • 03 Phòng ngủ & Phòng đọc sách',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1200&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=82',
      progress: [
        { phase: '01. Xin phép xây dựng & Thiết kế kết cấu thông tầng', date: '03/2024', state: 'done' },
        { phase: '02. Thi công phần thô & Chống thấm giếng trời', date: '07/2024', state: 'done' },
        { phase: '03. Lắp đặt nội thất gỗ xưởng KGX & Cây xanh nội thất', date: '11/2024', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=82',
          caption: 'Ánh sáng tự nhiên đổ dọc khoảng thông tầng trung tâm H’House',
        },
      ],
      status: 'PUBLISHED',
      featured: 0,
    },
    {
      code: 'KGX—04',
      name: 'Ngọc Tước Heritage — Tinh Thần Đông Dương Đương Đại',
      slug: 'ngoc-tuoc-heritage-villa-vung-tau',
      category: 'biet-thu',
      location: 'Đồi Ngọc Tước, TP. Vũng Tàu',
      area: 450,
      year: 2025,
      completionStatus: 'Đã bàn giao',
      summary:
        'Tiết chế hoa văn rườm rà của Indochine truyền thống, tôn vinh tỷ lệ mảng khối thanh thoát, nan gỗ Gõ Đỏ thẳng tắp và nền đá mát lạnh.',
      description:
        'Tọa lạc trên triền đồi đón gió biển Bãi Sau, công trình là sự giao thoa giữa ký ức kiến trúc Đông Dương và tiện nghi sống hiện đại. Toàn bộ cửa lá sách gỗ và mây mắt cáo tự nhiên được nghệ nhân xưởng KGX gia công tỉ mỉ từng mộng ghép.',
      concept:
        'Contemporary Indochine — Chắt lọc chất cảm bản địa (gỗ quý, mây đan, đồng thau, gạch bông mờ) trong một bố cục tối giản, thoáng đạt.',
      materials:
        'Gỗ Gõ Đỏ tự nhiên, Mây mắt cáo dệt thủ công, Gạch bông men mờ đặt riêng, Đá cẩm thạch đen tia chớp, Phụ kiện đồng xước.',
      rooms: 'Biệt thự đơn lập • Hồ bơi muối khoáng • 05 Phòng ngủ & Phòng trà',
      floorPlanPublic: 0,
      thumb:
        'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1300&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1300&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1300&q=82',
      progress: [
        { phase: '01. Thiết kế kiến trúc & Cảnh quan hồ bơi', date: '01/2025', state: 'done' },
        { phase: '02. Chế tác hệ cửa lá sách & Đồ rời gỗ Gõ Đỏ', date: '06/2025', state: 'done' },
        { phase: '03. Hoàn thiện bàn giao toàn khu', date: '10/2025', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1300&q=82',
          caption: 'Sảnh sinh hoạt chính mang đậm chiều sâu vật liệu Đông Dương đương đại',
        },
      ],
      status: 'PUBLISHED',
      featured: 1,
    },
    {
      code: 'KGX—05',
      name: 'QA’Home — Tổ Ấm Sống Chậm Wabi Sabi Bên Biển',
      slug: 'qa-home-can-ho-wabi-sabi-vung-tau',
      category: 'can-ho',
      location: 'Vũng Tàu Centre Point, TP. Vũng Tàu',
      area: 118,
      year: 2025,
      completionStatus: 'Đã bàn giao',
      summary:
        'Căn hộ nghỉ dưỡng cuối tuần hoàn thiện bằng vữa đất sét thủ công, đường bo cong mềm mại ở trần và hệ nội thất gỗ Sồi thấp sàn.',
      description:
        'Được thiết kế như nơi trú ẩn bình yên mỗi dịp cuối tuần cho gia đình trẻ từ TP.HCM về biển, căn hộ loại bỏ mọi chi tiết bóng bẩy công nghiệp để nhường chỗ cho bề mặt vữa trát tay mộc mạc và vải Linen tự nhiên.',
      concept:
        'Tactile Wabi Sabi — Tôn vinh vẻ đẹp nguyên bản của chất liệu thô mộc và ánh sáng dịu gián tiếp không gây chói mắt.',
      materials:
        'Vữa hiệu ứng đất sét Nhật, Gỗ Sồi trắng Bắc Mỹ, Vải Linen thô, Cốt ván An Cường chuẩn sạch E0, Đèn hắt khe 2700K.',
      rooms: '03 Phòng ngủ cải tạo thành 02 Suite rộng • Bàn trà Tatami hướng biển',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1200&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=82',
      progress: [
        { phase: '01. Thiết kế cải tạo không gian mở', date: '05/2025', state: 'done' },
        { phase: '02. Thi công sơn hiệu ứng & Lắp đặt nội thất xưởng', date: '07/2025', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=82',
          caption: 'Bề mặt vữa trát thủ công kết hợp gỗ Sồi sáng màu thanh thoát',
        },
      ],
      status: 'PUBLISHED',
      featured: 0,
    },
    {
      code: 'KGX—06',
      name: 'K’House — Nhà Phố Kết Hợp Studio Sáng Tạo 5×24m',
      slug: 'k-house-nha-pho-studio-quan-7',
      category: 'nha-pho',
      location: 'Nam Viên, Phú Mỹ Hưng, Quận 7, TP.HCM',
      area: 340,
      year: 2024,
      completionStatus: 'Đã bàn giao',
      summary:
        'Phân tách thông minh luồng giao thông khu làm việc ở hai tầng dưới với không gian sinh hoạt gia đình tĩnh lặng trên các tầng cao.',
      description:
        'Bài toán đặt ra là vừa vận hành một studio thiết kế 15 nhân sự ở tầng 1–2, vừa đảm bảo sự riêng tư tuyệt đối cho gia đình ở tầng 3–4. Hệ mặt đứng lam gỗ nhựa kết hợp bồn cây rủ giúp lọc bụi mịn và tạo dấu ấn kiến trúc thanh lịch.',
      concept:
        'Dual-Flow Urban Residence — Kiến trúc lai giữa không gian làm việc chuyên nghiệp và tổ ấm nghỉ ngơi yên tĩnh.',
      materials:
        'Ván MDF chống ẩm chuẩn E0 phủ Laminate mờ, Khung thép sơn tĩnh điện, Lam chắn nắng ngoài trời, Đá Granite khò nhám.',
      rooms: '02 Tầng Studio độc lập • 02 Tầng Ở Gia đình • Sân thượng vườn rau',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1200&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=82',
      progress: [
        { phase: '01. Thiết kế kiến trúc & Nội thất đồng bộ', date: '02/2024', state: 'done' },
        { phase: '02. Xây dựng trọn gói & Lắp đặt nội thất', date: '09/2024', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=82',
          caption: 'Mặt đứng và không gian mở ngập ánh sáng của K’House Quận 7',
        },
      ],
      status: 'PUBLISHED',
      featured: 0,
    },
    {
      code: 'KGX—07',
      name: 'An Maison Atelier & Tea Lounge — Không Gian Thương Mại',
      slug: 'an-maison-atelier-tea-lounge-da-nang',
      category: 'thuong-mai',
      location: 'Quận Hải Châu, TP. Đà Nẵng',
      area: 310,
      year: 2025,
      completionStatus: 'Đã bàn giao',
      summary:
        'Tổ hợp showroom trưng bày gốm thủ công và trà thất tĩnh lặng bên sông Hàn, thiết kế tối ưu âm học và trải nghiệm dẫn dắt thị giác.',
      description:
        'Không gian thương mại cao cấp đòi hỏi độ bền vật liệu chịu mật độ di chuyển lớn nhưng vẫn giữ cảm giác ấm cúng như một phòng khách nghệ thuật. Hệ kệ trưng bày module gỗ tần bì và quầy bar đá nguyên khối được sản xuất sẵn tại xưởng KGX giúp rút ngắn thời gian thi công mặt bằng thuê chỉ còn 28 ngày.',
      concept:
        'Experiential Retail Architecture — Dẫn dắt bước chân khách tham quan bằng nhịp điệu sáng – tối tương phản và hương gỗ tự nhiên.',
      materials:
        'Gỗ Tần Bì hun màu trầm, Đá bazan khò lửa Đà Nẵng, Tiêu âm sợi gỗ phủ vải thô, Hệ đèn rọi ray nam châm CRI 97.',
      rooms: 'Khu trưng bày Atelier • Quầy pha chế trung tâm • 02 Phòng VIP Tea Lounge',
      floorPlanPublic: 1,
      thumb:
        'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=82',
      beforeImg:
        'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=82',
      progress: [
        { phase: '01. Thiết kế nhận diện không gian & Chiếu sáng trưng bày', date: '06/2025', state: 'done' },
        { phase: '02. Sản xuất module kệ tại xưởng & Thi công nhanh 28 ngày', date: '08/2025', state: 'done' },
      ],
      gallery: [
        {
          url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=82',
          caption: 'Không gian thương mại & lounge tiếp khách tối giản, tinh tế',
        },
      ],
      status: 'PUBLISHED',
      featured: 0,
    },
    {
      code: 'KGX—08',
      name: 'Hồ Tràm Coastal Sanctuary — Biệt Thự Biển (Bản Nháp Nội Bộ)',
      slug: 'ho-tram-coastal-sanctuary-draft',
      category: 'biet-thu',
      location: 'Hồ Tràm, Bà Rịa — Vũng Tàu',
      area: 520,
      year: 2026,
      completionStatus: 'Đang thi công nội thất',
      summary:
        'Hồ sơ đang được Ban biên tập cập nhật ảnh chụp thực tế giai đoạn lắp đặt mộc trước khi công bố chính thức.',
      description:
        'Biệt thự nghỉ dưỡng ven biển sử dụng hệ gỗ Teak chịu mặn và đá vôi tự nhiên. Bản ghi ở trạng thái DRAFT để kiểm chứng cơ chế bảo vệ nội dung chưa xuất bản.',
      concept: 'Coastal Timeless Sanctuary — Bền bỉ trước hơi muối biển.',
      materials: 'Gỗ Teak Myanmar, Đá vôi tự nhiên, Nhôm Anodized kháng muối biển.',
      rooms: '06 Phòng ngủ hướng biển • Hồ bơi vô cực',
      floorPlanPublic: 0,
      thumb:
        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      beforeImg:
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80',
      afterImg:
        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      progress: [
        { phase: '01. Hoàn thành kết cấu & M&E', date: '09/2026', state: 'done' },
        { phase: '02. Đang lắp đặt nội thất gỗ Teak tại công trường', date: '11/2026', state: 'active' },
      ],
      gallery: [],
      status: 'DRAFT',
      featured: 0,
    },
  ];

  const insertProject = db.prepare(`
    INSERT INTO projects (
      project_code, name, slug, category, location, area_m2, completion_year, completion_status,
      summary, description, design_concept, materials, floor_plan_url, floor_plan_public,
      thumbnail_url, before_image_url, after_image_url, construction_progress_json,
      meta_title, meta_description, status, featured, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const insertProjImg = db.prepare(`
    INSERT INTO project_images (project_id, image_url, caption, image_role, sort_order)
    VALUES (?, ?, ?, 'GALLERY', ?)
  `);

  for (const p of projectsSeed) {
    const fpUri = makeFloorPlanSvgDataUri(p.code, `${p.area} m²`, p.rooms);
    const res = insertProject.run(
      p.code,
      p.name,
      p.slug,
      p.category,
      p.location,
      p.area,
      p.year,
      p.completionStatus,
      p.summary,
      p.description,
      p.concept,
      p.materials,
      fpUri,
      p.floorPlanPublic,
      p.thumb,
      p.beforeImg,
      p.afterImg,
      JSON.stringify(p.progress),
      `${p.name} | Không Gian Xanh (KGX)`,
      p.summary,
      p.status,
      p.featured,
      now,
      now
    );
    const pid = Number(res.lastInsertRowid);
    p.gallery.forEach((g, idx) => {
      insertProjImg.run(pid, g.url, g.caption, idx + 1);
    });
  }

  // 5. Services (6 Core Disciplines required by Section V.4)
  const servicesSeed = [
    {
      numeral: '01',
      title: 'Thiết kế Kiến trúc',
      slug: 'thiet-ke-kien-truc',
      shortSummary:
        'Kiến tạo hình khối bền vững, tối ưu vi khí hậu nắng gió nhiệt đới và công năng sinh hoạt đa thế hệ.',
      description:
        'Mỗi khu đất tại TP.HCM, Vũng Tàu hay Đà Nẵng đều có hướng nắng, luồng gió và ngữ cảnh đô thị riêng biệt. Đội ngũ Kiến trúc sư chủ trì của KGX phân tích kỹ bức xạ nhiệt, khoảng lùi cây xanh và thông tầng đối lưu tự nhiên để ngôi nhà luôn thoáng sáng, tiết kiệm năng lượng và mang dấu ấn cá nhân sâu sắc.',
      features: [
        'Phân tích vi khí hậu khu đất, hướng nắng sớm và đối lưu gió tự nhiên',
        'Quy hoạch tổng mặt bằng cảnh quan sân vườn, hồ bơi và luồng giao thông',
        'Thiết kế mặt đứng kiến trúc nhiệt đới, Đông Dương đương đại hoặc tối giản',
        'Đồng bộ kết cấu chịu lực, cấp thoát nước, điện nhẹ và giải pháp chống thấm',
      ],
      process: [
        'Khảo sát khu đất thực địa & Lắng nghe thói quen sinh hoạt của từng thành viên',
        'Đề xuất phương án mặt bằng công năng 2D & Phân tích thông gió chiếu sáng',
        'Phát triển phối cảnh kiến trúc 3D ngoại thất & Vật liệu mặt đứng',
        'Triển khai hồ sơ bản vẽ kỹ thuật thi công (Kiến trúc – Kết cấu – M&E)',
        'Hỗ trợ hồ sơ pháp lý xin phép xây dựng & Giám sát tác giả định kỳ',
      ],
      deliverables: [
        'Bộ bản vẽ quy hoạch công năng 2D chi tiết các tầng',
        'Hồ sơ phối cảnh 3D ngoại thất & cảnh quan độ phân giải cao',
        'Trọn bộ hồ sơ kỹ thuật Kết cấu & Điện nước (M&E) đóng dấu pháp nhân',
        'Bảng chỉ dẫn chủng loại vật liệu hoàn thiện ngoại thất',
      ],
      cover:
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'biet-thu',
      order: 1,
    },
    {
      numeral: '02',
      title: 'Thiết kế Nội thất',
      slug: 'thiet-ke-noi-that',
      shortSummary:
        'May đo tỷ lệ không gian chuẩn nhân trắc học, kịch bản chiếu sáng CRI > 95 và bảng vật liệu an toàn sức khỏe.',
      description:
        'Không sao chép rập khuôn các mẫu dựng sẵn, KGX nghiên cứu tỉ mỉ từng thói quen nhỏ — từ chiều cao mặt bàn bếp của người nội trợ, góc đọc sách yên tĩnh đến tủ giày âm tường thoát mùi. Trước khi thi công, Gia chủ được trực tiếp chạm tay vào bảng mẫu vật liệu thật (Material Board) tại studio.',
      features: [
        'Tối ưu hóa công năng lưu trữ âm tường phẳng phiu, tinh gọn thị giác',
        'Thiết kế kịch bản ánh sáng đa lớp (chiếu sáng chung, điểm nhấn, thư giãn)',
        'Trình duyệt mẫu vật liệu thật: gỗ tự nhiên, veneer, đá, vải bố, da thuộc',
        'Bóc tách bản vẽ chi tiết từng cấu kiện đồ gỗ sẵn sàng đưa xuống xưởng CNC',
      ],
      process: [
        'Đo đạc laser hiện trạng & Phỏng vấn chuyên sâu nhu cầu sử dụng',
        'Thiết kế Layout nội thất 2D & Moodboard định hướng chất liệu',
        'Diễn họa không gian 3D chân thực sát 98% vật liệu thực tế tại xưởng',
        'Bàn giao bản vẽ kỹ thuật chi tiết từng món đồ & Dự toán BOQ minh bạch',
        'Giám sát quyền tác giả xuyên suốt quá trình sản xuất và lắp đặt',
      ],
      deliverables: [
        'Hồ sơ mặt bằng bố trí nội thất, trần – đèn – sàn – tường chi tiết',
        'Trọn bộ phối cảnh 3D toàn bộ các phòng',
        'Bảng Material Board mẫu vật liệu thực tế đối chiếu nghiệm thu',
        'Bảng dự toán khối lượng chi tiết (BOQ) không phát sinh ẩn',
      ],
      cover:
        'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'penthouse',
      order: 2,
    },
    {
      numeral: '03',
      title: 'Thi công Xây dựng',
      slug: 'thi-cong-xay-dung',
      shortSummary:
        'Tổ chức thi công phần thô và hoàn thiện chuẩn mực kỹ thuật, nhật ký công trường minh bạch mỗi ngày.',
      description:
        'Kỹ sư hiện trường thường trực của Không Gian Xanh phối hợp chặt chẽ cùng Kiến trúc sư thiết kế ngay từ giai đoạn định vị tim móng, đi âm hệ thống cơ điện và xử lý chống thấm cổ ống, sàn mái — loại bỏ triệt để tình trạng đục phá chồng chéo khi bước sang giai đoạn nội thất.',
      features: [
        'Cam kết vật tư phần thô đúng thương hiệu quy ước trên hợp đồng',
        'Quy trình nghiệm thu nội bộ 3 lớp (Kỹ sư hiện trường – Giám đốc khối – Chủ đầu tư)',
        'Nhật ký hình ảnh & video tiến độ công trường cập nhật định kỳ từ xa',
        'Bảo hành kết cấu công trình lên đến 10 năm và chống thấm 05 năm',
      ],
      process: [
        'Lập biện pháp thi công, tiến độ tổng thể (Master Schedule) & An toàn lao động',
        'Thi công nền móng, khung kết cấu bê tông cốt thép & xây tô chuẩn laser',
        'Lắp đặt hệ thống cơ điện M&E âm tường, thử áp lực nước & chống thấm đa lớp',
        'Ốp lát đá/gạch, đóng trần thạch cao khung xương chuẩn & sơn bả hoàn thiện',
        'Nghiệm thu tổng thể, vệ sinh công nghiệp & Bàn giao hồ sơ hoàn công',
      ],
      deliverables: [
        'Bảng tiến độ thi công chi tiết theo từng tuần',
        'Biên bản nghiệm thu vật tư đầu vào & nghiệm thu từng giai đoạn',
        'Bản vẽ hoàn công hệ thống điện nước âm tường (As-built Drawings)',
        'Sổ bảo hành kết cấu 10 năm & Lịch bảo trì định kỳ',
      ],
      cover:
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'nha-pho',
      order: 3,
    },
    {
      numeral: '04',
      title: 'Thi công Nội thất',
      slug: 'thi-cong-noi-that',
      shortSummary:
        'Lắp đặt hoàn thiện đồng bộ từ trần sàn, đá tự nhiên đến hệ tủ may đo — chuẩn xác từng khe hở 2mm.',
      description:
        'Nhờ chủ động 100% khâu sản xuất tại xưởng riêng kết hợp đội ngũ thợ lắp đặt lành nghề cơ hữu, KGX kiểm soát trọn vẹn chất lượng hoàn thiện tại công trình: từ đường ron đá đảo bếp ghép vân liền mạch cho tới bản lề giảm chấn vận hành êm ái sau nhiều năm sử dụng.',
      features: [
        'Khấu trừ lên đến 100% chi phí thiết kế khi ký hợp đồng thi công trọn gói',
        'Mời Gia chủ nghiệm thu phần mộc & màu sơn trực tiếp tại xưởng trước khi chuyển đến nhà',
        'Sử dụng 100% cốt gỗ chuẩn E0/CARB-P2 không mùi hắc Formaldehyde',
        'Bảo hành kỹ thuật nội thất 05 năm & Hỗ trợ bảo trì trọn đời sử dụng',
      ],
      process: [
        'Bàn giao mặt bằng, kiểm tra độ phẳng tường sàn & định vị tim cốt thực tế',
        'Thi công các hạng mục hoàn thiện nền tảng (điện chiếu sáng, trần, sàn, sơn hiệu ứng)',
        'Nghiệm thu cấu kiện gỗ tại xưởng KGX & Đóng gói chống trầy xước vận chuyển',
        'Lắp đặt hệ tủ liền tường, đá ốp, kính, phụ kiện thông minh & đồ rời',
        'Cân chỉnh khe cánh, đo kiểm ánh sáng, vệ sinh tinh & Bàn giao chìa khóa',
      ],
      deliverables: [
        'Không gian hoàn thiện thực tế đồng nhất với hồ sơ 3D đã duyệt',
        'Chứng nhận xuất xứ vật liệu (ván An Cường, phụ kiện Blum/Hafele, đá)',
        'Biên bản nghiệm thu từng hạng mục chi tiết',
        'Thẻ bảo hành chính hãng 05 năm phản hồi xử lý trong 24–48 giờ',
      ],
      cover:
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'can-ho',
      order: 4,
    },
    {
      numeral: '05',
      title: 'Xưởng Sản xuất',
      slug: 'xuong-san-xuat',
      shortSummary:
        'Hệ thống nhà xưởng 2.500m² trang bị dây chuyền CNC, dán cạnh không đường line & buồng sơn Inchem tiêu chuẩn.',
      description:
        'Điểm tựa năng lực cốt lõi của Không Gian Xanh là nhà xưởng chế tác quy mô 2.500m² vận hành khép kín. Không qua đơn vị thương mại trung gian, mọi tấm gỗ Óc Chó, Gõ Đỏ, Sồi Bắc Mỹ hay ván công nghiệp E0 đều được kiểm định độ ẩm nghiêm ngặt trước khi đưa vào dây chuyền gia công chính xác cao.',
      features: [
        'Tiết kiệm 15–20% chi phí so với mô hình văn phòng thiết kế thuê gia công ngoài',
        'Máy cắt CNC tự động & Máy dán cạnh vát nghiêng PUR chống ẩm tuyệt đối',
        'Phòng sơn màng nước khép kín 5 lớp Inchem giữ nguyên chiều sâu thớ gỗ tự nhiên',
        'Tổ thợ mộc thủ công trên 12 năm kinh nghiệm xử lý mộng gỗ, mây đan & chi tiết uốn cong',
      ],
      process: [
        'Tiếp nhận bản vẽ sản xuất (Shop Drawing) từ phòng Kỹ thuật & Kiểm tra độ ẩm phôi gỗ',
        'Pha phôi CNC chính xác 0.1mm, dán cạnh không đường line & Gia công mộng gỗ tự nhiên',
        'Lắp ráp thử nghiệm toàn bộ hệ tủ tại xưởng để kiểm tra kết cấu & phụ kiện',
        'Xử lý bề mặt nhẵn mịn & Hoàn thiện 5 lớp sơn Inchem tiêu chuẩn xuất khẩu',
        'Kiểm định QC đóng tem xuất xưởng, bọc màng bảo vệ đa lớp chuyển tới công trình',
      ],
      deliverables: [
        'Chuyến tham quan thực tế nhà xưởng & Kiểm tra phôi vật liệu trực tiếp',
        'Mẫu test màu sơn gỗ thực tế ký duyệt cùng Gia chủ',
        'Hồ sơ QC kiểm định chất lượng xuất xưởng từng kiện hàng',
        'Chế độ bảo trì bề mặt gỗ & phụ kiện định kỳ hằng năm',
      ],
      cover:
        'https://images.unsplash.com/photo-1581428982868-e410dd047a90?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'all',
      order: 5,
    },
    {
      numeral: '06',
      title: 'Cải tạo Công trình',
      slug: 'cai-tao-cong-trinh',
      shortSummary:
        'Tái sinh biệt thự cũ, nhà phố xuống cấp và căn hộ bàn giao cơ bản thành không gian sống đương đại, thoáng sáng.',
      description:
        'Cải tạo công trình đòi hỏi năng lực thẩm định kết cấu hiện hữu và kinh nghiệm xử lý hệ thống kỹ thuật ngầm phức tạp hơn nhiều so với xây mới. KGX khảo sát siêu âm/đo kiểm kỹ lưỡng hệ dầm cột, nâng cấp toàn diện chống thấm – cách âm và lột xác không gian sống mà vẫn tối ưu ngân sách trên nền khung sườn sẵn có.',
      features: [
        'Khảo sát đánh giá an toàn kết cấu chịu lực trước khi đề xuất đập thông không gian',
        'Giải quyết triệt để các bệnh nhà cũ: thấm tường, thiếu sáng, bí khí, trần thấp',
        'Tuân thủ nghiêm ngặt quy định tiếng ồn, che chắn & giờ thi công tại các khu đô thị/chung cư',
        'Tái sử dụng khéo léo các vật liệu kỷ niệm có giá trị của gia đình theo ngôn ngữ mới',
      ],
      process: [
        'Thẩm định hiện trạng kết cấu, hệ thống ống cấp thoát nước & điện âm cũ',
        'Đề xuất phương án tái cấu trúc mặt bằng, mở giếng trời / cửa lớn đón sáng',
        'Thi công tháo dỡ an toàn, gia cố kết cấu thép/bê tông (nếu có) & làm mới M&E',
        'Hoàn thiện bề mặt kiến trúc & Lắp đặt nội thất may đo từ xưởng KGX',
        'Đo kiểm chất lượng không khí, ánh sáng & Bàn giao diện mạo hoàn toàn mới',
      ],
      deliverables: [
        'Báo cáo đánh giá hiện trạng kỹ thuật & Phương án cải tạo tối ưu chi phí',
        'Bộ đối chiếu trực quan Hiện trạng cũ vs Phương án thiết kế 3D mới',
        'Hồ sơ xin phép cải tạo nội khu / Ban quản lý tòa nhà',
        'Cam kết tiến độ bàn giao đúng hẹn để gia đình sớm ổn định sinh hoạt',
      ],
      cover:
        'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1100&q=80',
      relatedCategory: 'thuong-mai',
      order: 6,
    },
  ];

  const insertService = db.prepare(`
    INSERT INTO services (
      title, slug, numeral_code, short_summary, description,
      features_json, process_json, deliverables_json,
      cover_image_url, gallery_json, related_category, display_order, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'PUBLISHED', ?)
  `);
  for (const s of servicesSeed) {
    insertService.run(
      s.title,
      s.slug,
      s.numeral,
      s.shortSummary,
      s.description,
      JSON.stringify(s.features),
      JSON.stringify(s.process),
      JSON.stringify(s.deliverables),
      s.cover,
      s.relatedCategory,
      s.order,
      now
    );
  }

  // 6. Estimator Configuration & Active Price Version v2026.01
  const cfgRes = db
    .prepare(
      `INSERT INTO estimator_configurations (config_key, active_version_id, updated_at)
       VALUES ('default', NULL, ?)`
    )
    .run(now);
  const cfgId = Number(cfgRes.lastInsertRowid);

  const typeMultipliers = [
    { code: 'can-ho', label: 'Căn hộ / Duplex', multiplier: 1.0 },
    { code: 'nha-pho', label: 'Nhà phố', multiplier: 1.08 },
    { code: 'biet-thu', label: 'Biệt thự / Villa', multiplier: 1.22 },
    { code: 'penthouse', label: 'Penthouse', multiplier: 1.32 },
    { code: 'thuong-mai', label: 'Công trình thương mại', multiplier: 1.15 },
  ];

  const styleMultipliers = [
    {
      code: 'modern-tropical',
      label: 'Modern Tropical',
      subtitle: 'Thoáng sáng, đường nét phẳng tinh gọn, gần gũi thiên nhiên',
      multiplier: 1.0,
    },
    {
      code: 'wabi-sabi',
      label: 'Wabi Sabi / Minimal',
      subtitle: 'Vữa hiệu ứng thủ công, đường cong mềm, chất cảm mộc tĩnh tại',
      multiplier: 1.05,
    },
    {
      code: 'indochine',
      label: 'Indochine Đương đại',
      subtitle: 'Con tiện gỗ, mây mắt cáo, gạch bông mờ & chi tiết thủ công kỹ',
      multiplier: 1.12,
    },
    {
      code: 'bespoke-luxury',
      label: 'Bespoke Quiet Luxury',
      subtitle: 'Tỷ lệ mảng lớn sang trọng, ghép mí đá – kim loại – gỗ độ khó cao',
      multiplier: 1.18,
    },
  ];

  const materialGrades = [
    {
      code: 'standard-e0',
      label: 'Tiêu chuẩn Xanh E0',
      description: 'Cốt gỗ An Cường chuẩn E0 an toàn, Veneer Sồi, đá thạch anh tiêu chuẩn, phụ kiện Hafele.',
      designRatePerM2: 250_000,
      buildRatePerM2: 4_200_000,
    },
    {
      code: 'natural-wood',
      label: 'Cao cấp Gỗ Tự Nhiên',
      description: 'Gỗ Sồi / Tần Bì / Gõ tự nhiên tẩm sấy, sơn Inchem 5 lớp, đá nung kết khổ lớn, phụ kiện Blum.',
      designRatePerM2: 300_000,
      buildRatePerM2: 5_400_000,
    },
    {
      code: 'walnut-bespoke',
      label: 'Tuyển chọn Óc Chó & Đá Tự Nhiên',
      description: 'Gỗ Óc Chó Bắc Mỹ hạng 1FAS, đá Travertine/Marble tự nhiên đối vân, da Ý & chiếu sáng CRI>95.',
      designRatePerM2: 360_000,
      buildRatePerM2: 6_900_000,
    },
  ];

  const scopeOptions = [
    {
      code: 'interior-turnkey',
      label: 'Thiết kế & Thi công Nội thất Trọn gói',
      description: 'Sản xuất trực tiếp tại xưởng KGX 2.500m² — Khấu trừ 100% phí thiết kế vào hợp đồng.',
      buildFactor: 1.0,
      applyTurnkeyDiscount: true,
    },
    {
      code: 'full-architecture-build',
      label: 'Thiết kế & Xây dựng + Nội thất Chìa khóa trao tay',
      description: 'Đồng bộ từ kết cấu phần thô, chống thấm M&E đến hoàn thiện nội thất toàn nhà.',
      buildFactor: 2.15,
      applyTurnkeyDiscount: true,
    },
    {
      code: 'design-only',
      label: 'Riêng Hồ sơ Thiết kế 3D & Kỹ thuật',
      description: 'Bàn giao trọn bộ bản vẽ 2D, phối cảnh 3D, Material Board & Dự toán BOQ chi tiết.',
      buildFactor: 0,
      applyTurnkeyDiscount: false,
    },
  ];

  const pvRes = db
    .prepare(
      `INSERT INTO estimator_price_versions (
        config_id, version_code, base_fee_vnd, base_design_per_m2, base_build_per_m2,
        type_multipliers_json, style_multipliers_json, material_grades_json, scope_options_json,
        turnkey_discount_pct, effective_date, notes, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      cfgId,
      'KGX-PRC-2026.01',
      0,
      250_000,
      4_200_000,
      JSON.stringify(typeMultipliers),
      JSON.stringify(styleMultipliers),
      JSON.stringify(materialGrades),
      JSON.stringify(scopeOptions),
      100,
      '2026-01-01',
      'Bảng đơn giá chuẩn xưởng sản xuất Không Gian Xanh áp dụng từ Quý I/2026.',
      now
    );
  const pvId = Number(pvRes.lastInsertRowid);
  db.prepare(`UPDATE estimator_configurations SET active_version_id = ? WHERE id = ?`).run(
    pvId,
    cfgId
  );

  // 7. Leads & Activities & Appointments
  const leadsSeed = [
    {
      code: 'LEAD-2026-0001',
      name: 'Nguyễn Minh Quân',
      phone: '0909312456',
      email: 'minhquan.nguyen@gmail.com',
      loc: 'Thảo Điền, TP. Thủ Đức, TP.HCM',
      type: 'Biệt thự / Villa',
      service: 'Thiết kế & Thi công Nội thất Trọn gói',
      budget: 2_820_000_000,
      estInputs: {
        projectType: 'biet-thu',
        areaM2: 320,
        style: 'modern-tropical',
        materialGrade: 'walnut-bespoke',
        scope: 'interior-turnkey',
      },
      msg: 'Gia đình vừa nhận bàn giao thô biệt thự song lập 320m² sàn, muốn hẹn KTS khảo sát trong tuần này.',
      source: 'COST_ESTIMATOR',
      status: 'New',
      assignedTo: 3,
      notes: 'Khách ưu tiên gỗ Óc Chó tự nhiên cho phòng khách và bếp.',
      createdAt: '2026-11-13T10:15:00.000Z',
    },
    {
      code: 'LEAD-2026-0002',
      name: 'Đặng Thu Hà',
      phone: '0918445789',
      email: 'thuha.dang@outlook.com',
      loc: 'Đường Lê Hồng Phong, TP. Vũng Tàu',
      type: 'Nhà phố',
      service: 'Thiết kế & Xây dựng + Nội thất Chìa khóa trao tay',
      budget: 3_480_000_000,
      estInputs: {
        projectType: 'nha-pho',
        areaM2: 280,
        style: 'indochine',
        materialGrade: 'natural-wood',
        scope: 'full-architecture-build',
      },
      msg: 'Khu đất 5x22m hướng Tây Nam, mong muốn có giếng trời thoáng và thang máy gia đình.',
      source: 'COST_ESTIMATOR',
      status: 'Quotation Sent',
      assignedTo: 3,
      notes: 'Đã gửi phương án sơ phác mặt bằng & dự toán đợt 1 qua email.',
      createdAt: '2026-11-11T14:30:00.000Z',
    },
    {
      code: 'LEAD-2026-0003',
      name: 'Lê Hoàng Bách',
      phone: '0983771234',
      email: 'bach.le@enterprise.vn',
      loc: 'Thủ Thiêm, TP.HCM',
      type: 'Penthouse',
      service: 'Thiết kế Nội thất',
      budget: 148_000_000,
      estInputs: {
        projectType: 'penthouse',
        areaM2: 290,
        style: 'bespoke-luxury',
        materialGrade: 'walnut-bespoke',
        scope: 'design-only',
      },
      msg: 'Ấn tượng với dự án The River Sky Penthouse của KGX, muốn đặt lịch xem mẫu vật liệu tại văn phòng TP.HCM.',
      source: 'PROJECT_DETAIL',
      status: 'Qualified',
      assignedTo: 3,
      notes: 'Đã xác nhận lịch hẹn thứ Bảy tại VP Vạn Phúc.',
      createdAt: '2026-11-10T16:05:00.000Z',
    },
    {
      code: 'LEAD-2026-0004',
      name: 'Võ Thanh Tùng',
      phone: '0905662890',
      email: 'tung.vo@dananghospitality.vn',
      loc: 'Quận Hải Châu, TP. Đà Nẵng',
      type: 'Công trình thương mại',
      service: 'Cải tạo Công trình',
      budget: 1_450_000_000,
      estInputs: null,
      msg: 'Cần cải tạo mặt bằng 2 tầng diện tích 240m² thành showroom trà & gốm thủ công.',
      source: 'CONTACT_FORM',
      status: 'Negotiating',
      assignedTo: 3,
      notes: 'Đang thương thảo tiến độ thi công ban đêm để kịp khai trương.',
      createdAt: '2026-11-08T09:20:00.000Z',
    },
    {
      code: 'LEAD-2026-0005',
      name: 'Trương Mỹ Linh',
      phone: '0938112998',
      email: 'mylinh.truong@gmail.com',
      loc: 'Phú Mỹ Hưng, Quận 7, TP.HCM',
      type: 'Căn hộ / Duplex',
      service: 'Thi công Nội thất',
      budget: 890_000_000,
      estInputs: {
        projectType: 'can-ho',
        areaM2: 165,
        style: 'wabi-sabi',
        materialGrade: 'natural-wood',
        scope: 'interior-turnkey',
      },
      msg: 'Đã tham quan xưởng mộc KGX tuần trước, rất ưng chất lượng sơn mờ và cốt gỗ E0.',
      source: 'CONTACT_FORM',
      status: 'Won',
      assignedTo: 3,
      notes: 'Đã ký Hợp đồng Thiết kế & Thi công trọn gói số HĐ-2026/118.',
      createdAt: '2026-11-04T11:10:00.000Z',
    },
    {
      code: 'LEAD-2026-0006',
      name: 'Phan Quốc Khánh',
      phone: '0977234881',
      email: '',
      loc: 'Phường Tam Thắng, TP. Vũng Tàu',
      type: 'Biệt thự / Villa',
      service: 'Thiết kế Kiến trúc',
      budget: 0,
      estInputs: null,
      msg: 'Cần tư vấn phương án thiết kế biệt thự nghỉ dưỡng 400m² có hồ bơi trong sân.',
      source: 'CONTACT_FORM',
      status: 'New',
      assignedTo: null,
      notes: '',
      createdAt: '2026-11-14T08:40:00.000Z',
    },
  ];

  const insertLead = db.prepare(`
    INSERT INTO leads (
      lead_code, customer_name, phone, email, project_location, project_type,
      service_interest, estimated_budget_vnd, price_version_id, estimator_inputs_json,
      message, source, status, assigned_to, internal_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertActivity = db.prepare(`
    INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const l of leadsSeed) {
    const res = insertLead.run(
      l.code,
      l.name,
      l.phone,
      l.email,
      l.loc,
      l.type,
      l.service,
      l.budget,
      l.estInputs ? pvId : null,
      l.estInputs ? JSON.stringify(l.estInputs) : null,
      l.msg,
      l.source,
      l.status,
      l.assignedTo,
      l.notes,
      l.createdAt,
      l.createdAt
    );
    const lid = Number(res.lastInsertRowid);
    insertActivity.run(
      lid,
      null,
      'Hệ thống Website',
      'CREATED',
      null,
      'New',
      `Tiếp nhận yêu cầu từ nguồn ${l.source}.`,
      l.createdAt
    );
    if (l.status !== 'New') {
      insertActivity.run(
        lid,
        3,
        'Trần Hoàng Khôi (Chuyên viên Tư vấn)',
        'STATUS_CHANGE',
        'New',
        l.status,
        l.notes || 'Đã liên hệ tư vấn và cập nhật hồ sơ.',
        now
      );
    }
  }

  // Appointments
  const insertAppt = db.prepare(`
    INSERT INTO appointments (lead_id, customer_name, phone, office_location, preferred_date, preferred_slot, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAppt.run(
    1,
    'Nguyễn Minh Quân',
    '0909312456',
    'Xưởng 2.500m² & VP TP.HCM',
    '2026-11-16',
    '09:30 - 11:30',
    'Pending',
    'Tham quan thực tế dây chuyền gỗ Óc Chó tại xưởng.',
    '2026-11-13T10:20:00.000Z'
  );
  insertAppt.run(
    3,
    'Lê Hoàng Bách',
    '0983771234',
    'TP.HCM',
    '2026-11-15',
    '14:30 - 16:00',
    'Confirmed',
    'Làm việc cùng KTS chủ trì xem mẫu đá & veneer Penthouse.',
    '2026-11-10T16:30:00.000Z'
  );

  // 8. Testimonials
  const insertTesti = db.prepare(`
    INSERT INTO testimonials (client_name, project_label, quote, display_order, status)
    VALUES (?, ?, ?, ?, 'PUBLISHED')
  `);
  insertTesti.run(
    'Anh Hoàng Nam & Chị Minh Phương',
    'Chủ đầu tư Biệt thự Song lập Lavida Residences, Vũng Tàu',
    'Điều khiến vợ chồng tôi trân trọng nhất ở Không Gian Xanh không phải là những lời hứa hẹn hoa mỹ lúc ký hợp đồng, mà là sự tỉ mỉ của anh em thợ mộc khi chỉnh từng khe cánh tủ gỗ óc chó và cách ánh nắng chiều đi xuyên qua khoảng thông tầng đúng hệt như những gì kiến trúc sư đã phác thảo.',
    1
  );
  insertTesti.run(
    'Chị Đỗ Lan Anh',
    'Chủ nhân Căn hộ Panorama Thủ Thiêm, TP.HCM',
    'Trước khi bàn giao về nhà, tôi được mời xuống tận xưởng mộc 2.500m² nghiệm thu từng cánh tủ và màu sơn thực tế. Khi lắp đặt xong gần như không hề có mùi sơn hắc, các con nhỏ dọn vào ở ngay rất an tâm.',
    2
  );

  // 9. CMS Pages
  const insertPage = db.prepare(`
    INSERT INTO pages (page_key, title, content_json, meta_title, meta_description, status, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, 'PUBLISHED', 1, ?)
  `);

  insertPage.run(
    'home_hero',
    'Trang chủ & Hero Slides',
    JSON.stringify({
      eyebrowLeft: 'THÀNH LẬP 2011 — TP.HCM • VŨNG TÀU • ĐÀ NẴNG',
      eyebrowRight: 'KIẾN TRÚC • XÂY DỰNG • NỘI THẤT MAY ĐO',
      headlineHtml:
        'Kiến tạo không gian sống <em class="italic-accent">bền vững</em> từ giải pháp vi khí hậu & xưởng chế tác riêng.',
      leadParagraph:
        'Không Gian Xanh (KGX) là đơn vị tư vấn thiết kế kiến trúc, thi công xây dựng và sản xuất nội thất trọn gói một đầu mối. Chúng tôi kết nối xuyên suốt từ bản vẽ của Kiến trúc sư chủ trì đến bàn tay người thợ tại nhà xưởng 2.500m², giúp công trình hoàn thiện chuẩn xác từng đường nét và minh bạch ngân sách.',
      primaryCtaLabel: 'Xem dự án thực tế',
      secondaryCtaLabel: 'Nhận tư vấn chuyên sâu',
      highlights: [
        { label: 'Kinh nghiệm thực hành', value: 'Từ 2011', sub: '3 Văn phòng Nam – Trung' },
        { label: 'Xưởng mộc trực tiếp', value: '2.500 m²', sub: 'Chuẩn ván sạch E0 & Gỗ tự nhiên' },
        { label: 'Bảo hành đồng hành', value: '05 – 10 Năm', sub: 'Kết cấu & Kỹ thuật nội thất' },
      ],
      slides: [
        {
          code: 'HỒ SƠ #KGX-01',
          location: 'ĐƯỜNG 3/2, VŨNG TÀU — 360 M²',
          title: 'Lavida Residences — Biệt thự nghỉ dưỡng nhiệt đới & Nội thất gỗ Óc Chó',
          imageUrl:
            'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=82',
          projectSlug: 'lavida-residences-biet-thu-vung-tau',
        },
        {
          code: 'HỒ SƠ #KGX-04',
          location: 'ĐỒI NGỌC TƯỚC, VŨNG TÀU — 450 M²',
          title: 'Ngọc Tước Heritage — Chiều sâu Đông Dương đương đại bên triền đồi',
          imageUrl:
            'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=82',
          projectSlug: 'ngoc-tuoc-heritage-villa-vung-tau',
        },
        {
          code: 'HỒ SƠ #KGX-02',
          location: 'THỦ THIÊM, TP.HCM — 295 M²',
          title: 'The River Sky Penthouse — Tĩnh lặng giữa tầng không với đá & gỗ mộc',
          imageUrl:
            'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=82',
          projectSlug: 'the-river-sky-penthouse-thu-thiem',
        },
      ],
    }),
    'Không Gian Xanh (KGX) — Thiết Kế Kiến Trúc, Xây Dựng & Nội Thất Cao Cấp',
    'Công ty Cổ phần Kiến trúc Không Gian Xanh (KGX): Thiết kế kiến trúc nhiệt đới, thi công xây dựng và sản xuất nội thất may đo tại xưởng 2.500m² ở TP.HCM, Vũng Tàu, Đà Nẵng.',
    now
  );

  insertPage.run(
    'about_kgx',
    'Về Không Gian Xanh (KGX)',
    JSON.stringify({
      sectionCode: 'Về Không Gian Xanh',
      heading: 'Mười lăm năm kiên định với giá trị thật của không gian ở.',
      story:
        'Ra đời năm 2011 từ tâm huyết của nhóm Kiến trúc sư đam mê kiến trúc xanh nhiệt đới, Không Gian Xanh lựa chọn con đường phát triển chiều sâu thay vì chạy theo số lượng đại trà. Chúng tôi tin rằng một ngôi nhà đáng sống không đo bằng sự phô trương vật liệu đắt tiền, mà bằng cảm giác thư thái khi nắng sớm đi qua hiên nhà, không khí trong lành lưu chuyển tự nhiên và những món đồ gỗ gắn bó bền bỉ qua nhiều thế hệ.',
      pillars: [
        {
          code: 'TRIẾT LÝ 01',
          title: 'Kiến trúc Thích ứng Khí hậu',
          desc: 'Mỗi bản vẽ đều bắt đầu từ bài toán chắn nắng gắt hướng Tây, đón gió mát tự nhiên và chống thấm bền vững cho khí hậu nắng mưa miền Nam & miền Trung.',
        },
        {
          code: 'TRIẾT LÝ 02',
          title: 'Đồng bộ Một Đầu mối Khép kín',
          desc: 'Kiến trúc sư thiết kế làm việc chung bàn cùng Kỹ sư xây dựng và Quản đốc xưởng mộc, chấm dứt độ vênh giữa phối cảnh 3D và công trình bàn giao.',
        },
        {
          code: 'TRIẾT LÝ 03',
          title: 'Minh bạch Vật liệu & Dự toán',
          desc: 'Bóc tách khối lượng rõ ràng từng chủng loại cốt gỗ, mã đá, phụ kiện trước khi thi công; mời Gia chủ nghiệm thu mộc trực tiếp tại xưởng.',
        },
      ],
    }),
    'Về Không Gian Xanh (KGX) — Hồ Sơ Năng Lực & Triết Lý Thiết Kế',
    'Hành trình từ 2011 của Công ty Cổ phần Kiến trúc Không Gian Xanh cùng hệ thống 3 văn phòng và nhà xưởng sản xuất nội thất 2.500m².',
    now
  );

  insertPage.run(
    'factory_section',
    'Xưởng sản xuất & Đối chiếu thực tế',
    JSON.stringify({
      sectionCode: 'Xưởng Chế tác 2.500m² & Đối chiếu Hiện trường',
      heading: 'Bản vẽ chỉ có giá trị khi thi công chuẩn xác từng đường nét.',
      description:
        'Kéo thanh phân cách hoặc dùng phím mũi tên Trái/Phải để đối chiếu trực tiếp giữa hiện trạng khung thô công trường và không gian thực tế sau khi đội ngũ Không Gian Xanh hoàn thiện bàn giao.',
      beforeLabel: 'TRƯỚC: Hiện trạng khung thô công trường',
      afterLabel: 'SAU: Thực tế bàn giao — Lavida Residences',
      beforeImageUrl:
        'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1400&q=80',
      afterImageUrl:
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82',
      materialsStrip: [
        {
          code: 'VẬT LIỆU 01',
          title: 'Gỗ Óc Chó & Sồi Bắc Mỹ',
          desc: 'Nhập khẩu nguyên kiện đã qua tẩm sấy tiêu chuẩn quốc tế, hạn chế tối đa cong vênh co ngót trong điều kiện độ ẩm cao.',
        },
        {
          code: 'VẬT LIỆU 02',
          title: 'Cốt gỗ chuẩn sạch E0 / CARB-P2',
          desc: 'Nồng độ phát thải Formaldehyde tiệm cận mức tự nhiên, an toàn cho phòng ngủ trẻ nhỏ và người lớn tuổi ngay khi mới nhận nhà.',
        },
        {
          code: 'VẬT LIỆU 03',
          title: 'Đá tự nhiên & Nung kết khổ lớn',
          desc: 'Gia công cắt CNC tia nước đối vân (bookmatch) liền mạch cho bàn đảo bếp, vách phòng khách và phòng tắm master.',
        },
        {
          code: 'VẬT LIỆU 04',
          title: 'Sơn Inchem 5 lớp & Thủ công mây',
          desc: 'Bề mặt sơn mờ giữ trọn xúc cảm thớ gỗ thật, kết hợp mây mắt cáo, vải linen và đồng xước tinh tế.',
        },
      ],
    }),
    'Xưởng Mộc 2.500m² & Chất Lượng Thực Tế — Không Gian Xanh',
    'Đối chiếu thực tế thi công và năng lực nhà xưởng nội thất 2.500m² của Không Gian Xanh.',
    now
  );

  insertPage.run(
    'office_contacts',
    'Hệ thống Văn phòng & Liên hệ',
    JSON.stringify({
      phoneLandline: '028 3553 2468',
      phoneLandlineHref: '02835532468',
      hotline: '0909 888 234',
      hotlineHref: '0909888234',
      email: 'info@khonggianxanh.com',
      workingHours: 'Thứ Hai – Thứ Bảy: 08:00 – 17:30',
      offices: [
        {
          region: 'Văn phòng TP. Hồ Chí Minh',
          address: 'Quận Tân Bình & Khu đô thị Vạn Phúc, TP. Thủ Đức, TP.HCM',
        },
        {
          region: 'Văn phòng Bà Rịa — Vũng Tàu',
          address: 'Đường Bế Văn Đàn, Phường Tam Thắng, TP. Vũng Tàu',
        },
        {
          region: 'Văn phòng TP. Đà Nẵng',
          address: 'Quận Hải Châu, TP. Đà Nẵng',
        },
        {
          region: 'Nhà xưởng Chế tác Nội thất KGX',
          address: 'Cụm xưởng sản xuất quy mô 2.500m² — Đón khách tham quan nghiệm thu thực tế theo lịch hẹn',
        },
      ],
      copyrightText:
        '© 2011–2026 CÔNG TY CỔ PHẦN KIẾN TRÚC KHÔNG GIAN XANH (KGX). BẢO LƯU MỌI QUYỀN.',
    }),
    'Liên Hệ Đặt Lịch Tư Vấn Kiến Trúc Sư — Không Gian Xanh',
    'Hệ thống văn phòng TP.HCM, Vũng Tàu, Đà Nẵng và xưởng sản xuất 2.500m² của Không Gian Xanh.',
    now
  );

  // Initial Audit Log
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, before_json, after_json, ip_address, created_at)
     VALUES (1, 'admin@khonggianxanh.com', 'SYSTEM_SEED_INIT', 'estimator_price_versions', ?, NULL, ?, '127.0.0.1', ?)`
  ).run(
    String(pvId),
    JSON.stringify({ versionCode: 'KGX-PRC-2026.01', effectiveDate: '2026-01-01' }),
    now
  );
}
