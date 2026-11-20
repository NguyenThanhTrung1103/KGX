import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';

export type RoleCode =
  | 'SUPER_ADMIN'
  | 'CONTENT_EDITOR'
  | 'SALES_CONSULTANT'
  | 'VIEWER';

export interface AuthenticatedUser {
  id: number;
  email: string;
  fullName: string;
  roleCode: RoleCode;
  roleName: string;
  sessionId: string;
  csrfToken: string;
}

const SESSION_COOKIE_NAME = 'kgx_sid';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  const expectedBuf = Buffer.from(hexKey, 'hex');
  const actualBuf = crypto.scryptSync(plainPassword, salt, expectedBuf.length);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function setSessionCookie(res: ServerResponse, sessionId: string): void {
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

export function createSession(
  db: DatabaseSync,
  userId: number,
  ipAddress: string,
  userAgent: string
): { sessionId: string; csrfToken: string; expiresAt: string } {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();

  // Purge expired sessions periodically
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(now.toISOString());

  db.prepare(
    `INSERT INTO sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionId,
    userId,
    csrfToken,
    ipAddress.slice(0, 64),
    userAgent.slice(0, 255),
    expiresAt,
    now.toISOString()
  );

  db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).run(
    now.toISOString(),
    userId
  );

  return { sessionId, csrfToken, expiresAt };
}

export function getAuthenticatedUser(
  db: DatabaseSync,
  req: IncomingMessage
): AuthenticatedUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid) return null;

  const row = db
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
    .get(sid) as
    | {
        session_id: string;
        csrf_token: string;
        expires_at: string;
        user_id: number;
        email: string;
        full_name: string;
        is_active: number;
        role_code: RoleCode;
        role_name: string;
      }
    | undefined;

  if (!row) return null;
  if (!row.is_active || new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(sid);
    return null;
  }

  return {
    id: row.user_id,
    email: row.email,
    fullName: row.full_name,
    roleCode: row.role_code,
    roleName: row.role_name,
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
  };
}

export function verifyCsrfToken(req: IncomingMessage, user: AuthenticatedUser): boolean {
  const headerToken = req.headers['x-csrf-token'];
  const token = Array.isArray(headerToken) ? headerToken[0] : headerToken;
  if (!token || typeof token !== 'string') return false;
  const a = Buffer.from(token);
  const b = Buffer.from(user.csrfToken);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Sliding window rate limiter
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = rateBuckets.get(key) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  rateBuckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests(): void {
  rateBuckets.clear();
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyVietnamese(input: string): string {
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

export interface ValidatedImageResult {
  valid: boolean;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
  ext?: string;
  error?: string;
}

/**
 * Inspects actual binary magic bytes to prevent disguised executable/script/SVG XSS uploads.
 */
export function validateSafeImageBuffer(
  buf: Buffer,
  originalFilename: string
): ValidatedImageResult {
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
      error: 'Định dạng tệp bị từ chối vì lý do an toàn bảo mật. Chỉ chấp nhận JPG, PNG, WebP hoặc AVIF.',
    };
  }

  if (!buf || buf.length < 12) {
    return { valid: false, error: 'Tệp tải lên rỗng hoặc bị hỏng.' };
  }

  if (buf.length > 8 * 1024 * 1024) {
    return { valid: false, error: 'Dung lượng ảnh vượt quá giới hạn 8MB.' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', ext: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // WebP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, mimeType: 'image/webp', ext: '.webp' };
  }

  // AVIF: .... "ftypavif" or "ftypavis"
  const ftyp = buf.subarray(4, 12).toString('ascii');
  if (ftyp === 'ftypavif' || ftyp === 'ftypavis') {
    return { valid: true, mimeType: 'image/avif', ext: '.avif' };
  }

  return {
    valid: false,
    error: 'Nội dung nhị phân của tệp không phải là ảnh hợp lệ (JPG/PNG/WebP/AVIF).',
  };
}

export function writeAuditLog(
  db: DatabaseSync,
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
): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, before_json, after_json, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId,
    params.userEmail,
    params.action,
    params.entityType,
    String(params.entityId),
    params.beforeObj !== undefined ? JSON.stringify(params.beforeObj) : null,
    params.afterObj !== undefined ? JSON.stringify(params.afterObj) : null,
    (params.ipAddress || '127.0.0.1').slice(0, 64),
    new Date().toISOString()
  );
}
