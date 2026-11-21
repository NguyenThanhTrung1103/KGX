// WP-03 RT-03 principal-split Origin + sessions.csrf_hash enforcement for HUMAN_ADMIN writes.
import { AppError } from '../domain/errors.ts';
import type { Principal } from '../domain/principal.ts';
import type { Clock, SqlDatabase, WriteSecurityGuard } from '../ports/index.ts';
import { constantTimeEqual, sha256Hex } from './auth-crypto.ts';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface SessionCsrfOriginGuardDeps {
  db: SqlDatabase;
  clock: Clock;
  trustedOrigin: string;
}

export function createSessionCsrfOriginGuard(deps: SessionCsrfOriginGuardDeps): WriteSecurityGuard {
  const { db, clock, trustedOrigin } = deps;

  return {
    async verify(params: {
      operationId: string;
      method: string;
      principal: Principal;
      origin: string | null;
      csrfHeader: string | null;
    }): Promise<void> {
      const { operationId, method, principal, origin, csrfHeader } = params;
      if (!WRITE_METHODS.has(method)) return;
      // login verifies pre-auth CSRF + Origin directly inside authService.login()
      if (operationId === 'login') return;
      // RT-03: SERVICE_TOKEN uses explicit header credentials (no ambient cookie); ANONYMOUS has no session.
      if (principal.kind !== 'HUMAN_ADMIN') return;

      if (!origin || !constantTimeEqual(origin, trustedOrigin)) {
        throw new AppError('ORIGIN_FORBIDDEN');
      }
      if (!csrfHeader) {
        throw new AppError('CSRF_INVALID');
      }

      const now = clock.now();
      const row = await db.prepare(
        'SELECT csrf_hash, revoked_at, idle_expires_at, absolute_expires_at FROM sessions WHERE id = ? AND admin_id = ?'
      ).bind(principal.sessionId, principal.adminId).first<{
        csrf_hash: string;
        revoked_at: number | null;
        idle_expires_at: number;
        absolute_expires_at: number;
      }>();

      if (!row || row.revoked_at !== null || now >= row.idle_expires_at || now >= row.absolute_expires_at) {
        throw new AppError('AUTH_REQUIRED');
      }

      const presentedHash = await sha256Hex(csrfHeader);
      if (!constantTimeEqual(presentedHash, row.csrf_hash)) {
        throw new AppError('CSRF_INVALID');
      }
    }
  };
}
