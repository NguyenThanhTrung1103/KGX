import { calculateEstimate, type EstimatorPriceVersionRecord } from './estimator';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ meta: { last_row_id?: number; changes?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

type RoleCode =
  | 'SUPER_ADMIN'
  | 'CONTENT_EDITOR'
  | 'SALES_CONSULTANT'
  | 'VIEWER';

interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  roleCode: RoleCode;
  roleName: string;
  sessionId: string;
  csrfToken: string;
}

const SESSION_COOKIE_NAME = 'kgx_sid';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '0' + hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLen: number): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

async function hashPassword(plainPassword: string): Promise<string> {
  const saltHex = randomHex(16);
  const saltBytes = hexToBytes(saltHex);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(plainPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$100000$${saltHex}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(
  plainPassword: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!iterations || !saltHex || !expectedHex) return false;

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(plainPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const actualHex = bytesToHex(new Uint8Array(bits));
  return constantTimeEqual(actualHex, expectedHex);
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function buildSessionCookie(sessionId: string, isSecure: boolean): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${isSecure ? '; Secure' : ''}`;
}

function buildClearSessionCookie(isSecure: boolean): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${isSecure ? '; Secure' : ''}`;
}

const PREVIEW_MEDIA_MAP: Array<[string, string]> = [
  ['photo-1600210492486-724fe5c67fb0', '/media/hero-lavida.svg'],
  ['photo-1618221195710-dd6b41faaea6', '/media/interior-living.svg'],
  ['photo-1600566753190-17f0baa2a6c3', '/media/villa-courtyard.svg'],
  ['photo-1503387762-592deb58ef4e', '/media/studio-blueprint.svg'],
  ['photo-1600607687939-ce8a6c25118c', '/media/modern-facade.svg'],
  ['photo-1600585154340-be6161a56a0c', '/media/tropical-house.svg'],
  ['photo-1541888946425-d81bb19240f5', '/media/site-construction.svg'],
  ['photo-1598928506311-c55ded91a20c', '/media/bedroom-suite.svg'],
  ['photo-1581094794329-c8112a89af12', '/media/factory-cnc.svg'],
  ['photo-1497366216548-37526070297c', '/media/commercial-office.svg'],
  ['photo-1600210491892-03d54c0aaf87', '/media/kitchen-dining.svg'],
  ['photo-1504307651254-35680f356dfd', '/media/factory-before.svg'],
  ['photo-1600585154526-990dced4db0d', '/media/factory-after.svg'],
  ['photo-1581428982868-e410dd047a90', '/media/craft-detail.svg'],
];

function rewritePreviewMediaUrls(value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('https://images.unsplash.com/')) {
      for (const [id, localPath] of PREVIEW_MEDIA_MAP) {
        if (value.includes(id)) return localPath;
      }
      return '/media/hero-lavida.svg';
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(rewritePreviewMediaUrls);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = rewritePreviewMediaUrls(v);
    }
    return out;
  }
  return value;
}

