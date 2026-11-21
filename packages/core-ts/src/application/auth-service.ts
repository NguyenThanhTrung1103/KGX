// WP-03 Auth application service & PrincipalResolver (TDD §B.8, §C.2, RT-03, OWASP #2/#3).
// Manages pre-auth CSRF cookies, opaque kgx_sid sessions (30m idle / 12h absolute),
// exact Origin checks, atomic ADMIN_LOGIN / ADMIN_LOGOUT audit rows, and Service Token allowlist.
import { AppError } from '../domain/errors.ts';
import { ANONYMOUS, type Principal } from '../domain/principal.ts';
import type { Clock, IdGenerator, PrincipalResolver, SqlDatabase, SqlStatement } from '../ports/index.ts';
import type { AccessJwtVerifier } from './access-jwks.ts';
import { constantTimeEqual, hmacSha256B64u, parseCookies, randomTokenB64u, sha256Hex } from './auth-crypto.ts';

const TRANSIENT_DB_ERROR = /SQLITE_BUSY|database is locked|overloaded|queued for too long|Network connection lost|storage.*reset/i;
async function withBusyMap<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (TRANSIENT_DB_ERROR.test(String((err as Error)?.message ?? err))) {
      throw new AppError('DATABASE_BUSY');
    }
    throw err;
  }
}

export const SESSION_COOKIE_NAME = 'kgx_sid';
export const PREAUTH_CSRF_COOKIE_NAME = 'kgx_preauth_csrf';
export const SESSION_IDLE_MS = 30 * 60_000;
export const SESSION_ABSOLUTE_MS = 12 * 3600_000;
export const PREAUTH_CSRF_TTL_SEC = 600;

export interface ServiceTokenCredential {
  readonly id: string;
  readonly clientId: string;
  readonly clientSecret: string;
}

export interface AuthConfig {
  readonly issuer: string;
  readonly trustedOrigin: string;
  readonly csrfSecret: string;
  readonly serviceTokens?: readonly ServiceTokenCredential[];
}

export interface AuditInsertParams {
  adminId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  requestId: string;
  summary: { fields?: string[]; reason?: string };
}

export type AuditStatementBuilder = (
  db: SqlDatabase,
  entry: AuditInsertParams,
  ids: IdGenerator,
  clock: Clock
) => SqlStatement;

export interface AuthServiceDeps {
  db: SqlDatabase;
  clock: Clock;
  ids: IdGenerator;
  config: AuthConfig;
  buildAuditInsert: AuditStatementBuilder;
}

export interface PrincipalResolverDeps {
  db: SqlDatabase;
  clock: Clock;
  verifier: AccessJwtVerifier;
  config: AuthConfig;
}

export interface CsrfResult {
  csrfToken: string;
  setCookie: string;
}

export interface LoginResult {
  admin: { id: string; email: string; csrfToken: string };
  setCookies: string[];
}

export interface AdminInfo {
  id: string;
  email: string;
  csrfToken: string;
}

export interface LogoutResult {
  accepted: true;
  id: string;
  clearCookie: string;
}

export interface AuthService {
  issuePreAuthCsrf(subject: string): Promise<CsrfResult>;
  login(params: {
    subject: string;
    previousSessionId?: string;
    origin: string | null;
    csrfHeader: string | null;
    cookieHeader: string | null;
    requestId: string;
  }): Promise<LoginResult>;
  getCurrentAdmin(principal: Principal): Promise<AdminInfo>;
  logout(params: {
    principal: Principal;
    origin: string | null;
    csrfHeader: string | null;
    requestId: string;
  }): Promise<LogoutResult>;
}

function assertTrustedOrigin(origin: string | null, trustedOrigin: string): void {
  if (!origin || !constantTimeEqual(origin, trustedOrigin)) {
    throw new AppError('ORIGIN_FORBIDDEN');
  }
}

async function deriveSessionCsrf(secret: string, sessionId: string, tokenHash: string): Promise<string> {
  return hmacSha256B64u(secret, `session-csrf:${sessionId}:${tokenHash}`);
}

async function signPreAuthCookie(secret: string, subject: string, csrfToken: string, expiresAtSec: number): Promise<string> {
  const sig = await hmacSha256B64u(secret, `preauth:${subject}:${csrfToken}:${expiresAtSec}`);
  return `${expiresAtSec}.${sig}`;
}

