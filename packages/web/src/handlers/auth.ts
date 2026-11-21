// WP-03 HTTP handlers for the 4 auth operations (getCsrf, login, currentAdmin, logout).
import { AppError, type AuthService } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

export function createAuthHandlers(auth: AuthService): Record<string, OperationHandler> {
  return {
    getCsrf: async c => {
      const principal = c.get('principal');
      const subject = principal.kind === 'ACCESS_IDENTITY'
        ? principal.subject
        : principal.kind === 'HUMAN_ADMIN' && principal.subject
          ? principal.subject
          : null;
      if (!subject) throw new AppError('AUTH_REQUIRED');
      const { csrfToken, setCookie } = await auth.issuePreAuthCsrf(subject);
      c.header('Set-Cookie', setCookie, { append: true });
      return c.json({ csrfToken }, 200);
    },

    login: async c => {
      const principal = c.get('principal');
      const subject = principal.kind === 'ACCESS_IDENTITY'
        ? principal.subject
        : principal.kind === 'HUMAN_ADMIN' && principal.subject
          ? principal.subject
          : null;
      if (!subject) throw new AppError('AUTH_REQUIRED');

      const { admin, setCookies } = await auth.login({
        subject,
        ...(principal.kind === 'HUMAN_ADMIN' ? { previousSessionId: principal.sessionId } : {}),
        origin: c.req.header('Origin') ?? null,
        csrfHeader: c.req.header('X-CSRF-Token') ?? null,
        cookieHeader: c.req.header('Cookie') ?? null,
        requestId: c.get('requestId')
      });
      for (const cookie of setCookies) c.header('Set-Cookie', cookie, { append: true });
      return c.json(admin, 200);
    },

    currentAdmin: async c => {
      const admin = await auth.getCurrentAdmin(c.get('principal'));
      return c.json(admin, 200);
    },

    logout: async c => {
      const { accepted, id, clearCookie } = await auth.logout({
        principal: c.get('principal'),
        origin: c.req.header('Origin') ?? null,
        csrfHeader: c.req.header('X-CSRF-Token') ?? null,
        requestId: c.get('requestId')
      });
      c.header('Set-Cookie', clearCookie, { append: true });
      return c.json({ accepted, id }, 200);
    }
  };
}