function jsonResponse(
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(rewritePreviewMediaUrls(payload)), {
    status: statusCode,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

function errorResponse(
  statusCode: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
  extraHeaders?: Record<string, string>
): Response {
  return jsonResponse(
    statusCode,
    {
      ok: false,
      error: { code, message, ...(fields ? { fields } : {}) },
    },
    extraHeaders
  );
}

async function readJsonBody(
  req: Request,
  maxBytes = 10 * 1024 * 1024
): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (!raw) return {};
  if (raw.length > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    throw new Error('INVALID_JSON');
  }
}

function getClientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

function normalizePhone(raw: string): string {
  return raw.replace(/[\s.\-()]/g, '');
}

function slugifyVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const rateBuckets = new Map<string, number[]>();
function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const list = (rateBuckets.get(key) || []).filter((t) => t > cutoff);
  if (list.length >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
    rateBuckets.set(key, list);
    return { allowed: false, retryAfterSec };
  }
  list.push(now);
  rateBuckets.set(key, list);
  return { allowed: true, retryAfterSec: 0 };
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function asciiSlice(buf: Uint8Array, start: number, end: number): string {
  let s = '';
  for (let i = start; i < end && i < buf.length; i++) {
    s += String.fromCharCode(buf[i]);
  }
  return s;
}

function validateSafeImageBytes(
  buf: Uint8Array,
  originalFilename: string
): {
  valid: boolean;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
  ext?: string;
  error?: string;
} {
  const lower = originalFilename.toLowerCase();
  const forbiddenExts = [
    '.exe',
    '.bat',
    '.cmd',
    '.sh',
    '.php',
    '.js',
    '.mjs',
    '.ts',
    '.html',
    '.htm',
    '.svg',
    '.jsp',
    '.asp',
    '.dll',
  ];
  if (forbiddenExts.some((ext) => lower.endsWith(ext))) {
    return {
      valid: false,
      error:
        'Định dạng tệp bị từ chối vì lý do an toàn bảo mật. Chỉ chấp nhận JPG, PNG, WebP hoặc AVIF.',
    };
  }
  if (!buf || buf.length < 12) {
    return { valid: false, error: 'Tệp tải lên rỗng hoặc bị hỏng.' };
  }
  if (buf.length > 6 * 1024 * 1024) {
    return { valid: false, error: 'Dung lượng ảnh vượt quá giới hạn 6MB.' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', ext: '.jpg' };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { valid: true, mimeType: 'image/png', ext: '.png' };
  }
  if (asciiSlice(buf, 0, 4) === 'RIFF' && asciiSlice(buf, 8, 12) === 'WEBP') {
    return { valid: true, mimeType: 'image/webp', ext: '.webp' };
  }
  const ftyp = asciiSlice(buf, 4, 12);
  if (ftyp === 'ftypavif' || ftyp === 'ftypavis') {
    return { valid: true, mimeType: 'image/avif', ext: '.avif' };
  }
  return {
    valid: false,
    error: 'Nội dung nhị phân của tệp không phải là ảnh hợp lệ (JPG/PNG/WebP/AVIF).',
  };
}

function mapPriceVersionRow(
  row: Record<string, unknown>
): EstimatorPriceVersionRecord {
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

async function getActivePriceVersion(
  db: D1Database
): Promise<EstimatorPriceVersionRecord> {
  const row = await db
    .prepare(
      `SELECT pv.*
       FROM estimator_configurations cfg
       JOIN estimator_price_versions pv ON pv.id = cfg.active_version_id
       WHERE cfg.config_key = 'default'
       LIMIT 1`
    )
    .first<Record<string, unknown>>();

  const fallback =
    row ||
    (await db
      .prepare(`SELECT * FROM estimator_price_versions ORDER BY id DESC LIMIT 1`)
      .first<Record<string, unknown>>());

  if (!fallback) {
    throw new Error('MISSING_PRICE_VERSION');
  }
  return mapPriceVersionRow(fallback);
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
    constructionProgress: JSON.parse(
      String(row.construction_progress_json || '[]')
    ),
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

async function writeAuditLog(
  db: D1Database,
  params: {
    userId: number | null;
    userEmail: string;
    action: string;
    entityType: string;
    entityId: string | number;
    beforeObj?: unknown;
    afterObj?: unknown;
    ipAddress?: string;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, before_json, after_json, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      params.userId,
      params.userEmail,
      params.action,
      params.entityType,
      String(params.entityId),
      params.beforeObj !== undefined ? JSON.stringify(params.beforeObj) : null,
      params.afterObj !== undefined ? JSON.stringify(params.afterObj) : null,
      (params.ipAddress || '127.0.0.1').slice(0, 64),
      new Date().toISOString()
    )
    .run();
}

async function getAuthenticatedUser(
  db: D1Database,
  req: Request
): Promise<AuthenticatedUser | null> {
  const cookies = parseCookies(req.headers.get('cookie'));
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid) return null;

  const row = await db
    .prepare(
      `SELECT
         s.id AS session_id,
         s.csrf_token,
         s.expires_at,
         u.id AS user_id,
         u.email,
         u.full_name,
         u.is_active,
         r.code AS role_code,
         r.name AS role_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       WHERE s.id = ?`
    )
    .bind(sid)
    .first<Record<string, unknown>>();

  if (!row) return null;
  if (
    !Number(row.is_active) ||
    new Date(String(row.expires_at)).getTime() <= Date.now()
  ) {
    await db.prepare(`DELETE FROM sessions WHERE id = ?`).bind(sid).run();
    return null;
  }

  return {
    id: Number(row.user_id),
    email: String(row.email),
    fullName: String(row.full_name),
    roleCode: String(row.role_code) as RoleCode,
    roleName: String(row.role_name),
    sessionId: String(row.session_id),
    csrfToken: String(row.csrf_token),
  };
}

async function requireRoles(
  db: D1Database,
  req: Request,
  allowedRoles: RoleCode[],
  checkCsrfForWrite = true
): Promise<{ user: AuthenticatedUser } | { response: Response }> {
  const user = await getAuthenticatedUser(db, req);
  if (!user) {
    return {
      response: errorResponse(
        401,
        'UNAUTHORIZED',
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
      ),
    };
  }
  const method = req.method.toUpperCase();
  if (checkCsrfForWrite && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = req.headers.get('x-csrf-token') || '';
    if (!token || !constantTimeEqual(token, user.csrfToken)) {
      return {
        response: errorResponse(
          403,
          'CSRF_INVALID',
          'Mã xác thực bảo mật CSRF không hợp lệ. Vui lòng tải lại trang quản trị.'
        ),
      };
    }
  }
  if (!allowedRoles.includes(user.roleCode)) {
    return {
      response: errorResponse(
        403,
        'FORBIDDEN_ROLE',
        `Vai trò "${user.roleName}" không có quyền thực hiện thao tác này.`
      ),
    };
  }
  return { user };
}

async function serveAssetPath(
  env: Env,
  reqUrl: URL,
  assetPath: string
): Promise<Response> {
  const targetUrl = new URL(assetPath, reqUrl.origin);
  const res = await env.ASSETS.fetch(new Request(targetUrl.toString(), { method: 'GET' }));
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(res.body, {
    status: res.status,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const parsedUrl = new URL(request.url);
      const pathname = parsedUrl.pathname;
      const method = request.method.toUpperCase();
      const ip = getClientIp(request);
      const isHttps = parsedUrl.protocol === 'https:';
      const db = env.DB;

      // 0. Health Check Endpoint (/api/health)
      if (pathname === '/api/health' && method === 'GET') {
        const row = await db
          .prepare(`SELECT COUNT(*) AS cnt FROM projects WHERE status = 'PUBLISHED'`)
          .first<{ cnt: number }>();
        return jsonResponse(200, {
          ok: true,
          status: 'healthy',
          runtime: 'cloudflare-workers-d1',
          service: 'kgx-architecture-studio',
          publishedProjects: Number(row?.cnt || 0),
        });
      }

      // 1. STATIC & SUB-PAGE ROUTES (GET / HEAD)
      if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/')) {
        if (pathname.startsWith('/uploads/')) {
          const blobName = decodeURIComponent(pathname.slice('/uploads/'.length));
          const blob = await db
            .prepare(`SELECT mime_type, data_base64 FROM media_blobs WHERE name = ?`)
            .bind(blobName)
            .first<{ mime_type: string; data_base64: string }>();
          if (blob) {
            const bytes = base64ToUint8Array(blob.data_base64);
            return new Response(bytes, {
              status: 200,
              headers: {
                ...SECURITY_HEADERS,
                'Content-Type': blob.mime_type,
                'Cache-Control': 'public, max-age=31536000, immutable',
              },
            });
          }
        }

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
          return serveAssetPath(env, parsedUrl, '/index.html');
        }
        if (pathname === '/admin' || pathname === '/admin/') {
          return serveAssetPath(env, parsedUrl, '/admin/index.html');
        }
        if (
          pathname === '/mockup' ||
          pathname === '/mockup/' ||
          pathname === '/mockup-v2' ||
          pathname === '/mockup-v2/' ||
          pathname === '/kgx_interior_architecture_editorial_studio_redesign_v2.html'
        ) {
          return serveAssetPath(env, parsedUrl, '/mockup/index.html');
        }
        if (
          pathname === '/mockup-v1' ||
          pathname === '/mockup-v1/' ||
          pathname === '/kgx_interior_architecture_editorial_studio_redesign.html'
        ) {
          return serveAssetPath(env, parsedUrl, '/mockup-v1/index.html');
        }

        const assetRes = await serveAssetPath(env, parsedUrl, pathname);
        if (assetRes.status !== 404) {
          return assetRes;
        }
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy trang yêu cầu.');
      }

      // 2. AUTHENTICATION ROUTES (/api/auth/*)
      if (pathname === '/api/auth/login' && method === 'POST') {
        const rl = checkRateLimit(`login:${ip}`, 12, 15 * 60 * 1000);
        if (!rl.allowed) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            `Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ${rl.retryAfterSec} giây.`,
            undefined,
            { 'Retry-After': String(rl.retryAfterSec) }
          );
        }

        const body = await readJsonBody(request);
        const email = String(body.email || '')
          .trim()
          .toLowerCase();
        const password = String(body.password || '');

        if (!email || !password) {
          return errorResponse(
            400,
            'VALIDATION_ERROR',
            'Vui lòng nhập đầy đủ Email công vụ và Mật khẩu.'
          );
        }

        const userRow = await db
          .prepare(
            `SELECT u.*, r.code AS role_code, r.name AS role_name
             FROM users u
             JOIN roles r ON r.id = u.role_id
             WHERE lower(u.email) = ?`
          )
          .bind(email)
          .first<Record<string, unknown>>();

        const validPw = userRow
          ? await verifyPassword(password, String(userRow.password_hash))
          : false;

        if (!userRow || !Number(userRow.is_active) || !validPw) {
          await writeAuditLog(db, {
            userId: null,
            userEmail: email,
            action: 'LOGIN_FAILED',
            entityType: 'auth',
            entityId: email,
            ipAddress: ip,
          });
          return errorResponse(
            401,
            'INVALID_CREDENTIALS',
            'Email hoặc mật khẩu không chính xác, hoặc tài khoản đã bị khóa.'
          );
        }

        const sessionId = randomHex(32);
        const csrfToken = randomHex(24);
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresAt = new Date(
          now.getTime() + SESSION_TTL_SECONDS * 1000
        ).toISOString();

        await db
          .prepare(`DELETE FROM sessions WHERE expires_at < ?`)
          .bind(nowIso)
          .run();
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            sessionId,
            Number(userRow.id),
            csrfToken,
            ip.slice(0, 64),
            (request.headers.get('user-agent') || '').slice(0, 255),
            expiresAt,
            nowIso
          )
          .run();
        await db
          .prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`)
          .bind(nowIso, Number(userRow.id))
          .run();

        await writeAuditLog(db, {
          userId: Number(userRow.id),
          userEmail: String(userRow.email),
          action: 'LOGIN_SUCCESS',
          entityType: 'auth',
          entityId: Number(userRow.id),
          ipAddress: ip,
        });

        return jsonResponse(
          200,
          {
            ok: true,
            data: {
              user: {
                id: Number(userRow.id),
                email: String(userRow.email),
                fullName: String(userRow.full_name),
                roleCode: String(userRow.role_code),
                roleName: String(userRow.role_name),
              },
              csrfToken,
              expiresAt,
            },
          },
          { 'Set-Cookie': buildSessionCookie(sessionId, isHttps) }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const user = await getAuthenticatedUser(db, request);
        if (user) {
          await db
            .prepare(`DELETE FROM sessions WHERE id = ?`)
            .bind(user.sessionId)
            .run();
          await writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'LOGOUT',
            entityType: 'auth',
            entityId: user.id,
            ipAddress: ip,
          });
        }
        return jsonResponse(
          200,
          { ok: true, data: { loggedOut: true } },
          { 'Set-Cookie': buildClearSessionCookie(isHttps) }
        );
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const user = await getAuthenticatedUser(db, request);
        if (!user) {
          return errorResponse(401, 'UNAUTHORIZED', 'Chưa đăng nhập.');
        }
        return jsonResponse(200, {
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
      }

      // 3. PUBLIC WEBSITE APIs (/api/public/*)
      if (pathname === '/api/public/bootstrap' && method === 'GET') {
        const [pagesRes, projRes, svcRes, testiRes, activePricing] =
          await Promise.all([
            db.prepare(`SELECT * FROM pages WHERE status = 'PUBLISHED'`).all(),
            db
              .prepare(
                `SELECT * FROM projects WHERE status = 'PUBLISHED' ORDER BY featured DESC, completion_year DESC, id ASC`
              )
              .all(),
            db
              .prepare(
                `SELECT * FROM services WHERE status = 'PUBLISHED' ORDER BY display_order ASC, id ASC`
              )
              .all(),
            db
              .prepare(
                `SELECT * FROM testimonials WHERE status = 'PUBLISHED' ORDER BY display_order ASC, id ASC`
              )
              .all(),
            getActivePriceVersion(db),
          ]);

        const pagesMap: Record<string, unknown> = {};
        for (const p of pagesRes.results) {
          pagesMap[String(p.page_key)] = {
            title: String(p.title),
            content: JSON.parse(String(p.content_json || '{}')),
            metaTitle: String(p.meta_title || ''),
            metaDescription: String(p.meta_description || ''),
          };
        }

        return jsonResponse(200, {
          ok: true,
          data: {
            pages: pagesMap,
            projects: projRes.results.map(mapProjectSummary),
            services: svcRes.results.map(mapServiceRow),
            testimonials: testiRes.results.map((t) => ({
              id: Number(t.id),
              clientName: String(t.client_name),
              projectLabel: String(t.project_label),
              quote: String(t.quote),
            })),
            estimatorConfig: activePricing,
          },
        });
      }

      if (pathname === '/api/public/projects' && method === 'GET') {
        const category = parsedUrl.searchParams.get('category') || 'all';
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();

        let sql = `SELECT * FROM projects WHERE status = 'PUBLISHED'`;
        const params: unknown[] = [];
        if (category && category !== 'all') {
          sql += ` AND category = ?`;
          params.push(category);
        }
        if (q) {
          sql += ` AND (lower(name) LIKE ? OR lower(location) LIKE ? OR lower(materials) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        sql += ` ORDER BY featured DESC, completion_year DESC, id ASC`;

        const { results } = await db
          .prepare(sql)
          .bind(...params)
          .all();
        return jsonResponse(200, {
          ok: true,
          data: { projects: results.map(mapProjectSummary) },
        });
      }

      if (pathname.startsWith('/api/public/projects/') && method === 'GET') {
        const slug = decodeURIComponent(
          pathname.slice('/api/public/projects/'.length)
        );
        const wantPreview = parsedUrl.searchParams.get('preview') === '1';

        const row = await db
          .prepare(`SELECT * FROM projects WHERE slug = ? LIMIT 1`)
          .bind(slug)
          .first<Record<string, unknown>>();

        if (!row) {
          return errorResponse(
            404,
            'NOT_FOUND',
            'Không tìm thấy công trình yêu cầu.'
          );
        }

        let isPreviewAuthorized = false;
        if (String(row.status) !== 'PUBLISHED') {
          const authUser = await getAuthenticatedUser(db, request);
          if (
            wantPreview &&
            authUser &&
            ['SUPER_ADMIN', 'CONTENT_EDITOR', 'VIEWER'].includes(authUser.roleCode)
          ) {
            isPreviewAuthorized = true;
          } else {
            return errorResponse(
              404,
              'NOT_PUBLISHED',
              'Công trình chưa được xuất bản công khai.'
            );
          }
        }

        const [galleryRes, relatedRes] = await Promise.all([
          db
            .prepare(
              `SELECT * FROM project_images WHERE project_id = ? ORDER BY sort_order ASC, id ASC`
            )
            .bind(Number(row.id))
            .all(),
          db
            .prepare(
              `SELECT * FROM projects
               WHERE status = 'PUBLISHED' AND category = ? AND id != ?
               ORDER BY featured DESC, id ASC LIMIT 3`
            )
            .bind(String(row.category), Number(row.id))
            .all(),
        ]);

        return jsonResponse(200, {
          ok: true,
          data: {
            project: {
              ...mapProjectSummary(row),
              isPreview: isPreviewAuthorized,
              gallery: galleryRes.results.map((g) => ({
                id: Number(g.id),
                imageUrl: String(g.image_url),
                caption: String(g.caption || ''),
                role: String(g.image_role),
              })),
              relatedProjects: relatedRes.results.map(mapProjectSummary),
            },
          },
        });
      }

      if (pathname.startsWith('/api/public/services/') && method === 'GET') {
        const slug = decodeURIComponent(
          pathname.slice('/api/public/services/'.length)
        );
        const row = await db
          .prepare(
            `SELECT * FROM services WHERE slug = ? AND status = 'PUBLISHED' LIMIT 1`
          )
          .bind(slug)
          .first<Record<string, unknown>>();

        if (!row) {
          return errorResponse(
            404,
            'NOT_FOUND',
            'Không tìm thấy dịch vụ yêu cầu.'
          );
        }

        const svc = mapServiceRow(row);
        const relRes =
          svc.relatedCategory && svc.relatedCategory !== 'all'
            ? await db
                .prepare(
                  `SELECT * FROM projects WHERE status = 'PUBLISHED' AND category = ? ORDER BY featured DESC LIMIT 3`
                )
                .bind(svc.relatedCategory)
                .all()
            : await db
                .prepare(
                  `SELECT * FROM projects WHERE status = 'PUBLISHED' ORDER BY featured DESC LIMIT 3`
                )
                .all();

        return jsonResponse(200, {
          ok: true,
          data: {
            service: {
              ...svc,
              relatedProjects: relRes.results.map(mapProjectSummary),
            },
          },
        });
      }

      if (pathname === '/api/public/estimator/calculate' && method === 'POST') {
        const body = await readJsonBody(request);
        const activePricing = await getActivePriceVersion(db);
        const calc = calculateEstimate(activePricing, {
          projectType: String(body.projectType || 'can-ho'),
          areaM2: Number(body.areaM2 || 140),
          style: String(body.style || 'modern-tropical'),
          materialGrade: String(body.materialGrade || 'standard-e0'),
          scope: String(body.scope || 'interior-turnkey'),
        });
        return jsonResponse(200, { ok: true, data: calc });
      }

      if (pathname === '/api/public/leads' && method === 'POST') {
        const rl = checkRateLimit(`public-lead:${ip}`, 8, 10 * 60 * 1000);
        if (!rl.allowed) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            'Bạn đã gửi nhiều yêu cầu liên tiếp. Vui lòng đợi ít phút hoặc gọi trực tiếp Hotline 0909 888 234.',
            undefined,
            { 'Retry-After': String(rl.retryAfterSec) }
          );
        }

        const body = await readJsonBody(request);
        if (body._hp_website && String(body._hp_website).trim() !== '') {
          return errorResponse(400, 'SPAM_DETECTED', 'Yêu cầu không hợp lệ.');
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
        const officeLocation = String(
          body.officeLocation || projectLocation
        ).trim();

        const fieldErrors: Record<string, string> = {};
        if (customerName.length < 2 || customerName.length > 100) {
          fieldErrors.customerName =
            'Vui lòng nhập họ và tên từ 2 đến 100 ký tự.';
        }
        if (!VN_PHONE_REGEX.test(phone)) {
          fieldErrors.phone =
            'Số điện thoại chưa đúng chuẩn Việt Nam (ví dụ: 0909888234).';
        }
        if (email && !EMAIL_REGEX.test(email)) {
          fieldErrors.email = 'Địa chỉ Email không đúng định dạng.';
        }
        if (Object.keys(fieldErrors).length > 0) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Vui lòng kiểm tra lại thông tin liên hệ.',
            fieldErrors
          );
        }

        let estimatedBudgetVnd = 0;
        let priceVersionId: number | null = null;
        let estimatorSnapshotJson: string | null = null;
        let source = String(body.source || 'CONTACT_FORM');

        if (body.estimatorInputs && typeof body.estimatorInputs === 'object') {
          const activeVersion = await getActivePriceVersion(db);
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

        const seqRow = await db
          .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM leads`)
          .first<{ next_id: number }>();
        const leadCode = `LEAD-2026-${String(seqRow?.next_id || 1).padStart(4, '0')}`;
        const nowIso = new Date().toISOString();

        const insertRes = await db
          .prepare(
            `INSERT INTO leads (
              lead_code, customer_name, phone, email, project_location, project_type,
              service_interest, estimated_budget_vnd, price_version_id, estimator_inputs_json,
              message, source, status, assigned_to, internal_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', NULL, '', ?, ?)`
          )
          .bind(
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
          )
          .run();

        const newLeadId = Number(insertRes.meta.last_row_id);

        await db
          .prepare(
            `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
             VALUES (?, NULL, 'Khách hàng từ Website', 'CREATED', NULL, 'New', ?, ?)`
          )
          .bind(
            newLeadId,
            estimatorSnapshotJson
              ? `Gửi yêu cầu kèm cấu hình Khái toán (${estimatedBudgetVnd.toLocaleString('vi-VN')} VNĐ).`
              : 'Gửi yêu cầu tư vấn trực tiếp từ biểu mẫu liên hệ.',
            nowIso
          )
          .run();

        let appointmentId: number | null = null;
        if (preferredDate) {
          const apptRes = await db
            .prepare(
              `INSERT INTO appointments (lead_id, customer_name, phone, office_location, preferred_date, preferred_slot, status, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
            )
            .bind(
              newLeadId,
              customerName,
              phone,
              officeLocation || 'TP.HCM',
              preferredDate,
              String(body.preferredSlot || '09:30 - 11:00'),
              message,
              nowIso
            )
            .run();
          appointmentId = Number(apptRes.meta.last_row_id);
          await db
            .prepare(
              `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
               VALUES (?, NULL, 'Khách hàng từ Website', 'APPOINTMENT_BOOKED', NULL, ?, ?, ?)`
            )
            .bind(
              newLeadId,
              preferredDate,
              `Đăng ký lịch hẹn tại ${officeLocation || 'TP.HCM'} ngày ${preferredDate}.`,
              nowIso
            )
            .run();
        }

        return jsonResponse(201, {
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
      }

      if (pathname === '/api/public/appointments' && method === 'POST') {
        const rl = checkRateLimit(`public-appt:${ip}`, 8, 10 * 60 * 1000);
        if (!rl.allowed) {
          return errorResponse(
            429,
            'RATE_LIMITED',
            'Vui lòng thử lại sau ít phút.'
          );
        }
        const body = await readJsonBody(request);
        const customerName = String(body.customerName || '').trim();
        const phone = normalizePhone(String(body.phone || ''));
        const preferredDate = String(body.preferredDate || '').trim();
        const officeLocation = String(body.officeLocation || 'TP.HCM').trim();

        if (
          customerName.length < 2 ||
          !VN_PHONE_REGEX.test(phone) ||
          !preferredDate
        ) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Vui lòng nhập đầy đủ Họ tên, Số điện thoại hợp lệ và Ngày hẹn.'
          );
        }

        const nowIso = new Date().toISOString();
        const apptRes = await db
          .prepare(
            `INSERT INTO appointments (lead_id, customer_name, phone, office_location, preferred_date, preferred_slot, status, notes, created_at)
             VALUES (NULL, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
          )
          .bind(
            customerName,
            phone,
            officeLocation,
            preferredDate,
            String(body.preferredSlot || '09:30 - 11:00'),
            String(body.notes || ''),
            nowIso
          )
          .run();

        return jsonResponse(201, {
          ok: true,
          data: {
            appointmentId: Number(apptRes.meta.last_row_id),
            createdAt: nowIso,
          },
        });
      }

      // 4. PROTECTED ADMIN DASHBOARD APIs (/api/admin/*)
      if (pathname === '/api/admin/overview' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const [
          projStats,
          leadStats,
          apptStats,
          funnelRes,
          categoryRes,
          recentActRes,
          recentAuditRes,
          activePricing,
        ] = await Promise.all([
          db
            .prepare(
              `SELECT
                 COUNT(*) AS total,
                 SUM(CASE WHEN status = 'PUBLISHED' THEN 1 ELSE 0 END) AS published,
                 SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) AS draft,
                 SUM(CASE WHEN status = 'ARCHIVED' THEN 1 ELSE 0 END) AS archived
               FROM projects`
            )
            .first<Record<string, number>>(),
          db
            .prepare(
              `SELECT
                 COUNT(*) AS total,
                 SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS new_leads,
                 SUM(CASE WHEN source = 'COST_ESTIMATOR' THEN 1 ELSE 0 END) AS estimator_leads,
                 SUM(CASE WHEN status = 'Won' THEN 1 ELSE 0 END) AS won_leads
               FROM leads`
            )
            .first<Record<string, number>>(),
          db
            .prepare(
              `SELECT
                 COUNT(*) AS total,
                 SUM(CASE WHEN status IN ('Pending','Confirmed') THEN 1 ELSE 0 END) AS upcoming
               FROM appointments`
            )
            .first<Record<string, number>>(),
          db
            .prepare(
              `SELECT status, COUNT(*) AS count FROM leads GROUP BY status`
            )
            .all<{ status: string; count: number }>(),
          db
            .prepare(
              `SELECT category, COUNT(*) AS count FROM projects GROUP BY category`
            )
            .all<{ category: string; count: number }>(),
          db
            .prepare(
              `SELECT la.*, l.lead_code, l.customer_name
               FROM lead_activities la
               JOIN leads l ON l.id = la.lead_id
               ORDER BY la.id DESC LIMIT 8`
            )
            .all(),
          db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 8`).all(),
          getActivePriceVersion(db),
        ]);

        return jsonResponse(200, {
          ok: true,
          data: {
            kpis: {
              totalProjects: Number(projStats?.total || 0),
              publishedProjects: Number(projStats?.published || 0),
              draftProjects: Number(projStats?.draft || 0),
              archivedProjects: Number(projStats?.archived || 0),
              totalLeads: Number(leadStats?.total || 0),
              newLeads: Number(leadStats?.new_leads || 0),
              estimatorLeads: Number(leadStats?.estimator_leads || 0),
              wonLeads: Number(leadStats?.won_leads || 0),
              upcomingAppointments: Number(apptStats?.upcoming || 0),
              activePriceVersion: activePricing.versionCode,
            },
            charts: {
              leadsByStatus: funnelRes.results,
              projectsByCategory: categoryRes.results,
            },
            recentLeadActivities: recentActRes.results,
            recentAuditLogs: recentAuditRes.results,
          },
        });
      }

      if (pathname === '/api/admin/projects' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const statusFilter = parsedUrl.searchParams.get('status') || 'ALL';
        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();

        let sql = `SELECT * FROM projects WHERE 1=1`;
        const params: unknown[] = [];
        if (statusFilter !== 'ALL') {
          sql += ` AND status = ?`;
          params.push(statusFilter);
        }
        if (q) {
          sql += ` AND (lower(name) LIKE ? OR lower(project_code) LIKE ? OR lower(location) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        sql += ` ORDER BY id DESC`;

        const [projRes, imgsRes] = await Promise.all([
          db
            .prepare(sql)
            .bind(...params)
            .all(),
          db
            .prepare(`SELECT * FROM project_images ORDER BY sort_order ASC`)
            .all(),
        ]);

        const imgsByProj = new Map<number, Record<string, unknown>[]>();
        for (const img of imgsRes.results) {
          const pid = Number(img.project_id);
          const arr = imgsByProj.get(pid) || [];
          arr.push(img);
          imgsByProj.set(pid, arr);
        }

        const projects = projRes.results.map((r) => ({
          ...mapProjectSummary(r),
          rawFloorPlanUrl: String(r.floor_plan_url || ''),
          gallery: imgsByProj.get(Number(r.id)) || [],
        }));

        return jsonResponse(200, { ok: true, data: { projects } });
      }

      if (pathname === '/api/admin/projects' && method === 'POST') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;

        const body = await readJsonBody(request);
        const name = String(body.name || '').trim();
        const category = String(body.category || 'biet-thu');
        const location = String(body.location || '').trim();
        const areaM2 = Math.max(10, Number(body.areaM2 || 150));
        const completionYear = Number(body.completionYear || 2026);
        const thumbnailUrl = String(body.thumbnailUrl || '').trim();
        const beforeImageUrl = String(body.beforeImageUrl || '').trim();
        const afterImageUrl = String(body.afterImageUrl || '').trim();
        const status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(
          String(body.status)
        )
          ? String(body.status)
          : 'DRAFT';

        if (!name || !location || !thumbnailUrl) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Tên công trình, Địa điểm và Ảnh đại diện là bắt buộc.'
          );
        }
        if (beforeImageUrl && afterImageUrl && beforeImageUrl === afterImageUrl) {
          return errorResponse(
            422,
            'DUPLICATE_BEFORE_AFTER',
            'Ảnh Trước (Before) và Ảnh Sau (After) không được sử dụng cùng một tệp ảnh.'
          );
        }

        const baseSlug = slugifyVietnamese(String(body.slug || name));
        const existingSlug = await db
          .prepare(`SELECT id FROM projects WHERE slug = ?`)
          .bind(baseSlug)
          .first();
        const finalSlug = existingSlug
          ? `${baseSlug}-${Date.now().toString().slice(-4)}`
          : baseSlug;

        const seqRow = await db
          .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS n FROM projects`)
          .first<{ n: number }>();
        const projectCode =
          String(body.projectCode || '').trim() ||
          `KGX—${String(seqRow?.n || 1).padStart(2, '0')}`;
        const nowIso = new Date().toISOString();

        const ins = await db
          .prepare(
            `INSERT INTO projects (
              project_code, name, slug, category, location, area_m2, completion_year, completion_status,
              summary, description, design_concept, materials, floor_plan_url, floor_plan_public,
              thumbnail_url, before_image_url, after_image_url, construction_progress_json,
              meta_title, meta_description, status, featured, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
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
            JSON.stringify(
              Array.isArray(body.constructionProgress)
                ? body.constructionProgress
                : []
            ),
            String(body.metaTitle || `${name} | Không Gian Xanh`),
            String(body.metaDescription || body.summary || ''),
            status,
            body.featured ? 1 : 0,
            user.id,
            nowIso,
            nowIso
          )
          .run();

        const newId = Number(ins.meta.last_row_id);
        if (Array.isArray(body.gallery)) {
          const stmts: D1PreparedStatement[] = [];
          body.gallery.forEach((g: Record<string, unknown>, idx: number) => {
            if (g && g.imageUrl) {
              stmts.push(
                db
                  .prepare(
                    `INSERT INTO project_images (project_id, image_url, caption, image_role, sort_order)
                     VALUES (?, ?, ?, 'GALLERY', ?)`
                  )
                  .bind(newId, String(g.imageUrl), String(g.caption || ''), idx + 1)
              );
            }
          });
          if (stmts.length > 0) await db.batch(stmts);
        }

        const createdRow = (await db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .bind(newId)
          .first()) as Record<string, unknown>;

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'PROJECT_CREATE',
          entityType: 'projects',
          entityId: newId,
          afterObj: { name, slug: finalSlug, status },
          ipAddress: ip,
        });

        return jsonResponse(201, {
          ok: true,
          data: { project: mapProjectSummary(createdRow) },
        });
      }

      const projStatusMatch = pathname.match(
        /^\/api\/admin\/projects\/(\d+)\/status$/
      );
      if (projStatusMatch && method === 'PATCH') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const projId = Number(projStatusMatch[1]);
        const body = await readJsonBody(request);
        const nextStatus = String(body.status || '');
        if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(nextStatus)) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Trạng thái xuất bản không hợp lệ.'
          );
        }

        const existing = await db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .bind(projId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy công trình.');
        }

        const nowIso = new Date().toISOString();
        await db
          .prepare(`UPDATE projects SET status = ?, updated_at = ? WHERE id = ?`)
          .bind(nextStatus, nowIso, projId)
          .run();

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: `PROJECT_STATUS_${nextStatus}`,
          entityType: 'projects',
          entityId: projId,
          beforeObj: { status: existing.status },
          afterObj: { status: nextStatus },
          ipAddress: ip,
        });

        const updated = (await db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .bind(projId)
          .first()) as Record<string, unknown>;
        return jsonResponse(200, {
          ok: true,
          data: { project: mapProjectSummary(updated) },
        });
      }

      const projItemMatch = pathname.match(/^\/api\/admin\/projects\/(\d+)$/);
      if (projItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const projId = Number(projItemMatch[1]);

        const existing = await db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .bind(projId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy công trình.');
        }

        if (method === 'DELETE') {
          await db
            .prepare(`DELETE FROM projects WHERE id = ?`)
            .bind(projId)
            .run();
          await writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'PROJECT_DELETE',
            entityType: 'projects',
            entityId: projId,
            beforeObj: { name: existing.name, slug: existing.slug },
            ipAddress: ip,
          });
          return jsonResponse(200, { ok: true, data: { deletedId: projId } });
        }

        const body = await readJsonBody(request);
        const name = String(body.name ?? existing.name).trim();
        const beforeImageUrl = String(
          body.beforeImageUrl ?? existing.before_image_url
        ).trim();
        const afterImageUrl = String(
          body.afterImageUrl ?? existing.after_image_url
        ).trim();

        if (beforeImageUrl && afterImageUrl && beforeImageUrl === afterImageUrl) {
          return errorResponse(
            422,
            'DUPLICATE_BEFORE_AFTER',
            'Ảnh Trước và Ảnh Sau phải là hai hình ảnh thực tế khác nhau.'
          );
        }

        const slug = body.slug
          ? slugifyVietnamese(String(body.slug))
          : String(existing.slug);
        const status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(
          String(body.status)
        )
          ? String(body.status)
          : String(existing.status);
        const nowIso = new Date().toISOString();

        await db
          .prepare(
            `UPDATE projects SET
               project_code = ?, name = ?, slug = ?, category = ?, location = ?,
               area_m2 = ?, completion_year = ?, completion_status = ?,
               summary = ?, description = ?, design_concept = ?, materials = ?,
               floor_plan_url = ?, floor_plan_public = ?, thumbnail_url = ?,
               before_image_url = ?, after_image_url = ?, construction_progress_json = ?,
               meta_title = ?, meta_description = ?, status = ?, featured = ?, updated_at = ?
             WHERE id = ?`
          )
          .bind(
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
            body.featured !== undefined
              ? body.featured
                ? 1
                : 0
              : Number(existing.featured),
            nowIso,
            projId
          )
          .run();

        if (Array.isArray(body.gallery)) {
          await db
            .prepare(`DELETE FROM project_images WHERE project_id = ?`)
            .bind(projId)
            .run();
          const stmts: D1PreparedStatement[] = [];
          body.gallery.forEach((g: Record<string, unknown>, idx: number) => {
            if (g && g.imageUrl) {
              stmts.push(
                db
                  .prepare(
                    `INSERT INTO project_images (project_id, image_url, caption, image_role, sort_order)
                     VALUES (?, ?, ?, 'GALLERY', ?)`
                  )
                  .bind(projId, String(g.imageUrl), String(g.caption || ''), idx + 1)
              );
            }
          });
          if (stmts.length > 0) await db.batch(stmts);
        }

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'PROJECT_UPDATE',
          entityType: 'projects',
          entityId: projId,
          beforeObj: { name: existing.name, status: existing.status },
          afterObj: { name, status },
          ipAddress: ip,
        });

        const updated = (await db
          .prepare(`SELECT * FROM projects WHERE id = ?`)
          .bind(projId)
          .first()) as Record<string, unknown>;
        return jsonResponse(200, {
          ok: true,
          data: { project: mapProjectSummary(updated) },
        });
      }

      // 4.3 Media Library Management
      if (pathname === '/api/admin/media' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const category = parsedUrl.searchParams.get('category') || 'all';
        const res =
          category !== 'all'
            ? await db
                .prepare(`SELECT * FROM media WHERE category = ? ORDER BY id DESC`)
                .bind(category)
                .all()
            : await db.prepare(`SELECT * FROM media ORDER BY id DESC`).all();
        return jsonResponse(200, { ok: true, data: { media: res.results } });
      }

      if (pathname === '/api/admin/media' && method === 'POST') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;

        const body = await readJsonBody(request);
        const filename = String(body.filename || 'image.jpg').trim();
        const altText = String(body.altText || '').trim();
        const category = String(body.category || 'cong-trinh').trim();
        const width = Math.max(1, Number(body.width || 1200));
        const height = Math.max(1, Number(body.height || 800));

        if (!altText) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Vui lòng nhập thẻ mô tả ảnh (Alt Text) phục vụ Accessibility và SEO.'
          );
        }

        let storedUrl = '';
        let mimeType = 'image/jpeg';
        let fileSize = 0;
        const nowIso = new Date().toISOString();

        if (body.dataBase64 && typeof body.dataBase64 === 'string') {
          const cleanedB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
          const bytes = base64ToUint8Array(cleanedB64);
          const check = validateSafeImageBytes(bytes, filename);
          if (!check.valid || !check.mimeType || !check.ext) {
            return errorResponse(
              422,
              'UNSAFE_FILE',
              check.error || 'Tệp tải lên không hợp lệ.'
            );
          }
          const safeBase =
            slugifyVietnamese(filename.replace(/\.[^.]+$/, '')) || 'kgx-media';
          const blobName = `${Date.now()}-${safeBase}${check.ext}`;
          await db
            .prepare(
              `INSERT INTO media_blobs (name, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?)`
            )
            .bind(blobName, check.mimeType, cleanedB64, nowIso)
            .run();
          storedUrl = `/uploads/${blobName}`;
          mimeType = check.mimeType;
          fileSize = bytes.length;
        } else if (body.externalUrl && typeof body.externalUrl === 'string') {
          const extUrl = body.externalUrl.trim();
          if (!/^https?:\/\//i.test(extUrl)) {
            return errorResponse(
              422,
              'INVALID_URL',
              'Đường dẫn ảnh phải bắt đầu bằng https://'
            );
          }
          storedUrl = extUrl;
          fileSize = Number(body.fileSize || 250000);
        } else {
          return errorResponse(
            400,
            'MISSING_FILE',
            'Không có dữ liệu tệp ảnh tải lên.'
          );
        }

        const ins = await db
          .prepare(
            `INSERT INTO media (filename, url, mime_type, file_size, width, height, alt_text, category, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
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
          )
          .run();

        const mediaId = Number(ins.meta.last_row_id);
        const created = await db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .bind(mediaId)
          .first();

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'MEDIA_UPLOAD',
          entityType: 'media',
          entityId: mediaId,
          afterObj: { filename, url: storedUrl, mimeType, fileSize },
          ipAddress: ip,
        });

        return jsonResponse(201, { ok: true, data: { media: created } });
      }

      const mediaItemMatch = pathname.match(/^\/api\/admin\/media\/(\d+)$/);
      if (mediaItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const mediaId = Number(mediaItemMatch[1]);
        const existing = await db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .bind(mediaId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy tệp ảnh.');
        }

        if (method === 'DELETE') {
          if (String(existing.url).startsWith('/uploads/')) {
            const bName = String(existing.url).slice('/uploads/'.length);
            await db
              .prepare(`DELETE FROM media_blobs WHERE name = ?`)
              .bind(bName)
              .run();
          }
          await db.prepare(`DELETE FROM media WHERE id = ?`).bind(mediaId).run();
          await writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'MEDIA_DELETE',
            entityType: 'media',
            entityId: mediaId,
            beforeObj: existing,
            ipAddress: ip,
          });
          return jsonResponse(200, { ok: true, data: { deletedId: mediaId } });
        }

        const body = await readJsonBody(request);
        let nextUrl = String(existing.url);
        let nextSize = Number(existing.file_size);
        let nextMime = String(existing.mime_type);

        if (body.dataBase64 && typeof body.dataBase64 === 'string') {
          const cleanedB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
          const bytes = base64ToUint8Array(cleanedB64);
          const fname = String(body.filename || existing.filename);
          const check = validateSafeImageBytes(bytes, fname);
          if (!check.valid || !check.mimeType || !check.ext) {
            return errorResponse(
              422,
              'UNSAFE_FILE',
              check.error || 'Tệp thay thế không hợp lệ.'
            );
          }
          const blobName = `${Date.now()}-replaced${check.ext}`;
          await db
            .prepare(
              `INSERT INTO media_blobs (name, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?)`
            )
            .bind(blobName, check.mimeType, cleanedB64, new Date().toISOString())
            .run();
          nextUrl = `/uploads/${blobName}`;
          nextSize = bytes.length;
          nextMime = check.mimeType;
        }

        await db
          .prepare(
            `UPDATE media SET alt_text = ?, category = ?, url = ?, file_size = ?, mime_type = ? WHERE id = ?`
          )
          .bind(
            String(body.altText ?? existing.alt_text),
            String(body.category ?? existing.category),
            nextUrl,
            nextSize,
            nextMime,
            mediaId
          )
          .run();

        const updated = await db
          .prepare(`SELECT * FROM media WHERE id = ?`)
          .bind(mediaId)
          .first();
        return jsonResponse(200, { ok: true, data: { media: updated } });
      }

      // 4.4 Services Management
      if (pathname === '/api/admin/services' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;
        const { results } = await db
          .prepare(`SELECT * FROM services ORDER BY display_order ASC, id ASC`)
          .all();
        return jsonResponse(200, {
          ok: true,
          data: { services: results.map(mapServiceRow) },
        });
      }

      if (pathname === '/api/admin/services' && method === 'POST') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const body = await readJsonBody(request);
        const title = String(body.title || '').trim();
        if (!title) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Tiêu đề dịch vụ không được trống.'
          );
        }
        const slug = slugifyVietnamese(String(body.slug || title));
        const nowIso = new Date().toISOString();
        const ins = await db
          .prepare(
            `INSERT INTO services (
              title, slug, numeral_code, short_summary, description,
              features_json, process_json, deliverables_json,
              cover_image_url, gallery_json, related_category, display_order, status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?)`
          )
          .bind(
            title,
            slug,
            String(body.numeralCode || '07'),
            String(body.shortSummary || ''),
            String(body.description || ''),
            JSON.stringify(Array.isArray(body.features) ? body.features : []),
            JSON.stringify(
              Array.isArray(body.processSteps) ? body.processSteps : []
            ),
            JSON.stringify(
              Array.isArray(body.deliverables) ? body.deliverables : []
            ),
            String(
              body.coverImageUrl ||
                'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1100&q=80'
            ),
            String(body.relatedCategory || 'all'),
            Number(body.displayOrder || 7),
            body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
            nowIso
          )
          .run();
        const newSvcId = Number(ins.meta.last_row_id);
        const created = (await db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .bind(newSvcId)
          .first()) as Record<string, unknown>;
        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'SERVICE_CREATE',
          entityType: 'services',
          entityId: newSvcId,
          afterObj: { title, slug },
          ipAddress: ip,
        });
        return jsonResponse(201, {
          ok: true,
          data: { service: mapServiceRow(created) },
        });
      }

      const svcItemMatch = pathname.match(/^\/api\/admin\/services\/(\d+)$/);
      if (svcItemMatch && (method === 'PUT' || method === 'DELETE')) {
        const allowed: RoleCode[] =
          method === 'DELETE'
            ? ['SUPER_ADMIN']
            : ['SUPER_ADMIN', 'CONTENT_EDITOR'];
        const guard = await requireRoles(db, request, allowed);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const svcId = Number(svcItemMatch[1]);
        const existing = await db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .bind(svcId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy dịch vụ.');
        }

        if (method === 'DELETE') {
          await db
            .prepare(`DELETE FROM services WHERE id = ?`)
            .bind(svcId)
            .run();
          await writeAuditLog(db, {
            userId: user.id,
            userEmail: user.email,
            action: 'SERVICE_DELETE',
            entityType: 'services',
            entityId: svcId,
            beforeObj: existing,
            ipAddress: ip,
          });
          return jsonResponse(200, { ok: true, data: { deletedId: svcId } });
        }

        const body = await readJsonBody(request);
        const nowIso = new Date().toISOString();
        await db
          .prepare(
            `UPDATE services SET
               title = ?, slug = ?, numeral_code = ?, short_summary = ?, description = ?,
               features_json = ?, process_json = ?, deliverables_json = ?,
               cover_image_url = ?, related_category = ?, display_order = ?, status = ?, updated_at = ?
             WHERE id = ?`
          )
          .bind(
            String(body.title ?? existing.title),
            body.slug
              ? slugifyVietnamese(String(body.slug))
              : String(existing.slug),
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
          )
          .run();

        const updated = (await db
          .prepare(`SELECT * FROM services WHERE id = ?`)
          .bind(svcId)
          .first()) as Record<string, unknown>;
        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'SERVICE_UPDATE',
          entityType: 'services',
          entityId: svcId,
          afterObj: { title: updated.title, status: updated.status },
          ipAddress: ip,
        });
        return jsonResponse(200, {
          ok: true,
          data: { service: mapServiceRow(updated) },
        });
      }

      // 4.5 Leads / CRM Management + CSV Export
      if (pathname === '/api/admin/leads/export.csv' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;

        const { results } = await db
          .prepare(
            `SELECT l.*, u.full_name AS assigned_name, pv.version_code AS price_version_code
             FROM leads l
             LEFT JOIN users u ON u.id = l.assigned_to
             LEFT JOIN estimator_price_versions pv ON pv.id = l.price_version_id
             ORDER BY l.id DESC`
          )
          .all();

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
        for (const r of results) {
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

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'LEADS_EXPORT_CSV',
          entityType: 'leads',
          entityId: 'all',
          afterObj: { count: results.length },
          ipAddress: ip,
        });

        return new Response('\uFEFF' + lines.join('\r\n'), {
          status: 200,
          headers: {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="kgx-leads-crm.csv"',
          },
        });
      }

      if (pathname === '/api/admin/leads' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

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
        const params: unknown[] = [];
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

        const { results } = await db
          .prepare(sql)
          .bind(...params)
          .all();
        return jsonResponse(200, {
          ok: true,
          data: {
            leads: results.map((r) => ({
              ...r,
              estimatorSnapshot: r.estimator_inputs_json
                ? JSON.parse(String(r.estimator_inputs_json))
                : null,
            })),
          },
        });
      }

      const leadItemMatch = pathname.match(/^\/api\/admin\/leads\/(\d+)$/);
      if (leadItemMatch && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;
        const leadId = Number(leadItemMatch[1]);

        const row = await db
          .prepare(
            `SELECT l.*, u.full_name AS assigned_name, pv.version_code AS price_version_code
             FROM leads l
             LEFT JOIN users u ON u.id = l.assigned_to
             LEFT JOIN estimator_price_versions pv ON pv.id = l.price_version_id
             WHERE l.id = ?`
          )
          .bind(leadId)
          .first<Record<string, unknown>>();
        if (!row) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ Lead.');
        }

        const actRes = await db
          .prepare(
            `SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY id DESC`
          )
          .bind(leadId)
          .all();

        return jsonResponse(200, {
          ok: true,
          data: {
            lead: {
              ...row,
              estimatorSnapshot: row.estimator_inputs_json
                ? JSON.parse(String(row.estimator_inputs_json))
                : null,
              activities: actRes.results,
            },
          },
        });
      }

      if (leadItemMatch && method === 'PATCH') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const leadId = Number(leadItemMatch[1]);

        const existing = await db
          .prepare(`SELECT * FROM leads WHERE id = ?`)
          .bind(leadId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ Lead.');
        }

        const body = await readJsonBody(request);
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

        await db
          .prepare(
            `UPDATE leads SET status = ?, assigned_to = ?, internal_notes = ?, updated_at = ? WHERE id = ?`
          )
          .bind(nextStatus, nextAssigned, internalNotes, nowIso, leadId)
          .run();

        if (nextStatus !== String(existing.status)) {
          await db
            .prepare(
              `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
               VALUES (?, ?, ?, 'STATUS_CHANGE', ?, ?, ?, ?)`
            )
            .bind(
              leadId,
              user.id,
              user.fullName,
              String(existing.status),
              nextStatus,
              activityNote || `Chuyển trạng thái sang ${nextStatus}`,
              nowIso
            )
            .run();
        }

        if (nextAssigned !== existing.assigned_to) {
          const staffRow = nextAssigned
            ? await db
                .prepare(`SELECT full_name FROM users WHERE id = ?`)
                .bind(nextAssigned)
                .first<{ full_name: string }>()
            : null;
          await db
            .prepare(
              `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
               VALUES (?, ?, ?, 'ASSIGNED', ?, ?, ?, ?)`
            )
            .bind(
              leadId,
              user.id,
              user.fullName,
              String(existing.assigned_to || 'Chưa phân công'),
              staffRow ? staffRow.full_name : 'Chưa phân công',
              `Phân công xử lý hồ sơ cho: ${staffRow ? staffRow.full_name : 'Chưa phân công'}`,
              nowIso
            )
            .run();
        }

        if (activityNote && nextStatus === String(existing.status)) {
          await db
            .prepare(
              `INSERT INTO lead_activities (lead_id, actor_user_id, actor_name, action_type, old_value, new_value, note, created_at)
               VALUES (?, ?, ?, 'NOTE_ADDED', NULL, NULL, ?, ?)`
            )
            .bind(leadId, user.id, user.fullName, activityNote, nowIso)
            .run();
        }

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'LEAD_UPDATE',
          entityType: 'leads',
          entityId: leadId,
          beforeObj: { status: existing.status, assignedTo: existing.assigned_to },
          afterObj: { status: nextStatus, assignedTo: nextAssigned, activityNote },
          ipAddress: ip,
        });

        const [updated, actRes] = await Promise.all([
          db.prepare(`SELECT * FROM leads WHERE id = ?`).bind(leadId).first(),
          db
            .prepare(
              `SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY id DESC`
            )
            .bind(leadId)
            .all(),
        ]);

        return jsonResponse(200, {
          ok: true,
          data: { lead: { ...(updated as object), activities: actRes.results } },
        });
      }

      // 4.6 Appointments Management
      if (pathname === '/api/admin/appointments' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;
        const { results } = await db
          .prepare(`SELECT * FROM appointments ORDER BY preferred_date ASC, id DESC`)
          .all();
        return jsonResponse(200, { ok: true, data: { appointments: results } });
      }

      const apptMatch = pathname.match(/^\/api\/admin\/appointments\/(\d+)$/);
      if (apptMatch && method === 'PATCH') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const apptId = Number(apptMatch[1]);
        const body = await readJsonBody(request);
        const status = String(body.status || 'Confirmed');
        if (!['Pending', 'Confirmed', 'Completed', 'Cancelled'].includes(status)) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Trạng thái lịch hẹn không hợp lệ.'
          );
        }
        await db
          .prepare(
            `UPDATE appointments SET status = ?, notes = COALESCE(?, notes) WHERE id = ?`
          )
          .bind(
            status,
            body.notes !== undefined ? String(body.notes) : null,
            apptId
          )
          .run();
        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'APPOINTMENT_UPDATE',
          entityType: 'appointments',
          entityId: apptId,
          afterObj: { status },
          ipAddress: ip,
        });
        return jsonResponse(200, { ok: true, data: { id: apptId, status } });
      }

      // 4.7 Cost Estimator Management & Versioned Pricing
      if (pathname === '/api/admin/estimator' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const [active, verRes] = await Promise.all([
          getActivePriceVersion(db),
          db
            .prepare(
              `SELECT pv.*, u.full_name AS creator_name
               FROM estimator_price_versions pv
               LEFT JOIN users u ON u.id = pv.created_by
               ORDER BY pv.id DESC`
            )
            .all(),
        ]);

        return jsonResponse(200, {
          ok: true,
          data: {
            activeVersion: active,
            history: verRes.results.map((r) => ({
              ...mapPriceVersionRow(r),
              creatorName: String(r.creator_name || 'Hệ thống'),
              createdAt: String(r.created_at),
            })),
          },
        });
      }

      if (pathname === '/api/admin/estimator/versions' && method === 'POST') {
        const guard = await requireRoles(db, request, ['SUPER_ADMIN']);
        if ('response' in guard) return guard.response;
        const { user } = guard;

        const body = await readJsonBody(request);
        const prevVersion = await getActivePriceVersion(db);
        const cntRow = await db
          .prepare(`SELECT COUNT(*) + 1 AS next_num FROM estimator_price_versions`)
          .first<{ next_num: number }>();
        const versionCode =
          String(body.versionCode || '').trim() ||
          `KGX-PRC-2026.${String(cntRow?.next_num || 2).padStart(2, '0')}`;

        const baseFeeVnd = Math.max(
          0,
          Number(body.baseFeeVnd ?? prevVersion.baseFeeVnd)
        );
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
          Math.max(
            0,
            Number(body.turnkeyDiscountPct ?? prevVersion.turnkeyDiscountPct)
          )
        );
        const effectiveDate =
          String(body.effectiveDate || '').trim() ||
          new Date().toISOString().slice(0, 10);
        const notes = String(
          body.notes || 'Cập nhật bảng đơn giá khái toán từ Admin Dashboard.'
        );

        const cfg = (await db
          .prepare(
            `SELECT id FROM estimator_configurations WHERE config_key = 'default'`
          )
          .first<{ id: number }>()) as { id: number };
        const nowIso = new Date().toISOString();

        const ins = await db
          .prepare(
            `INSERT INTO estimator_price_versions (
              config_id, version_code, base_fee_vnd, base_design_per_m2, base_build_per_m2,
              type_multipliers_json, style_multipliers_json, material_grades_json, scope_options_json,
              turnkey_discount_pct, effective_date, notes, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            cfg.id,
            versionCode,
            baseFeeVnd,
            baseDesignPerM2,
            baseBuildPerM2,
            JSON.stringify(
              Array.isArray(body.typeMultipliers)
                ? body.typeMultipliers
                : prevVersion.typeMultipliers
            ),
            JSON.stringify(
              Array.isArray(body.styleMultipliers)
                ? body.styleMultipliers
                : prevVersion.styleMultipliers
            ),
            JSON.stringify(
              Array.isArray(body.materialGrades)
                ? body.materialGrades
                : prevVersion.materialGrades
            ),
            JSON.stringify(
              Array.isArray(body.scopeOptions)
                ? body.scopeOptions
                : prevVersion.scopeOptions
            ),
            turnkeyDiscountPct,
            effectiveDate,
            notes,
            user.id,
            nowIso
          )
          .run();

        const newPvId = Number(ins.meta.last_row_id);
        await db
          .prepare(
            `UPDATE estimator_configurations SET active_version_id = ?, updated_at = ? WHERE id = ?`
          )
          .bind(newPvId, nowIso, cfg.id)
          .run();

        await writeAuditLog(db, {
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

        return jsonResponse(201, {
          ok: true,
          data: { activeVersion: await getActivePriceVersion(db) },
        });
      }

      // 4.8 CMS Content & Testimonials
      if (pathname === '/api/admin/content' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const [pagesRes, testiRes] = await Promise.all([
          db.prepare(`SELECT * FROM pages ORDER BY id ASC`).all(),
          db
            .prepare(
              `SELECT * FROM testimonials ORDER BY display_order ASC, id ASC`
            )
            .all(),
        ]);

        return jsonResponse(200, {
          ok: true,
          data: {
            pages: pagesRes.results.map((p) => ({
              id: Number(p.id),
              pageKey: String(p.page_key),
              title: String(p.title),
              content: JSON.parse(String(p.content_json || '{}')),
              metaTitle: String(p.meta_title || ''),
              metaDescription: String(p.meta_description || ''),
              status: String(p.status),
              updatedAt: String(p.updated_at),
            })),
            testimonials: testiRes.results,
          },
        });
      }

      const contentMatch = pathname.match(/^\/api\/admin\/content\/([a-z0-9_-]+)$/);
      if (contentMatch && method === 'PUT') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const pageKey = contentMatch[1];
        const body = await readJsonBody(request);

        const existing = await db
          .prepare(`SELECT * FROM pages WHERE page_key = ?`)
          .bind(pageKey)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(
            404,
            'NOT_FOUND',
            'Không tìm thấy khối nội dung CMS.'
          );
        }

        const status =
          body.status === 'DRAFT' || body.status === 'PUBLISHED'
            ? body.status
            : String(existing.status);
        const nowIso = new Date().toISOString();

        await db
          .prepare(
            `UPDATE pages SET title = ?, content_json = ?, meta_title = ?, meta_description = ?, status = ?, updated_by = ?, updated_at = ?
             WHERE page_key = ?`
          )
          .bind(
            String(body.title ?? existing.title),
            body.content
              ? JSON.stringify(body.content)
              : String(existing.content_json),
            String(body.metaTitle ?? existing.meta_title),
            String(body.metaDescription ?? existing.meta_description),
            status,
            user.id,
            nowIso,
            pageKey
          )
          .run();

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'CMS_PAGE_UPDATE',
          entityType: 'pages',
          entityId: pageKey,
          afterObj: { pageKey, status },
          ipAddress: ip,
        });

        return jsonResponse(200, {
          ok: true,
          data: { pageKey, status, updatedAt: nowIso },
        });
      }

      if (pathname === '/api/admin/testimonials' && method === 'POST') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'CONTENT_EDITOR',
        ]);
        if ('response' in guard) return guard.response;
        const body = await readJsonBody(request);
        const clientName = String(body.clientName || '').trim();
        const quote = String(body.quote || '').trim();
        if (!clientName || !quote) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Tên khách hàng và nội dung chia sẻ không được trống.'
          );
        }
        const ins = await db
          .prepare(
            `INSERT INTO testimonials (client_name, project_label, quote, display_order, status)
             VALUES (?, ?, ?, ?, ?)`
          )
          .bind(
            clientName,
            String(body.projectLabel || ''),
            quote,
            Number(body.displayOrder || 1),
            body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED'
          )
          .run();
        return jsonResponse(201, {
          ok: true,
          data: { id: Number(ins.meta.last_row_id) },
        });
      }

      // 4.9 Users & RBAC Management
      if (pathname === '/api/admin/users' && method === 'GET') {
        const guard = await requireRoles(db, request, [
          'SUPER_ADMIN',
          'SALES_CONSULTANT',
          'VIEWER',
        ]);
        if ('response' in guard) return guard.response;

        const [usersRes, rolesRes] = await Promise.all([
          db
            .prepare(
              `SELECT u.id, u.email, u.full_name, u.is_active, u.last_login_at, u.created_at,
                      r.id AS role_id, r.code AS role_code, r.name AS role_name
               FROM users u
               JOIN roles r ON r.id = u.role_id
               ORDER BY u.id ASC`
            )
            .all(),
          db.prepare(`SELECT id, code, name FROM roles ORDER BY id ASC`).all(),
        ]);
        return jsonResponse(200, {
          ok: true,
          data: { users: usersRes.results, roles: rolesRes.results },
        });
      }

      if (pathname === '/api/admin/users' && method === 'POST') {
        const guard = await requireRoles(db, request, ['SUPER_ADMIN']);
        if ('response' in guard) return guard.response;
        const { user } = guard;

        const body = await readJsonBody(request);
        const email = String(body.email || '')
          .trim()
          .toLowerCase();
        const fullName = String(body.fullName || '').trim();
        const password = String(body.password || '');
        const roleCode = String(body.roleCode || 'SALES_CONSULTANT');

        if (
          !EMAIL_REGEX.test(email) ||
          fullName.length < 2 ||
          password.length < 8
        ) {
          return errorResponse(
            422,
            'VALIDATION_ERROR',
            'Email hợp lệ, Họ tên và Mật khẩu tối thiểu 8 ký tự là bắt buộc.'
          );
        }

        const roleRow = await db
          .prepare(`SELECT id FROM roles WHERE code = ?`)
          .bind(roleCode)
          .first<{ id: number }>();
        if (!roleRow) {
          return errorResponse(422, 'INVALID_ROLE', 'Vai trò không tồn tại.');
        }

        const dup = await db
          .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
          .bind(email)
          .first();
        if (dup) {
          return errorResponse(
            409,
            'DUPLICATE_EMAIL',
            'Email này đã tồn tại trong hệ thống.'
          );
        }

        const nowIso = new Date().toISOString();
        const pwHash = await hashPassword(password);
        const ins = await db
          .prepare(
            `INSERT INTO users (email, full_name, password_hash, role_id, is_active, created_at)
             VALUES (?, ?, ?, ?, 1, ?)`
          )
          .bind(email, fullName, pwHash, roleRow.id, nowIso)
          .run();

        const newUserId = Number(ins.meta.last_row_id);
        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'USER_CREATE',
          entityType: 'users',
          entityId: newUserId,
          afterObj: { email, fullName, roleCode },
          ipAddress: ip,
        });

        return jsonResponse(201, {
          ok: true,
          data: { id: newUserId, email, fullName, roleCode },
        });
      }

      const userMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
      if (userMatch && method === 'PATCH') {
        const guard = await requireRoles(db, request, ['SUPER_ADMIN']);
        if ('response' in guard) return guard.response;
        const { user } = guard;
        const targetId = Number(userMatch[1]);
        const body = await readJsonBody(request);

        const existing = await db
          .prepare(`SELECT * FROM users WHERE id = ?`)
          .bind(targetId)
          .first<Record<string, unknown>>();
        if (!existing) {
          return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy nhân sự.');
        }

        let nextRoleId = Number(existing.role_id);
        if (body.roleCode) {
          const r = await db
            .prepare(`SELECT id FROM roles WHERE code = ?`)
            .bind(String(body.roleCode))
            .first<{ id: number }>();
          if (r) nextRoleId = r.id;
        }

        const nextActive =
          body.isActive !== undefined
            ? body.isActive
              ? 1
              : 0
            : Number(existing.is_active);

        if (targetId === user.id && nextActive === 0) {
          return errorResponse(
            400,
            'SELF_LOCKOUT',
            'Không thể tự khóa tài khoản Super Admin đang đăng nhập.'
          );
        }

        await db
          .prepare(`UPDATE users SET role_id = ?, is_active = ? WHERE id = ?`)
          .bind(nextRoleId, nextActive, targetId)
          .run();

        if (nextActive === 0) {
          await db
            .prepare(`DELETE FROM sessions WHERE user_id = ?`)
            .bind(targetId)
            .run();
        }

        await writeAuditLog(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'USER_UPDATE_RBAC',
          entityType: 'users',
          entityId: targetId,
          afterObj: { roleId: nextRoleId, isActive: nextActive },
          ipAddress: ip,
        });

        return jsonResponse(200, {
          ok: true,
          data: { id: targetId, roleId: nextRoleId, isActive: Boolean(nextActive) },
        });
      }

      // 4.10 Audit Logs
      if (pathname === '/api/admin/audit-logs' && method === 'GET') {
        const guard = await requireRoles(db, request, ['SUPER_ADMIN', 'VIEWER']);
        if ('response' in guard) return guard.response;
        const { results } = await db
          .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100`)
          .all();
        return jsonResponse(200, { ok: true, data: { auditLogs: results } });
      }

      return errorResponse(
        404,
        'API_NOT_FOUND',
        `Đường dẫn API ${pathname} không tồn tại.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      if (msg === 'INVALID_JSON') {
        return errorResponse(
          400,
          'INVALID_JSON',
          'Dữ liệu gửi lên không đúng định dạng JSON.'
        );
      }
      if (msg === 'PAYLOAD_TOO_LARGE') {
        return errorResponse(
          413,
          'PAYLOAD_TOO_LARGE',
          'Dữ liệu gửi lên vượt quá giới hạn cho phép.'
        );
      }
      console.error('[KGX Worker Error]:', err);
      return errorResponse(
        500,
        'INTERNAL_SERVER_ERROR',
        'Lỗi xử lý phía máy chủ.'
      );
    }
  },
};