export function createPrincipalResolver(deps: PrincipalResolverDeps): PrincipalResolver {
  const { db, clock, verifier, config } = deps;
  const serviceTokens = config.serviceTokens ?? [];

  return {
    async resolve(request: Request): Promise<Principal> {
      const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
      const clientId = request.headers.get('CF-Access-Client-Id');
      const clientSecret = request.headers.get('CF-Access-Client-Secret');
      const cookies = parseCookies(request.headers.get('Cookie'));
      const rawSid = cookies.get(SESSION_COOKIE_NAME);

      // Anti-mixed-session (RT-03): never allow service token headers combined with browser session cookie.
      if ((clientId || clientSecret) && rawSid) {
        return ANONYMOUS;
      }

      if (!jwt) return ANONYMOUS;
      const claims = await verifier.verify(jwt);
      if (!claims) return ANONYMOUS;

      if (clientId || clientSecret) {
        if (!clientId || !clientSecret) return ANONYMOUS;
        const svc = serviceTokens.find(
          s => constantTimeEqual(s.clientId, clientId) && constantTimeEqual(s.clientSecret, clientSecret)
        );
        if (!svc || !constantTimeEqual(claims.subject, svc.clientId)) return ANONYMOUS;
        return { kind: 'SERVICE_TOKEN', serviceTokenId: svc.id };
      }

      if (claims.isServiceTokenSubject) return ANONYMOUS;

      if (rawSid) {
        const tokenHash = await sha256Hex(rawSid);
        const now = clock.now();
        const row = await db.prepare(
          'SELECT s.id AS session_id, s.admin_id, s.idle_expires_at, s.absolute_expires_at, s.revoked_at ' +
          'FROM sessions s JOIN admin_users a ON a.id = s.admin_id ' +
          'WHERE s.token_hash = ? AND a.identity_issuer = ? AND a.identity_subject = ? AND a.active = 1'
        ).bind(tokenHash, config.issuer, claims.subject).first<{
          session_id: string;
          admin_id: string;
          idle_expires_at: number;
          absolute_expires_at: number;
          revoked_at: number | null;
        }>();

        if (row && row.revoked_at === null && now < row.idle_expires_at && now < row.absolute_expires_at) {
          return { kind: 'HUMAN_ADMIN', adminId: row.admin_id, sessionId: row.session_id, subject: claims.subject };
        }
      }

      return { kind: 'ACCESS_IDENTITY', subject: claims.subject };
    }
  };
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { db, clock, ids, config, buildAuditInsert } = deps;

  return {
    async issuePreAuthCsrf(subject: string): Promise<CsrfResult> {
      const csrfToken = randomTokenB64u(32);
      const expiresAtSec = Math.floor(clock.now() / 1000) + PREAUTH_CSRF_TTL_SEC;
      const cookieVal = await signPreAuthCookie(config.csrfSecret, subject, csrfToken, expiresAtSec);
      const setCookie = `${PREAUTH_CSRF_COOKIE_NAME}=${cookieVal}; HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth; Max-Age=${PREAUTH_CSRF_TTL_SEC}`;
      return { csrfToken, setCookie };
    },

    async login({ subject, previousSessionId, origin, csrfHeader, cookieHeader, requestId }): Promise<LoginResult> {
      assertTrustedOrigin(origin, config.trustedOrigin);

      const cookies = parseCookies(cookieHeader);
      const preAuthVal = cookies.get(PREAUTH_CSRF_COOKIE_NAME);
      if (!csrfHeader || !preAuthVal) throw new AppError('CSRF_INVALID');

      const dot = preAuthVal.indexOf('.');
      if (dot <= 0) throw new AppError('CSRF_INVALID');
      const expSec = Number(preAuthVal.slice(0, dot));
      const nowSec = Math.floor(clock.now() / 1000);
      if (!Number.isFinite(expSec) || nowSec > expSec) throw new AppError('CSRF_INVALID');

      const expected = await signPreAuthCookie(config.csrfSecret, subject, csrfHeader, expSec);
      if (!constantTimeEqual(preAuthVal, expected)) throw new AppError('CSRF_INVALID');

      const admin = await withBusyMap(() =>
        db.prepare(
          'SELECT id, normalized_email FROM admin_users WHERE identity_issuer = ? AND identity_subject = ? AND active = 1'
        ).bind(config.issuer, subject).first<{ id: string; normalized_email: string }>()
      );
      if (!admin) throw new AppError('AUTH_REQUIRED');

      const now = clock.now();
      const sessionId = ids.uuid();
      const rawSessionToken = randomTokenB64u(32);
      const tokenHash = await sha256Hex(rawSessionToken);
      const csrfToken = await deriveSessionCsrf(config.csrfSecret, sessionId, tokenHash);
      const csrfHash = await sha256Hex(csrfToken);

      const batch: SqlStatement[] = [];
      if (previousSessionId) {
        batch.push(
          db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND admin_id = ? AND revoked_at IS NULL')
            .bind(now, previousSessionId, admin.id)
        );
        batch.push(
          buildAuditInsert(
            db,
            {
              adminId: admin.id,
              action: 'ADMIN_SESSION_REVOKED',
              targetType: 'admin_session',
              targetId: previousSessionId,
              requestId,
              summary: { fields: ['session'], reason: 'SESSION_ROTATED' }
            },
            ids,
            clock
          )
        );
      }

      batch.push(
        db.prepare(
          'INSERT INTO sessions(id, admin_id, token_hash, csrf_hash, idle_expires_at, absolute_expires_at, revoked_at, created_at) VALUES(?,?,?,?,?,?,NULL,?)'
        ).bind(sessionId, admin.id, tokenHash, csrfHash, now + SESSION_IDLE_MS, now + SESSION_ABSOLUTE_MS, now)
      );

      batch.push(
        buildAuditInsert(
          db,
          {
            adminId: admin.id,
            action: 'ADMIN_LOGIN',
            targetType: 'admin_session',
            targetId: sessionId,
            requestId,
            summary: { fields: ['session'] }
          },
          ids,
          clock
        )
      );

      await withBusyMap(() => db.batch(batch));

      const sidCookie = `${SESSION_COOKIE_NAME}=${rawSessionToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_ABSOLUTE_MS / 1000)}`;
      const clearPreAuth = `${PREAUTH_CSRF_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth; Max-Age=0`;
      return {
        admin: { id: admin.id, email: admin.normalized_email, csrfToken },
        setCookies: [sidCookie, clearPreAuth]
      };
    },

    async getCurrentAdmin(principal: Principal): Promise<AdminInfo> {
      if (principal.kind !== 'HUMAN_ADMIN') throw new AppError('AUTH_REQUIRED');
      const row = await db.prepare(
        'SELECT a.id, a.normalized_email, s.token_hash FROM sessions s JOIN admin_users a ON a.id = s.admin_id ' +
        'WHERE s.id = ? AND a.id = ? AND s.revoked_at IS NULL AND a.active = 1'
      ).bind(principal.sessionId, principal.adminId).first<{ id: string; normalized_email: string; token_hash: string }>();
      if (!row) throw new AppError('AUTH_REQUIRED');

      const csrfToken = await deriveSessionCsrf(config.csrfSecret, principal.sessionId, row.token_hash);
      return { id: row.id, email: row.normalized_email, csrfToken };
    },

    async logout({ principal, origin, csrfHeader, requestId }): Promise<LogoutResult> {
      if (principal.kind !== 'HUMAN_ADMIN') throw new AppError('AUTH_REQUIRED');
      assertTrustedOrigin(origin, config.trustedOrigin);
      if (!csrfHeader) throw new AppError('CSRF_INVALID');

      const row = await db.prepare(
        'SELECT csrf_hash FROM sessions WHERE id = ? AND admin_id = ? AND revoked_at IS NULL'
      ).bind(principal.sessionId, principal.adminId).first<{ csrf_hash: string }>();
      if (!row) throw new AppError('AUTH_REQUIRED');

      const presentedHash = await sha256Hex(csrfHeader);
      if (!constantTimeEqual(presentedHash, row.csrf_hash)) {
        throw new AppError('CSRF_INVALID');
      }

      const now = clock.now();
      const revokeStmt = db.prepare(
        'UPDATE sessions SET revoked_at = ? WHERE id = ? AND admin_id = ? AND revoked_at IS NULL'
      ).bind(now, principal.sessionId, principal.adminId);

      const auditStmt = buildAuditInsert(
        db,
        {
          adminId: principal.adminId,
          action: 'ADMIN_LOGOUT',
          targetType: 'admin_session',
          targetId: principal.sessionId,
          requestId,
          summary: { fields: ['session'] }
        },
        ids,
        clock
      );

      await db.batch([revokeStmt, auditStmt]);

      const clearCookie = `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
      return { accepted: true, id: principal.sessionId, clearCookie };
    }
  };
}
