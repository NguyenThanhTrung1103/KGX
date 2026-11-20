import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import {
  checkRateLimit,
  clearSessionCookie,
  createSession,
  getAuthenticatedUser,
  hashPassword,
  setSessionCookie,
  slugifyVietnamese,
  validateSafeImageBuffer,
  verifyCsrfToken,
  verifyPassword,
  writeAuditLog,
  type AuthenticatedUser,
  type RoleCode,
} from './auth.ts';
import {
  getActivePriceVersion,
  initDatabase,
  mapPriceVersionRow,
} from './db.ts';
import { calculateEstimate } from './estimator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');
const ADMIN_DIR = path.join(APP_ROOT, 'admin');
const SHARED_DIR = path.join(APP_ROOT, 'shared');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};

function setSecurityHeaders(res: ServerResponseAlias): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

type ServerResponseAlias = http.ServerResponse<http.IncomingMessage>;

function sendJson(
  res: ServerResponseAlias,
  statusCode: number,
  payload: unknown
): void {
  setSecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function sendError(
  res: ServerResponseAlias,
  statusCode: number,
  code: string,
  message: string,
  fields?: Record<string, string>
): void {
  sendJson(res, statusCode, {
    ok: false,
    error: { code, message, ...(fields ? { fields } : {}) },
  });
}

async function readJsonBody(
  req: http.IncomingMessage,
  maxBytes = 12 * 1024 * 1024
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(
  res: ServerResponseAlias,
  baseDir: string,
  relPath: string
): boolean {
  const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(baseDir, safeRel);
  if (!fullPath.startsWith(path.resolve(baseDir))) {
    return false;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  setSecurityHeaders(res);
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizePhone(raw: string): string {
  return raw.replace(/[\s.\-()]/g, '');
}

function mapProjectSummary(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    projectCode: String(row.project_code),
    name: String(row.name),
    slug: String(row.slug),
    category: String(row.category),
    location: String(row.location),
    areaM2: Number(row.area_m2),
    completionYear: Number(row.completion_year),
    completionStatus: String(row.completion_status),
    summary: String(row.summary),
    description: String(row.description),
    designConcept: String(row.design_concept),
    materials: String(row.materials),
    floorPlanUrl: Number(row.floor_plan_public) ? String(row.floor_plan_url) : '',
    floorPlanPublic: Boolean(row.floor_plan_public),
    thumbnailUrl: String(row.thumbnail_url),
    beforeImageUrl: String(row.before_image_url),
    afterImageUrl: String(row.after_image_url),
    constructionProgress: JSON.parse(String(row.construction_progress_json || '[]')),
    metaTitle: String(row.meta_title || ''),
    metaDescription: String(row.meta_description || ''),
    status: String(row.status),
    featured: Boolean(row.featured),
    updatedAt: String(row.updated_at),
  };
}

function mapServiceRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    title: String(row.title),
    slug: String(row.slug),
    numeralCode: String(row.numeral_code),
    shortSummary: String(row.short_summary),
    description: String(row.description),
    features: JSON.parse(String(row.features_json || '[]')),
    processSteps: JSON.parse(String(row.process_json || '[]')),
    deliverables: JSON.parse(String(row.deliverables_json || '[]')),
    coverImageUrl: String(row.cover_image_url),
    gallery: JSON.parse(String(row.gallery_json || '[]')),
    relatedCategory: String(row.related_category),
    displayOrder: Number(row.display_order),
    status: String(row.status),
    updatedAt: String(row.updated_at),
  };
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function createAppServer(customDbPath?: string): {
  server: http.Server;
  db: DatabaseSync;
} {
  const dbPath =
    customDbPath || path.join(APP_ROOT, 'data', 'kgx_production.sqlite');
  const db = initDatabase(dbPath);

  function requireRoles(
    req: http.IncomingMessage,
    res: ServerResponseAlias,
    allowedRoles: RoleCode[],
    checkCsrfForWrite = true
  ): AuthenticatedUser | null {
    const user = getAuthenticatedUser(db, req);
    if (!user) {
      sendError(
        res,
        401,
        'UNAUTHORIZED',
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
      );
      return null;
    }
    const method = (req.method || 'GET').toUpperCase();
    if (
      checkCsrfForWrite &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
      !verifyCsrfToken(req, user)
    ) {
      sendError(
        res,
        403,
        'CSRF_INVALID',
        'Mã xác thực bảo mật CSRF không hợp lệ. Vui lòng tải lại trang quản trị.'
      );
      return null;
    }
    if (!allowedRoles.includes(user.roleCode)) {
      sendError(
        res,
        403,
        'FORBIDDEN_ROLE',
        `Vai trò "${user.roleName}" không có quyền thực hiện thao tác này.`
      );
      return null;
    }
    return user;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || '127.0.0.1:4780';
      const parsedUrl = new URL(req.url || '/', `http://${host}`);
      const pathname = parsedUrl.pathname;
      const method = (req.method || 'GET').toUpperCase();
      const ip = getClientIp(req);

      // =======================================================================
      // 1. STATIC ROUTES (Public /, Editorial Sub-routes, Shared /shared/*, Admin /admin)
      // =======================================================================
      if (method === 'GET' && !pathname.startsWith('/api/')) {
        const isEditorialClientRoute =
          pathname === '/' ||
          pathname === '/index.html' ||
          pathname === '/du-an' ||
          pathname.startsWith('/du-an/') ||
          pathname === '/dich-vu' ||
          pathname.startsWith('/dich-vu/') ||
          pathname === '/ve-kgx' ||
          pathname === '/xuong-san-xuat' ||
          pathname === '/khai-toan' ||
          pathname === '/lien-he';

        if (isEditorialClientRoute) {
          serveStaticFile(res, PUBLIC_DIR, 'index.html');
          return;
        }
        if (pathname === '/admin' || pathname === '/admin/') {
          serveStaticFile(res, ADMIN_DIR, 'index.html');
          return;
        }
        if (pathname.startsWith('/admin/')) {
          const sub = pathname.slice('/admin/'.length);
          if (serveStaticFile(res, ADMIN_DIR, sub)) return;
        }
        if (pathname.startsWith('/shared/')) {
          const sub = pathname.slice('/shared/'.length);
          if (serveStaticFile(res, SHARED_DIR, sub)) return;
        }
        if (pathname.startsWith('/uploads/')) {
          const sub = pathname.slice('/uploads/'.length);
          if (serveStaticFile(res, UPLOADS_DIR, sub)) return;
        }
        if (serveStaticFile(res, PUBLIC_DIR, pathname.slice(1))) {
          return;
        }
        sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy trang yêu cầu.');
        return;
      }

      // =======================================================================
      // 2. AUTHENTICATION ROUTES (/api/auth/*)
      // =======================================================================
      if (pathname === '/api/auth/login' && method === 'POST') {
        const rl = checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          sendError(
            res,
            429,
            'RATE_LIMITED',
            `Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ${rl.retryAfterSec} giây.`
          );
          return;
        }

        const body = await readJsonBody(req);
        const email = String(body.email || '')
          .trim()
          .toLowerCase();
        const password = String(body.password || '');

        if (!email || !password) {
          sendError(
            res,
            400,
            'VALIDATION_ERROR',
            'Vui lòng nhập đầy đủ Email công vụ và Mật khẩu.'
          );
          return;
        }

        const userRow = db
          .prepare(
            `SELECT u.*, r.code AS role_code, r.name AS role_name
             FROM users u
             JOIN roles r ON r.id = u.role_id
             WHERE lower(u.email) = ?`
          )
          .get(email) as Record<string, unknown> | undefined;

        if (
          !userRow ||
          !Number(userRow.is_active) ||
          !verifyPassword(password, String(userRow.password_hash))
        ) {
          writeAuditLog(db, {
            userId: null,
            userEmail: email,
            action: 'LOGIN_FAILED',
            entityType: 'auth',
            entityId: email,
            ipAddress: ip,
          });
          sendError(
            res,
            401,
            'INVALID_CREDENTIALS',
            'Email hoặc mật khẩu không chính xác, hoặc tài khoản đã bị khóa.'
          );
          return;
        }

        const sess = createSession(
          db,
          Number(userRow.id),
          ip,
          String(req.headers['user-agent'] || '')
        );
        setSessionCookie(res, sess.sessionId);

        writeAuditLog(db, {
          userId: Number(userRow.id),
          userEmail: String(userRow.email),
          action: 'LOGIN_SUCCESS',
          entityType: 'auth',
          entityId: Number(userRow.id),
          ipAddress: ip,
        });

        sendJson(res, 200, {
          ok: true,
          data: {
            user: {
              id: Number(userRow.id),
              email: String(userRow.email),
              fullName: String(userRow.full_name),
              roleCode: String(userRow.role_code),
              roleName: String(userRow.role_name),
            },
            csrfToken: sess.csrfToken,
            expiresAt: sess.expiresAt,
          },
        });
        return;
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const user = getAuthenticatedUser(db, req);
        if (user) {
          db.prepare(`DELETE FROM sessions WHERE id = ?`).run(user.sessionId);
          writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'LOGOUT',
            entityType: 'auth',
            entityId: user.id,
            ipAddress: ip,
          });
        }
        clearSessionCookie(res);
        sendJson(res, 200, { ok: true, data: { loggedOut: true } });
        return;
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const user = getAuthenticatedUser(db, req);
        if (!user) {
          sendError(res, 401, 'UNAUTHORIZED', 'Chưa đăng nhập.');
          return;
        }
        sendJson(res, 200, {
          ok: true,
          data: {
            user: {
              id: user.id,
              email: user.email,
              fullName: user.fullName,
              roleCode: user.roleCode,
              roleName: user.roleName,
            },
            csrfToken: user.csrfToken,
          },
        });
        return;
      }

      // =======================================================================
      // 3. PUBLIC WEBSITE APIs (/api/public/*)
      // =======================================================================
      if (pathname === '/api/public/bootstrap' && method === 'GET') {
        const pagesRows = db
          .prepare(`SELECT * FROM pages WHERE status = 'PUBLISHED'`)
          .all() as Record<string, unknown>[];
        const pagesMap: Record<string, unknown> = {};
        for (const p of pagesRows) {
          pagesMap[String(p.page_key)] = {
            title: String(p.title),
            content: JSON.parse(String(p.content_json || '{}')),
            metaTitle: String(p.meta_title || ''),
            metaDescription: String(p.meta_description || ''),
          };
        }

        const projectRows = db
          .prepare(
            `SELECT * FROM projects
             WHERE status = 'PUBLISHED'
             ORDER BY featured DESC, completion_year DESC, id ASC`
          )
          .all() as Record<string, unknown>[];

        const serviceRows = db
          .prepare(
            `SELECT * FROM services
             WHERE status = 'PUBLISHED'
             ORDER BY display_order ASC, id ASC`
          )
          .all() as Record<string, unknown>[];

        const testiRows = db
          .prepare(
            `SELECT * FROM testimonials
             WHERE status = 'PUBLISHED'
             ORDER BY display_order ASC, id ASC`
          )
          .all() as Record<string, unknown>[];

        const activePricing = getActivePriceVersion(db);

        sendJson(res, 200, {
          ok: true,
          data: {
            pages: pagesMap,
            projects: projectRows.map(mapProjectSummary),
            services: serviceRows.map(mapServiceRow),
            testimonials: testiRows.map((t) => ({
              id: Number(t.id),
              clientName: String(t.client_name),
              projectLabel: String(t.project_label),
              quote: String(t.quote),
            })),
            estimatorConfig: activePricing,
          },
        });
        return;
      }

      if (pathname === '/api/public/projects' && method === 'GET') {
        const category = parsedUrl.searchParams.get('category') || 'all';
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();

        let sql = `SELECT * FROM projects WHERE status = 'PUBLISHED'`;
        const params: (string | number)[] = [];
        if (category && category !== 'all') {
          sql += ` AND category = ?`;
          params.push(category);
        }
        if (q) {
          sql += ` AND (lower(name) LIKE ? OR lower(location) LIKE ? OR lower(materials) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        sql += ` ORDER BY featured DESC, completion_year DESC, id ASC`;

        const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
        sendJson(res, 200, {
          ok: true,
          data: { projects: rows.map(mapProjectSummary) },
        });
        return;
      }

      if (pathname.startsWith('/api/public/projects/') && method === 'GET') {
        const slug = decodeURIComponent(
          pathname.slice('/api/public/projects/'.length)
        );
        const wantPreview = parsedUrl.searchParams.get('preview') === '1';

        const row = db
          .prepare(`SELECT * FROM projects WHERE slug = ? LIMIT 1`)
          .get(slug) as Record<string, unknown> | undefined;

        if (!row) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy công trình yêu cầu.');
          return;
        }

        let isPreviewAuthorized = false;
        if (String(row.status) !== 'PUBLISHED') {
          const authUser = getAuthenticatedUser(db, req);
          if (
            wantPreview &&
            authUser &&
            ['SUPER_ADMIN', 'CONTENT_EDITOR', 'VIEWER'].includes(authUser.roleCode)
          ) {
            isPreviewAuthorized = true;
          } else {
            sendError(
              res,
              404,
              'NOT_PUBLISHED',
              'Công trình chưa được xuất bản công khai.'
            );
            return;
          }
        }

        const galleryRows = db
          .prepare(
            `SELECT * FROM project_images WHERE project_id = ? ORDER BY sort_order ASC, id ASC`
          )
          .all(Number(row.id)) as Record<string, unknown>[];

        const relatedRows = db
          .prepare(
            `SELECT * FROM projects
             WHERE status = 'PUBLISHED' AND category = ? AND id != ?
             ORDER BY featured DESC, id ASC LIMIT 3`
          )
          .all(String(row.category), Number(row.id)) as Record<string, unknown>[];

        const projectDetail = {
          ...mapProjectSummary(row),
          isPreview: isPreviewAuthorized,
          gallery: galleryRows.map((g) => ({
            id: Number(g.id),
            imageUrl: String(g.image_url),
            caption: String(g.caption || ''),
            role: String(g.image_role),
          })),
          relatedProjects: relatedRows.map(mapProjectSummary),
        };

        sendJson(res, 200, { ok: true, data: { project: projectDetail } });
        return;
      }

      if (pathname.startsWith('/api/public/services/') && method === 'GET') {
        const slug = decodeURIComponent(
          pathname.slice('/api/public/services/'.length)
        );
        const row = db
          .prepare(
            `SELECT * FROM services WHERE slug = ? AND status = 'PUBLISHED' LIMIT 1`
          )
          .get(slug) as Record<string, unknown> | undefined;

        if (!row) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy dịch vụ yêu cầu.');
          return;
        }

        const svc = mapServiceRow(row);
        const relSql =
          svc.relatedCategory && svc.relatedCategory !== 'all'
            ? `SELECT * FROM projects WHERE status = 'PUBLISHED' AND category = ? ORDER BY featured DESC LIMIT 3`
            : `SELECT * FROM projects WHERE status = 'PUBLISHED' ORDER BY featured DESC LIMIT 3`;
        const relRows = (
          svc.relatedCategory && svc.relatedCategory !== 'all'
            ? db.prepare(relSql).all(svc.relatedCategory)
            : db.prepare(relSql).all()
        ) as Record<string, unknown>[];

        sendJson(res, 200, {
          ok: true,
          data: {
            service: {
              ...svc,
              relatedProjects: relRows.map(mapProjectSummary),
            },
          },
        });
        return;
      }

      if (pathname === '/api/public/estimator/calculate' && method === 'POST') {
        const body = await readJsonBody(req);
        const activePricing = getActivePriceVersion(db);
        const calc = calculateEstimate(activePricing, {
          projectType: String(body.projectType || 'can-ho'),
          areaM2: Number(body.areaM2 || 140),
          style: String(body.style || 'modern-tropical'),
          materialGrade: String(body.materialGrade || 'standard-e0'),
          scope: String(body.scope || 'interior-turnkey'),
        });
        sendJson(res, 200, { ok: true, data: calc });
        return;
      }

      if (pathname === '/api/public/leads' && method === 'POST') {
        const rl = checkRateLimit(`public-lead:${ip}`, 8, 10 * 60 * 1000);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          sendError(
            res,
            429,
            'RATE_LIMITED',
            'Bạn đã gửi nhiều yêu cầu liên tiếp. Vui lòng đợi ít phút hoặc gọi trực tiếp Hotline 0909 888 234.'
          );
          return;
        }

        const body = await readJsonBody(req);

        // Honeypot anti-spam trap
        if (body._hp_website && String(body._hp_website).trim() !== '') {
          sendError(res, 400, 'SPAM_DETECTED', 'Yêu cầu không hợp lệ.');
          return;
        }

        const customerName = String(body.customerName || '').trim();
        const phone = normalizePhone(String(body.phone || ''));
        const email = String(body.email || '').trim();
        const projectLocation = String(body.projectLocation || 'TP.HCM').trim();
        const projectType = String(body.projectType || 'Biệt thự / Villa').trim();
        const serviceInterest = String(
          body.serviceInterest || 'Thiết kế & Thi công Nội thất trọn gói'
        ).trim();
        const message = String(body.message || '').trim();
        const preferredDate = String(body.preferredDate || '').trim();
        const officeLocation = String(body.officeLocation || projectLocation).trim();

        const fieldErrors: Record<string, string> = {};
        if (customerName.length < 2 || customerName.length > 100) {
          fieldErrors.customerName = 'Vui lòng nhập họ và tên từ 2 đến 100 ký tự.';
        }
        if (!VN_PHONE_REGEX.test(phone)) {
          fieldErrors.phone =
            'Số điện thoại chưa đúng chuẩn Việt Nam (ví dụ: 0909888234).';
        }
        if (email && !EMAIL_REGEX.test(email)) {
          fieldErrors.email = 'Địa chỉ Email không đúng định dạng.';
        }

        if (Object.keys(fieldErrors).length > 0) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Vui lòng kiểm tra lại thông tin liên hệ.',
            fieldErrors
          );
          return;
        }

        let estimatedBudgetVnd = 0;
        let priceVersionId: number | null = null;
        let estimatorSnapshotJson: string | null = null;
        let source = String(body.source || 'CONTACT_FORM');

        if (body.estimatorInputs && typeof body.estimatorInputs === 'object') {
          const activeVersion = getActivePriceVersion(db);
          const rawEst = body.estimatorInputs as Record<string, unknown>;
          const calc = calculateEstimate(activeVersion, {
            projectType: String(rawEst.projectType || 'can-ho'),
            areaM2: Number(rawEst.areaM2 || 140),
            style: String(rawEst.style || 'modern-tropical'),
            materialGrade: String(rawEst.materialGrade || 'standard-e0'),
            scope: String(rawEst.scope || 'interior-turnkey'),
          });
          estimatedBudgetVnd = calc.estimatedTotalVnd;
          priceVersionId = activeVersion.id;
          estimatorSnapshotJson = JSON.stringify({
            versionCode: activeVersion.versionCode,
            effectiveDate: activeVersion.effectiveDate,
            inputs: calc.inputs,
            estimatedTotalVnd: calc.estimatedTotalVnd,
            rangeMinVnd: calc.rangeMinVnd,
            rangeMaxVnd: calc.rangeMaxVnd,
            discountVnd: calc.discountVnd,
            breakdown: calc.breakdown,
          });
          source = 'COST_ESTIMATOR';
        }

        const seqRow = db
          .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM leads`)
          .get() as { next_id: number };
        const leadCode = `LEAD-2026-${String(seqRow.next_id).padStart(4, '0')}`;
        const nowIso = new Date().toISOString();

        const insertRes = db
          .prepare(
            `INSERT INTO leads (
              lead_code, customer_name, phone, email, project_location, project_type,
              service_interest, estimated_budget_vnd, price_version_id, estimator_inputs_json,
              message, source, status, assigned_to, internal_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', NULL, '', ?, ?)`
          )
          .run(
            leadCode,
            customerName,
            phone,
            email,
            projectLocation,
            projectType,
            serviceInterest,
            estimatedBudgetVnd,
            priceVersionId,
            estimatorSnapshotJson,
            message,
            source,
            nowIso,
            nowIso
          );

        const newLeadId = Number(insertRes.lastInsertRowid);

        db.prepare(
          `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
           VALUES (?, NULL, 'Khách hàng từ Website', 'CREATED', NULL, 'New', ?, ?)`
        ).run(
          newLeadId,
          estimatorSnapshotJson
            ? `Gửi yêu cầu kèm cấu hình Khái toán (${estimatedBudgetVnd.toLocaleString('vi-VN')} VNĐ).`
            : 'Gửi yêu cầu tư vấn trực tiếp từ biểu mẫu liên hệ.',
          nowIso
        );

        let appointmentId: number | null = null;
        if (preferredDate) {
          const apptRes = db
            .prepare(
              `INSERT INTO appointments (lead_id, customer_name, phone, office_location, preferred_date, preferred_slot, status, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
            )
            .run(
              newLeadId,
              customerName,
              phone,
              officeLocation || 'TP.HCM',
              preferredDate,
              String(body.preferredSlot || '09:30 - 11:00'),
              message,
              nowIso
            );
          appointmentId = Number(apptRes.lastInsertRowid);
          db.prepare(
            `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
             VALUES (?, NULL, 'Khách hàng từ Website', 'APPOINTMENT_BOOKED', NULL, ?, ?, ?)`
          ).run(
            newLeadId,
            preferredDate,
            `Đăng ký lịch hẹn tại ${officeLocation || 'TP.HCM'} ngày ${preferredDate}.`,
            nowIso
          );
        }

        sendJson(res, 201, {
          ok: true,
          data: {
            id: newLeadId,
            leadCode,
            appointmentId,
            estimatedBudgetVnd,
            createdAt: nowIso,
            confirmationMessage: `Hồ sơ ${leadCode} đã được lưu thành công vào hệ thống Không Gian Xanh. Kiến trúc sư chủ trì sẽ liên hệ số ${phone} trong giờ làm việc hôm nay.`,
          },
        });
        return;
      }

      if (pathname === '/api/public/appointments' && method === 'POST') {
        const rl = checkRateLimit(`public-appt:${ip}`, 8, 10 * 60 * 1000);
        if (!rl.allowed) {
          sendError(res, 429, 'RATE_LIMITED', 'Vui lòng thử lại sau ít phút.');
          return;
        }
        const body = await readJsonBody(req);
        const customerName = String(body.customerName || '').trim();
        const phone = normalizePhone(String(body.phone || ''));
        const preferredDate = String(body.preferredDate || '').trim();
        const officeLocation = String(body.officeLocation || 'TP.HCM').trim();

        if (customerName.length < 2 || !VN_PHONE_REGEX.test(phone) || !preferredDate) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Vui lòng nhập đầy đủ Họ tên, Số điện thoại hợp lệ và Ngày hẹn.'
          );
          return;
        }

        const nowIso = new Date().toISOString();
        const apptRes = db
          .prepare(
            `INSERT INTO appointments (lead_id, customer_name, phone, office_location, preferred_date, preferred_slot, status, notes, created_at)
             VALUES (NULL, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
          )
          .run(
            customerName,
            phone,
            officeLocation,
            preferredDate,
            String(body.preferredSlot || '09:30 - 11:00'),
            String(body.notes || ''),
            nowIso
          );

        sendJson(res, 201, {
          ok: true,
          data: { appointmentId: Number(apptRes.lastInsertRowid), createdAt: nowIso },
        });
        return;
      }

      // =======================================================================
      // 4. PROTECTED ADMIN DASHBOARD APIs (/api/admin/*)
      // =======================================================================

      // 4.1 Dashboard Overview
      if (pathname === '/api/admin/overview' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const projStats = db
          .prepare(
            `SELECT
               COUNT(*) AS total,
               SUM(CASE WHEN status = 'PUBLISHED' THEN 1 ELSE 0 END) AS published,
               SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) AS draft,
               SUM(CASE WHEN status = 'ARCHIVED' THEN 1 ELSE 0 END) AS archived
             FROM projects`
          )
          .get() as Record<string, number>;

        const leadStats = db
          .prepare(
            `SELECT
               COUNT(*) AS total,
               SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS new_leads,
               SUM(CASE WHEN source = 'COST_ESTIMATOR' THEN 1 ELSE 0 END) AS estimator_leads,
               SUM(CASE WHEN status = 'Won' THEN 1 ELSE 0 END) AS won_leads
             FROM leads`
          )
          .get() as Record<string, number>;

        const apptStats = db
          .prepare(
            `SELECT
               COUNT(*) AS total,
               SUM(CASE WHEN status IN ('Pending','Confirmed') THEN 1 ELSE 0 END) AS upcoming
             FROM appointments`
          )
          .get() as Record<string, number>;

        const funnelRows = db
          .prepare(
            `SELECT status, COUNT(*) AS count FROM leads GROUP BY status`
          )
          .all() as { status: string; count: number }[];

        const categoryRows = db
          .prepare(
            `SELECT category, COUNT(*) AS count FROM projects GROUP BY category`
          )
          .all() as { category: string; count: number }[];

        const recentActivities = db
          .prepare(
            `SELECT la.*, l.lead_code, l.customer_name
             FROM lead_activities la
             JOIN leads l ON l.id = la.lead_id
             ORDER BY la.id DESC LIMIT 8`
          )
          .all();

        const recentAudit = db
          .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 8`)
          .all();

        const activePricing = getActivePriceVersion(db);

        sendJson(res, 200, {
          ok: true,
          data: {
            kpis: {
              totalProjects: Number(projStats.total || 0),
              publishedProjects: Number(projStats.published || 0),
              draftProjects: Number(projStats.draft || 0),
              archivedProjects: Number(projStats.archived || 0),
              totalLeads: Number(leadStats.total || 0),
              newLeads: Number(leadStats.new_leads || 0),
              estimatorLeads: Number(leadStats.estimator_leads || 0),
              wonLeads: Number(leadStats.won_leads || 0),
              upcomingAppointments: Number(apptStats.upcoming || 0),
              activePriceVersion: activePricing.versionCode,
            },
            charts: {
              leadsByStatus: funnelRows,
              projectsByCategory: categoryRows,
            },
            recentLeadActivities: recentActivities,
            recentAuditLogs: recentAudit,
          },
        });
        return;
      }

      // 4.2 Admin Projects CRUD
      if (pathname === '/api/admin/projects' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const statusFilter = parsedUrl.searchParams.get('status') || 'ALL';
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();

        let sql = `SELECT * FROM projects WHERE 1=1`;
        const params: string[] = [];
        if (statusFilter !== 'ALL') {
          sql += ` AND status = ?`;
          params.push(statusFilter);
        }
        if (q) {
          sql += ` AND (lower(name) LIKE ? OR lower(project_code) LIKE ? OR lower(location) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        sql += ` ORDER BY id DESC`;

        const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
        const projects = rows.map((r) => {
          const imgs = db
            .prepare(
              `SELECT * FROM project_images WHERE project_id = ? ORDER BY sort_order ASC`
            )
            .all(Number(r.id));
          return {
            ...mapProjectSummary(r),
            rawFloorPlanUrl: String(r.floor_plan_url || ''),
            gallery: imgs,
          };
        });

        sendJson(res, 200, { ok: true, data: { projects } });
        return;
      }

      if (pathname === '/api/admin/projects' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;

        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const category = String(body.category || 'biet-thu');
        const location = String(body.location || '').trim();
        const areaM2 = Math.max(10, Number(body.areaM2 || 150));
        const completionYear = Number(body.completionYear || 2026);
        const thumbnailUrl = String(body.thumbnailUrl || '').trim();
        const beforeImageUrl = String(body.beforeImageUrl || '').trim();
        const afterImageUrl = String(body.afterImageUrl || '').trim();
        const status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(body.status))
          ? String(body.status)
          : 'DRAFT';

        if (!name || !location || !thumbnailUrl) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Tên công trình, Địa điểm và Ảnh đại diện là bắt buộc.'
          );
          return;
        }

        if (beforeImageUrl && afterImageUrl && beforeImageUrl === afterImageUrl) {
          sendError(
            res,
            422,
            'DUPLICATE_BEFORE_AFTER',
            'Ảnh Trước (Before) và Ảnh Sau (After) không được sử dụng cùng một tệp ảnh.'
          );
          return;
        }

        const baseSlug = slugifyVietnamese(String(body.slug || name));
        const existingSlug = db
          .prepare(`SELECT id FROM projects WHERE slug = ?`)
          .get(baseSlug);
        const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

        const nextSeq = (
          db.prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS n FROM projects`).get() as {
            n: number;
          }
        ).n;
        const projectCode =
          String(body.projectCode || '').trim() ||
          `KGX—${String(nextSeq).padStart(2, '0')}`;
        const nowIso = new Date().toISOString();

        const ins = db
          .prepare(
            `INSERT INTO projects (
              project_code, name, slug, category, location, area_m2, completion_year, completion_status,
              summary, description, design_concept, materials, floor_plan_url, floor_plan_public,
              thumbnail_url, before_image_url, after_image_url, construction_progress_json,
              meta_title, meta_description, status, featured, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            projectCode,
            name,
            finalSlug,
            category,
            location,
            areaM2,
            completionYear,
            String(body.completionStatus || 'Đã bàn giao'),
            String(body.summary || ''),
            String(body.description || ''),
            String(body.designConcept || ''),
            String(body.materials || ''),
            String(body.floorPlanUrl || ''),
            body.floorPlanPublic ? 1 : 0,
            thumbnailUrl,
            beforeImageUrl,
            afterImageUrl,
            JSON.stringify(Array.isArray(body.constructionProgress) ? body.constructionProgress : []),
            String(body.metaTitle || `${name} | Không Gian Xanh`),
            String(body.metaDescription || body.summary || ''),
            status,
            body.featured ? 1 : 0,
            user.id,
            nowIso,
            nowIso
          );

        const newId = Number(ins.lastInsertRowid);
        if (Array.isArray(body.gallery)) {
          const insImg = db.prepare(
            `INSERT INTO project_images (project_id, image_url, caption, image_role, sort_order)
             VALUES (?, ?, ?, 'GALLERY', ?)`
          );
          body.gallery.forEach((g: Record<string, unknown>, idx: number) => {
            if (g && g.imageUrl) {
              insImg.run(newId, String(g.imageUrl), String(g.caption || ''), idx + 1);
            }
          });
        }

        const createdRow = db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .get(newId) as Record<string, unknown>;

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'PROJECT_CREATE',
          entityType: 'projects',
          entityId: newId,
          afterObj: { name, slug: finalSlug, status },
          ipAddress: ip,
        });

        sendJson(res, 201, {
          ok: true,
          data: { project: mapProjectSummary(createdRow) },
        });
        return;
      }

      const projStatusMatch = pathname.match(/^\/api\/admin\/projects\/(\d+)\/status$/);
      if (projStatusMatch && method === 'PATCH') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const projId = Number(projStatusMatch[1]);
        const body = await readJsonBody(req);
        const nextStatus = String(body.status || '');
        if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(nextStatus)) {
          sendError(res, 422, 'VALIDATION_ERROR', 'Trạng thái xuất bản không hợp lệ.');
          return;
        }

        const existing = db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .get(projId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy công trình.');
          return;
        }

        const nowIso = new Date().toISOString();
        db.prepare(`UPDATE projects SET status = ?, updated_at = ? WHERE id = ?`).run(
          nextStatus,
          nowIso,
          projId
        );

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: `PROJECT_STATUS_${nextStatus}`,
          entityType: 'projects',
          entityId: projId,
          beforeObj: { status: existing.status },
          afterObj: { status: nextStatus },
          ipAddress: ip,
        });

        const updated = db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .get(projId) as Record<string, unknown>;
        sendJson(res, 200, { ok: true, data: { project: mapProjectSummary(updated) } });
        return;
      }

      const projItemMatch = pathname.match(/^\/api\/admin\/projects\/(\d+)$/);
      if (projItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const projId = Number(projItemMatch[1]);

        const existing = db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .get(projId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy công trình.');
          return;
        }

        if (method === 'DELETE') {
          db.prepare(`DELETE FROM projects WHERE id = ?`).run(projId);
          writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'PROJECT_DELETE',
            entityType: 'projects',
            entityId: projId,
            beforeObj: { name: existing.name, slug: existing.slug },
            ipAddress: ip,
          });
          sendJson(res, 200, { ok: true, data: { deletedId: projId } });
          return;
        }

        const body = await readJsonBody(req);
        const name = String(body.name ?? existing.name).trim();
        const beforeImageUrl = String(
          body.beforeImageUrl ?? existing.before_image_url
        ).trim();
        const afterImageUrl = String(
          body.afterImageUrl ?? existing.after_image_url
        ).trim();

        if (beforeImageUrl && afterImageUrl && beforeImageUrl === afterImageUrl) {
          sendError(
            res,
            422,
            'DUPLICATE_BEFORE_AFTER',
            'Ảnh Trước và Ảnh Sau phải là hai hình ảnh thực tế khác nhau.'
          );
          return;
        }

        const slug = body.slug
          ? slugifyVietnamese(String(body.slug))
          : String(existing.slug);
        const status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(body.status))
          ? String(body.status)
          : String(existing.status);
        const nowIso = new Date().toISOString();

        db.prepare(
          `UPDATE projects SET
             project_code = ?, name = ?, slug = ?, category = ?, location = ?,
             area_m2 = ?, completion_year = ?, completion_status = ?,
             summary = ?, description = ?, design_concept = ?, materials = ?,
             floor_plan_url = ?, floor_plan_public = ?, thumbnail_url = ?,
             before_image_url = ?, after_image_url = ?, construction_progress_json = ?,
             meta_title = ?, meta_description = ?, status = ?, featured = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          String(body.projectCode ?? existing.project_code),
          name,
          slug,
          String(body.category ?? existing.category),
          String(body.location ?? existing.location),
          Number(body.areaM2 ?? existing.area_m2),
          Number(body.completionYear ?? existing.completion_year),
          String(body.completionStatus ?? existing.completion_status),
          String(body.summary ?? existing.summary),
          String(body.description ?? existing.description),
          String(body.designConcept ?? existing.design_concept),
          String(body.materials ?? existing.materials),
          String(body.floorPlanUrl ?? existing.floor_plan_url),
          body.floorPlanPublic !== undefined
            ? body.floorPlanPublic
              ? 1
              : 0
            : Number(existing.floor_plan_public),
          String(body.thumbnailUrl ?? existing.thumbnail_url),
          beforeImageUrl,
          afterImageUrl,
          Array.isArray(body.constructionProgress)
            ? JSON.stringify(body.constructionProgress)
            : String(existing.construction_progress_json),
          String(body.metaTitle ?? existing.meta_title),
          String(body.metaDescription ?? existing.meta_description),
          status,
          body.featured !== undefined ? (body.featured ? 1 : 0) : Number(existing.featured),
          nowIso,
          projId
        );

        if (Array.isArray(body.gallery)) {
          db.prepare(`DELETE FROM project_images WHERE project_id = ?`).run(projId);
          const insImg = db.prepare(
            `INSERT INTO project_images (project_id, image_url, caption, image_role, sort_order)
             VALUES (?, ?, ?, 'GALLERY', ?)`
          );
          body.gallery.forEach((g: Record<string, unknown>, idx: number) => {
            if (g && g.imageUrl) {
              insImg.run(projId, String(g.imageUrl), String(g.caption || ''), idx + 1);
            }
          });
        }

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'PROJECT_UPDATE',
          entityType: 'projects',
          entityId: projId,
          beforeObj: { name: existing.name, status: existing.status },
          afterObj: { name, status },
          ipAddress: ip,
        });

        const updated = db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .get(projId) as Record<string, unknown>;
        sendJson(res, 200, { ok: true, data: { project: mapProjectSummary(updated) } });
        return;
      }

      // 4.3 Media Library Management
      if (pathname === '/api/admin/media' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;
        const category = parsedUrl.searchParams.get('category') || 'all';
        const rows =
          category !== 'all'
            ? db
                .prepare(`SELECT * FROM media WHERE category = ? ORDER BY id DESC`)
                .all(category)
            : db.prepare(`SELECT * FROM media ORDER BY id DESC`).all();
        sendJson(res, 200, { ok: true, data: { media: rows } });
        return;
      }

      if (pathname === '/api/admin/media' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;

        const body = await readJsonBody(req);
        const filename = String(body.filename || 'image.jpg').trim();
        const altText = String(body.altText || '').trim();
        const category = String(body.category || 'cong-trinh').trim();
        const width = Math.max(1, Number(body.width || 1200));
        const height = Math.max(1, Number(body.height || 800));

        if (!altText) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Vui lòng nhập thẻ mô tả ảnh (Alt Text) phục vụ Accessibility và SEO.'
          );
          return;
        }

        let storedUrl = '';
        let mimeType = 'image/jpeg';
        let fileSize = 0;

        if (body.dataBase64 && typeof body.dataBase64 === 'string') {
          const cleanedB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
          const buf = Buffer.from(cleanedB64, 'base64');
          const check = validateSafeImageBuffer(buf, filename);
          if (!check.valid || !check.mimeType || !check.ext) {
            sendError(
              res,
              422,
              'UNSAFE_FILE',
              check.error || 'Tệp tải lên không hợp lệ.'
            );
            return;
          }
          const safeBase =
            slugifyVietnamese(filename.replace(/\.[^.]+$/, '')) || 'kgx-media';
          const diskName = `${Date.now()}-${safeBase}${check.ext}`;
          fs.writeFileSync(path.join(UPLOADS_DIR, diskName), buf);
          storedUrl = `/uploads/${diskName}`;
          mimeType = check.mimeType;
          fileSize = buf.length;
        } else if (body.externalUrl && typeof body.externalUrl === 'string') {
          const extUrl = body.externalUrl.trim();
          if (!/^https?:\/\//i.test(extUrl)) {
            sendError(res, 422, 'INVALID_URL', 'Đường dẫn ảnh phải bắt đầu bằng https://');
            return;
          }
          storedUrl = extUrl;
          fileSize = Number(body.fileSize || 250000);
        } else {
          sendError(res, 400, 'MISSING_FILE', 'Không có dữ liệu tệp ảnh tải lên.');
          return;
        }

        const nowIso = new Date().toISOString();
        const ins = db
          .prepare(
            `INSERT INTO media (filename, url, mime_type, file_size, width, height, alt_text, category, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            filename,
            storedUrl,
            mimeType,
            fileSize,
            width,
            height,
            altText,
            category,
            user.id,
            nowIso
          );

        const mediaId = Number(ins.lastInsertRowid);
        const created = db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .get(mediaId);

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'MEDIA_UPLOAD',
          entityType: 'media',
          entityId: mediaId,
          afterObj: { filename, url: storedUrl, mimeType, fileSize },
          ipAddress: ip,
        });

        sendJson(res, 201, { ok: true, data: { media: created } });
        return;
      }

      const mediaItemMatch = pathname.match(/^\/api\/admin\/media\/(\d+)$/);
      if (mediaItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const mediaId = Number(mediaItemMatch[1]);
        const existing = db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .get(mediaId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy tệp ảnh.');
          return;
        }

        if (method === 'DELETE') {
          if (String(existing.url).startsWith('/uploads/')) {
            const diskFile = path.join(
              UPLOADS_DIR,
              path.basename(String(existing.url))
            );
            if (fs.existsSync(diskFile)) fs.unlinkSync(diskFile);
          }
          db.prepare(`DELETE FROM media WHERE id = ?`).run(mediaId);
          writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'MEDIA_DELETE',
            entityType: 'media',
            entityId: mediaId,
            beforeObj: existing,
            ipAddress: ip,
          });
          sendJson(res, 200, { ok: true, data: { deletedId: mediaId } });
          return;
        }

        const body = await readJsonBody(req);
        let nextUrl = String(existing.url);
        let nextSize = Number(existing.file_size);
        let nextMime = String(existing.mime_type);

        if (body.dataBase64 && typeof body.dataBase64 === 'string') {
          const cleanedB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
          const buf = Buffer.from(cleanedB64, 'base64');
          const fname = String(body.filename || existing.filename);
          const check = validateSafeImageBuffer(buf, fname);
          if (!check.valid || !check.mimeType || !check.ext) {
            sendError(
              res,
              422,
              'UNSAFE_FILE',
              check.error || 'Tệp thay thế không hợp lệ.'
            );
            return;
          }
          const diskName = `${Date.now()}-replaced${check.ext}`;
          fs.writeFileSync(path.join(UPLOADS_DIR, diskName), buf);
          nextUrl = `/uploads/${diskName}`;
          nextSize = buf.length;
          nextMime = check.mimeType;
        }

        db.prepare(
          `UPDATE media SET alt_text = ?, category = ?, url = ?, file_size = ?, mime_type = ? WHERE id = ?`
        ).run(
          String(body.altText ?? existing.alt_text),
          String(body.category ?? existing.category),
          nextUrl,
          nextSize,
          nextMime,
          mediaId
        );

        const updated = db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .get(mediaId);
        sendJson(res, 200, { ok: true, data: { media: updated } });
        return;
      }

      // 4.4 Services Management
      if (pathname === '/api/admin/services' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;
        const rows = db
          .prepare(`SELECT * FROM services ORDER BY display_order ASC, id ASC`)
          .all() as Record<string, unknown>[];
        sendJson(res, 200, {
          ok: true,
          data: { services: rows.map(mapServiceRow) },
        });
        return;
      }

      if (pathname === '/api/admin/services' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) {
          sendError(res, 422, 'VALIDATION_ERROR', 'Tiêu đề dịch vụ không được trống.');
          return;
        }
        const slug = slugifyVietnamese(String(body.slug || title));
        const nowIso = new Date().toISOString();
        const ins = db
          .prepare(
            `INSERT INTO services (
              title, slug, numeral_code, short_summary, description,
              features_json, process_json, deliverables_json,
              cover_image_url, gallery_json, related_category, display_order, status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`
          )
          .run(
            title,
            slug,
            String(body.numeralCode || '07'),
            String(body.shortSummary || ''),
            String(body.description || ''),
            JSON.stringify(Array.isArray(body.features) ? body.features : []),
            JSON.stringify(Array.isArray(body.processSteps) ? body.processSteps : []),
            JSON.stringify(Array.isArray(body.deliverables) ? body.deliverables : []),
            String(
              body.coverImageUrl ||
                'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1100&q=80'
            ),
            String(body.relatedCategory || 'all'),
            Number(body.displayOrder || 7),
            body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
            nowIso
          );
        const created = db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .get(Number(ins.lastInsertRowid)) as Record<string, unknown>;
        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'SERVICE_CREATE',
          entityType: 'services',
          entityId: Number(ins.lastInsertRowid),
          afterObj: { title, slug },
          ipAddress: ip,
        });
        sendJson(res, 201, { ok: true, data: { service: mapServiceRow(created) } });
        return;
      }

      const svcItemMatch = pathname.match(/^\/api\/admin\/services\/(\d+)$/);
      if (svcItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const allowed: RoleCode[] =
          method === 'DELETE'
            ? ['SUPER_ADMIN']
            : ['SUPER_ADMIN', 'CONTENT_EDITOR'];
        const user = requireRoles(req, res, allowed);
        if (!user) return;
        const svcId = Number(svcItemMatch[1]);
        const existing = db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .get(svcId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy dịch vụ.');
          return;
        }

        if (method === 'DELETE') {
          db.prepare(`DELETE FROM services WHERE id = ?`).run(svcId);
          writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'SERVICE_DELETE',
            entityType: 'services',
            entityId: svcId,
            beforeObj: existing,
            ipAddress: ip,
          });
          sendJson(res, 200, { ok: true, data: { deletedId: svcId } });
          return;
        }

        const body = await readJsonBody(req);
        const nowIso = new Date().toISOString();
        db.prepare(
          `UPDATE services SET
             title = ?, slug = ?, numeral_code = ?, short_summary = ?, description = ?,
             features_json = ?, process_json = ?, deliverables_json = ?,
             cover_image_url = ?, related_category = ?, display_order = ?, status = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          String(body.title ?? existing.title),
          body.slug ? slugifyVietnamese(String(body.slug)) : String(existing.slug),
          String(body.numeralCode ?? existing.numeral_code),
          String(body.shortSummary ?? existing.short_summary),
          String(body.description ?? existing.description),
          Array.isArray(body.features)
            ? JSON.stringify(body.features)
            : String(existing.features_json),
          Array.isArray(body.processSteps)
            ? JSON.stringify(body.processSteps)
            : String(existing.process_json),
          Array.isArray(body.deliverables)
            ? JSON.stringify(body.deliverables)
            : String(existing.deliverables_json),
          String(body.coverImageUrl ?? existing.cover_image_url),
          String(body.relatedCategory ?? existing.related_category),
          Number(body.displayOrder ?? existing.display_order),
          body.status === 'DRAFT' || body.status === 'PUBLISHED'
            ? body.status
            : String(existing.status),
          nowIso,
          svcId
        );

        const updated = db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .get(svcId) as Record<string, unknown>;
        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'SERVICE_UPDATE',
          entityType: 'services',
          entityId: svcId,
          afterObj: { title: updated.title, status: updated.status },
          ipAddress: ip,
        });
        sendJson(res, 200, { ok: true, data: { service: mapServiceRow(updated) } });
        return;
      }

      // 4.5 Leads / CRM Management + CSV Export
      if (pathname === '/api/admin/leads/export.csv' && method === 'GET') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'SALES_CONSULTANT']);
        if (!user) return;

        const rows = db
          .prepare(
            `SELECT l.*, u.full_name AS assigned_name, pv.version_code AS price_version_code
             FROM leads l
             LEFT JOIN users u ON u.id = l.assigned_to
             LEFT JOIN estimator_price_versions pv ON pv.id = l.price_version_id
             ORDER BY l.id DESC`
          )
          .all() as Record<string, unknown>[];

        const header = [
          'Mã Hồ Sơ',
          'Khách Hàng',
          'Số Điện Thoại',
          'Email',
          'Khu Vực',
          'Loại Công Trình',
          'Dịch Vụ Quan Tâm',
          'Ngân Sách Dự Kiến (VNĐ)',
          'Phiên Bản Giá',
          'Trạng Thái CRM',
          'Nhân Viên Phụ Trách',
          'Nguồn',
          'Ngày Tạo',
          'Ghi Chú Khách Hàng',
        ];
        const lines = [header.join(',')];
        for (const r of rows) {
          lines.push(
            [
              csvEscape(r.lead_code),
              csvEscape(r.customer_name),
              csvEscape(r.phone),
              csvEscape(r.email),
              csvEscape(r.project_location),
              csvEscape(r.project_type),
              csvEscape(r.service_interest),
              csvEscape(r.estimated_budget_vnd),
              csvEscape(r.price_version_code || ''),
              csvEscape(r.status),
              csvEscape(r.assigned_name || 'Chưa phân công'),
              csvEscape(r.source),
              csvEscape(r.created_at),
              csvEscape(r.message),
            ].join(',')
          );
        }

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'LEADS_EXPORT_CSV',
          entityType: 'leads',
          entityId: 'all',
          afterObj: { count: rows.length },
          ipAddress: ip,
        });

        setSecurityHeaders(res);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="kgx-leads-crm.csv"'
        );
        // Prepend UTF-8 BOM so Excel renders Vietnamese diacritics properly
        res.end('\uFEFF' + lines.join('\r\n'));
        return;
      }

      if (pathname === '/api/admin/leads' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const statusFilter = parsedUrl.searchParams.get('status') || 'ALL';
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
        const sort = parsedUrl.searchParams.get('sort') || 'newest';

        let sql = `
          SELECT l.*, u.full_name AS assigned_name, pv.version_code AS price_version_code
          FROM leads l
          LEFT JOIN users u ON u.id = l.assigned_to
          LEFT JOIN estimator_price_versions pv ON pv.id = l.price_version_id
          WHERE 1=1
        `;
        const params: string[] = [];
        if (statusFilter !== 'ALL') {
          sql += ` AND l.status = ?`;
          params.push(statusFilter);
        }
        if (q) {
          sql += ` AND (lower(l.customer_name) LIKE ? OR l.phone LIKE ? OR lower(l.lead_code) LIKE ? OR lower(l.project_location) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
        }
        if (sort === 'budget_desc') {
          sql += ` ORDER BY l.estimated_budget_vnd DESC, l.id DESC`;
        } else if (sort === 'oldest') {
          sql += ` ORDER BY l.id ASC`;
        } else {
          sql += ` ORDER BY l.id DESC`;
        }

        const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
        sendJson(res, 200, {
          ok: true,
          data: {
            leads: rows.map((r) => ({
              ...r,
              estimatorSnapshot: r.estimator_inputs_json
                ? JSON.parse(String(r.estimator_inputs_json))
                : null,
            })),
          },
        });
        return;
      }

      const leadItemMatch = pathname.match(/^\/api\/admin\/leads\/(\d+)$/);
      if (leadItemMatch && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;
        const leadId = Number(leadItemMatch[1]);
        const row = db
          .prepare(
            `SELECT l.*, u.full_name AS assigned_name, pv.version_code AS price_version_code
             FROM leads l
             LEFT JOIN users u ON u.id = l.assigned_to
             LEFT JOIN estimator_price_versions pv ON pv.id = l.price_version_id
             WHERE l.id = ?`
          )
          .get(leadId) as Record<string, unknown> | undefined;

        if (!row) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy hồ sơ Lead.');
          return;
        }

        const activities = db
          .prepare(
            `SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY id DESC`
          )
          .all(leadId);

        sendJson(res, 200, {
          ok: true,
          data: {
            lead: {
              ...row,
              estimatorSnapshot: row.estimator_inputs_json
                ? JSON.parse(String(row.estimator_inputs_json))
                : null,
              activities,
            },
          },
        });
        return;
      }

      if (leadItemMatch && method === 'PATCH') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'SALES_CONSULTANT']);
        if (!user) return;
        const leadId = Number(leadItemMatch[1]);

        const existing = db
          .prepare(`SELECT * FROM leads WHERE id = ?`)
          .get(leadId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy hồ sơ Lead.');
          return;
        }

        const body = await readJsonBody(req);
        const validStatuses = [
          'New',
          'Contacted',
          'Qualified',
          'Quotation Sent',
          'Negotiating',
          'Won',
          'Lost',
        ];
        const nextStatus =
          body.status && validStatuses.includes(String(body.status))
            ? String(body.status)
            : String(existing.status);

        const nextAssigned =
          body.assignedTo !== undefined
            ? body.assignedTo === null || body.assignedTo === ''
              ? null
              : Number(body.assignedTo)
            : (existing.assigned_to as number | null);

        const activityNote = String(body.activityNote || '').trim();
        const internalNotes =
          body.internalNotes !== undefined
            ? String(body.internalNotes)
            : String(existing.internal_notes || '');

        const nowIso = new Date().toISOString();

        db.prepare(
          `UPDATE leads
           SET status = ?, assigned_to = ?, internal_notes = ?, updated_at = ?
           WHERE id = ?`
        ).run(nextStatus, nextAssigned, internalNotes, nowIso, leadId);

        // Append-only Lead Activities (never overwrite or delete previous history)
        const insAct = db.prepare(
          `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );

        if (nextStatus !== String(existing.status)) {
          insAct.run(
            leadId,
            user.id,
            user.fullName,
            'STATUS_CHANGE',
            String(existing.status),
            nextStatus,
            activityNote || `Chuyển trạng thái sang ${nextStatus}`,
            nowIso
          );
        }

        if (nextAssigned !== existing.assigned_to) {
          const staffRow = nextAssigned
            ? (db
                .prepare(`SELECT full_name FROM users WHERE id = ?`)
                .get(nextAssigned) as { full_name: string } | undefined)
            : undefined;
          insAct.run(
            leadId,
            user.id,
            user.fullName,
            'ASSIGNED',
            String(existing.assigned_to || 'Chưa phân công'),
            staffRow ? staffRow.full_name : 'Chưa phân công',
            `Phân công xử lý hồ sơ cho: ${staffRow ? staffRow.full_name : 'Chưa phân công'}`,
            nowIso
          );
        }

        if (activityNote && nextStatus === String(existing.status)) {
          insAct.run(
            leadId,
            user.id,
            user.fullName,
            'NOTE_ADDED',
            null,
            null,
            activityNote,
            nowIso
          );
        }

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'LEAD_UPDATE',
          entityType: 'leads',
          entityId: leadId,
          beforeObj: { status: existing.status, assignedTo: existing.assigned_to },
          afterObj: { status: nextStatus, assignedTo: nextAssigned, activityNote },
          ipAddress: ip,
        });

        const updated = db
          .prepare(`SELECT * FROM leads WHERE id = ?`)
          .get(leadId);
        const activities = db
          .prepare(
            `SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY id DESC`
          )
          .all(leadId);

        sendJson(res, 200, {
          ok: true,
          data: { lead: { ...(updated as object), activities } },
        });
        return;
      }

      // 4.6 Appointments Management
      if (pathname === '/api/admin/appointments' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;
        const rows = db
          .prepare(`SELECT * FROM appointments ORDER BY preferred_date ASC, id DESC`)
          .all();
        sendJson(res, 200, { ok: true, data: { appointments: rows } });
        return;
      }

      const apptMatch = pathname.match(/^\/api\/admin\/appointments\/(\d+)$/);
      if (apptMatch && method === 'PATCH') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'SALES_CONSULTANT']);
        if (!user) return;
        const apptId = Number(apptMatch[1]);
        const body = await readJsonBody(req);
        const status = String(body.status || 'Confirmed');
        if (!['Pending', 'Confirmed', 'Completed', 'Cancelled'].includes(status)) {
          sendError(res, 422, 'VALIDATION_ERROR', 'Trạng thái lịch hẹn không hợp lệ.');
          return;
        }
        db.prepare(`UPDATE appointments SET status = ?, notes = COALESCE(?, notes) WHERE id = ?`).run(
          status,
          body.notes !== undefined ? String(body.notes) : null,
          apptId
        );
        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'APPOINTMENT_UPDATE',
          entityType: 'appointments',
          entityId: apptId,
          afterObj: { status },
          ipAddress: ip,
        });
        sendJson(res, 200, { ok: true, data: { id: apptId, status } });
        return;
      }

      // 4.7 Cost Estimator Management & Versioned Pricing
      if (pathname === '/api/admin/estimator' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const active = getActivePriceVersion(db);
        const versionRows = db
          .prepare(
            `SELECT pv.*, u.full_name AS creator_name
             FROM estimator_price_versions pv
             LEFT JOIN users u ON u.id = pv.created_by
             ORDER BY pv.id DESC`
          )
          .all() as Record<string, unknown>[];

        sendJson(res, 200, {
          ok: true,
          data: {
            activeVersion: active,
            history: versionRows.map((r) => ({
              ...mapPriceVersionRow(r),
              creatorName: String(r.creator_name || 'Hệ thống'),
              createdAt: String(r.created_at),
            })),
          },
        });
        return;
      }

      if (pathname === '/api/admin/estimator/versions' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN']);
        if (!user) return;

        const body = await readJsonBody(req);
        const prevVersion = getActivePriceVersion(db);

        const cntRow = db
          .prepare(`SELECT COUNT(*) + 1 AS next_num FROM estimator_price_versions`)
          .get() as { next_num: number };
        const versionCode =
          String(body.versionCode || '').trim() ||
          `KGX-PRC-2026.${String(cntRow.next_num).padStart(2, '0')}`;

        const baseFeeVnd = Math.max(0, Number(body.baseFeeVnd ?? prevVersion.baseFeeVnd));
        const baseDesignPerM2 = Math.max(
          50_000,
          Number(body.baseDesignPerM2 ?? prevVersion.baseDesignPerM2)
        );
        const baseBuildPerM2 = Math.max(
          1_000_000,
          Number(body.baseBuildPerM2 ?? prevVersion.baseBuildPerM2)
        );
        const turnkeyDiscountPct = Math.min(
          100,
          Math.max(0, Number(body.turnkeyDiscountPct ?? prevVersion.turnkeyDiscountPct))
        );
        const effectiveDate =
          String(body.effectiveDate || '').trim() ||
          new Date().toISOString().slice(0, 10);
        const notes = String(
          body.notes || 'Cập nhật bảng đơn giá khái toán từ Admin Dashboard.'
        );

        const typeMultipliers = Array.isArray(body.typeMultipliers)
          ? body.typeMultipliers
          : prevVersion.typeMultipliers;
        const styleMultipliers = Array.isArray(body.styleMultipliers)
          ? body.styleMultipliers
          : prevVersion.styleMultipliers;
        const materialGrades = Array.isArray(body.materialGrades)
          ? body.materialGrades
          : prevVersion.materialGrades;
        const scopeOptions = Array.isArray(body.scopeOptions)
          ? body.scopeOptions
          : prevVersion.scopeOptions;

        const cfg = db
          .prepare(`SELECT id FROM estimator_configurations WHERE config_key = 'default'`)
          .get() as { id: number };

        const nowIso = new Date().toISOString();
        const ins = db
          .prepare(
            `INSERT INTO estimator_price_versions (
              config_id, version_code, base_fee_vnd, base_design_per_m2, base_build_per_m2,
              type_multipliers_json, style_multipliers_json, material_grades_json, scope_options_json,
              turnkey_discount_pct, effective_date, notes, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            cfg.id,
            versionCode,
            baseFeeVnd,
            baseDesignPerM2,
            baseBuildPerM2,
            JSON.stringify(typeMultipliers),
            JSON.stringify(styleMultipliers),
            JSON.stringify(materialGrades),
            JSON.stringify(scopeOptions),
            turnkeyDiscountPct,
            effectiveDate,
            notes,
            user.id,
            nowIso
          );

        const newPvId = Number(ins.lastInsertRowid);
        db.prepare(
          `UPDATE estimator_configurations SET active_version_id = ?, updated_at = ? WHERE id = ?`
        ).run(newPvId, nowIso, cfg.id);

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'ESTIMATOR_PRICE_VERSION_PUBLISH',
          entityType: 'estimator_price_versions',
          entityId: newPvId,
          beforeObj: {
            versionCode: prevVersion.versionCode,
            baseDesignPerM2: prevVersion.baseDesignPerM2,
            baseBuildPerM2: prevVersion.baseBuildPerM2,
            turnkeyDiscountPct: prevVersion.turnkeyDiscountPct,
          },
          afterObj: {
            versionCode,
            baseDesignPerM2,
            baseBuildPerM2,
            turnkeyDiscountPct,
            effectiveDate,
          },
          ipAddress: ip,
        });

        sendJson(res, 201, {
          ok: true,
          data: { activeVersion: getActivePriceVersion(db) },
        });
        return;
      }

      // 4.8 CMS Content & Testimonials
      if (pathname === '/api/admin/content' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const pages = db
          .prepare(`SELECT * FROM pages ORDER BY id ASC`)
          .all() as Record<string, unknown>[];
        const testimonials = db
          .prepare(`SELECT * FROM testimonials ORDER BY display_order ASC, id ASC`)
          .all();

        sendJson(res, 200, {
          ok: true,
          data: {
            pages: pages.map((p) => ({
              id: Number(p.id),
              pageKey: String(p.page_key),
              title: String(p.title),
              content: JSON.parse(String(p.content_json || '{}')),
              metaTitle: String(p.meta_title || ''),
              metaDescription: String(p.meta_description || ''),
              status: String(p.status),
              updatedAt: String(p.updated_at),
            })),
            testimonials,
          },
        });
        return;
      }

      const contentMatch = pathname.match(/^\/api\/admin\/content\/([a-z0-9_-]+)$/);
      if (contentMatch && method === 'PUT') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const pageKey = contentMatch[1];
        const body = await readJsonBody(req);

        const existing = db
          .prepare(`SELECT * FROM pages WHERE page_key = ?`)
          .get(pageKey) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy khối nội dung CMS.');
          return;
        }

        const status =
          body.status === 'DRAFT' || body.status === 'PUBLISHED'
            ? body.status
            : String(existing.status);
        const nowIso = new Date().toISOString();

        db.prepare(
          `UPDATE pages SET title = ?, content_json = ?, meta_title = ?, meta_description = ?, status = ?, updated_by = ?, updated_at = ?
           WHERE page_key = ?`
        ).run(
          String(body.title ?? existing.title),
          body.content ? JSON.stringify(body.content) : String(existing.content_json),
          String(body.metaTitle ?? existing.meta_title),
          String(body.metaDescription ?? existing.meta_description),
          status,
          user.id,
          nowIso,
          pageKey
        );

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'CMS_PAGE_UPDATE',
          entityType: 'pages',
          entityId: pageKey,
          afterObj: { pageKey, status },
          ipAddress: ip,
        });

        sendJson(res, 200, { ok: true, data: { pageKey, status, updatedAt: nowIso } });
        return;
      }

      if (pathname === '/api/admin/testimonials' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'CONTENT_EDITOR']);
        if (!user) return;
        const body = await readJsonBody(req);
        const clientName = String(body.clientName || '').trim();
        const quote = String(body.quote || '').trim();
        if (!clientName || !quote) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Tên khách hàng và nội dung chia sẻ không được trống.'
          );
          return;
        }
        const ins = db
          .prepare(
            `INSERT INTO testimonials (client_name, project_label, quote, display_order, status)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(
            clientName,
            String(body.projectLabel || ''),
            quote,
            Number(body.displayOrder || 1),
            body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED'
          );
        sendJson(res, 201, {
          ok: true,
          data: { id: Number(ins.lastInsertRowid) },
        });
        return;
      }

      // 4.9 Users & RBAC Management
      if (pathname === '/api/admin/users' && method === 'GET') {
        const user = requireRoles(req, res, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if (!user) return;

        const rows = db
          .prepare(
            `SELECT u.id, u.email, u.full_name, u.is_active, u.last_login_at, u.created_at,
                    r.id AS role_id, r.code AS role_code, r.name AS role_name
             FROM users u
             JOIN roles r ON r.id = u.role_id
             ORDER BY u.id ASC`
          )
          .all();
        const roles = db.prepare(`SELECT id, code, name FROM roles ORDER BY id ASC`).all();
        sendJson(res, 200, { ok: true, data: { users: rows, roles } });
        return;
      }

      if (pathname === '/api/admin/users' && method === 'POST') {
        const user = requireRoles(req, res, ['SUPER_ADMIN']);
        if (!user) return;

        const body = await readJsonBody(req);
        const email = String(body.email || '')
          .trim()
          .toLowerCase();
        const fullName = String(body.fullName || '').trim();
        const password = String(body.password || '');
        const roleCode = String(body.roleCode || 'SALES_CONSULTANT');

        if (!EMAIL_REGEX.test(email) || fullName.length < 2 || password.length < 8) {
          sendError(
            res,
            422,
            'VALIDATION_ERROR',
            'Email hợp lệ, Họ tên và Mật khẩu tối thiểu 8 ký tự là bắt buộc.'
          );
          return;
        }

        const roleRow = db
          .prepare(`SELECT id FROM roles WHERE code = ?`)
          .get(roleCode) as { id: number } | undefined;
        if (!roleRow) {
          sendError(res, 422, 'INVALID_ROLE', 'Vai trò không tồn tại.');
          return;
        }

        const dup = db
          .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
          .get(email);
        if (dup) {
          sendError(res, 409, 'DUPLICATE_EMAIL', 'Email này đã tồn tại trong hệ thống.');
          return;
        }

        const nowIso = new Date().toISOString();
        const ins = db
          .prepare(
            `INSERT INTO users (email, full_name, password_hash, role_id, is_active, created_at)
             VALUES (?, ?, ?, ?, 1, ?)`
          )
          .run(email, fullName, hashPassword(password), roleRow.id, nowIso);

        const newUserId = Number(ins.lastInsertRowid);
        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'USER_CREATE',
          entityType: 'users',
          entityId: newUserId,
          afterObj: { email, fullName, roleCode },
          ipAddress: ip,
        });

        sendJson(res, 201, { ok: true, data: { id: newUserId, email, fullName, roleCode } });
        return;
      }

      const userMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
      if (userMatch && method === 'PATCH') {
        const user = requireRoles(req, res, ['SUPER_ADMIN']);
        if (!user) return;
        const targetId = Number(userMatch[1]);
        const body = await readJsonBody(req);

        const existing = db
          .prepare(`SELECT * FROM users WHERE id = ?`)
          .get(targetId) as Record<string, unknown> | undefined;
        if (!existing) {
          sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy nhân sự.');
          return;
        }

        let nextRoleId = Number(existing.role_id);
        if (body.roleCode) {
          const r = db
            .prepare(`SELECT id FROM roles WHERE code = ?`)
            .get(String(body.roleCode)) as { id: number } | undefined;
          if (r) nextRoleId = r.id;
        }

        const nextActive =
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(existing.is_active);

        if (targetId === user.id && nextActive === 0) {
          sendError(
            res,
            400,
            'SELF_LOCKOUT',
            'Không thể tự khóa tài khoản Super Admin đang đăng nhập.'
          );
          return;
        }

        db.prepare(`UPDATE users SET role_id = ?, is_active = ? WHERE id = ?`).run(
          nextRoleId,
          nextActive,
          targetId
        );

        if (nextActive === 0) {
          db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetId);
        }

        writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'USER_UPDATE_RBAC',
          entityType: 'users',
          entityId: targetId,
          afterObj: { roleId: nextRoleId, isActive: nextActive },
          ipAddress: ip,
        });

        sendJson(res, 200, {
          ok: true,
          data: { id: targetId, roleId: nextRoleId, isActive: Boolean(nextActive) },
        });
        return;
      }

      // 4.10 Audit Logs
      if (pathname === '/api/admin/audit-logs' && method === 'GET') {
        const user = requireRoles(req, res, ['SUPER_ADMIN', 'VIEWER']);
        if (!user) return;
        const rows = db
          .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100`)
          .all();
        sendJson(res, 200, { ok: true, data: { auditLogs: rows } });
        return;
      }

      sendError(res, 404, 'API_NOT_FOUND', `Đường dẫn API ${pathname} không tồn tại.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      if (msg === 'INVALID_JSON') {
        sendError(res, 400, 'INVALID_JSON', 'Dữ liệu gửi lên không đúng định dạng JSON.');
        return;
      }
      if (msg === 'PAYLOAD_TOO_LARGE') {
        sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên vượt quá giới hạn cho phép.');
        return;
      }
      console.error('[KGX Server Error]:', err);
      sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Lỗi xử lý phía máy chủ.');
    }
  });

  return { server, db };
}

// Run server directly when invoked as entry point
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const port = Number(process.env.PORT || 4780);
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`========================================================`);
    console.log(`  KHÔNG GIAN XANH (KGX) — PRODUCTION SERVER RUNNING`);
    console.log(`  Public Website  : http://${host}:${port}/`);
    console.log(`  Admin Dashboard : http://${host}:${port}/admin`);
    console.log(`========================================================`);
  });
}
