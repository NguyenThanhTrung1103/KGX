import {
  AppError,
  createAuthService,
  type AuthConfig
} from '../../core-ts/src/index.ts';
import { createApp, type AppDeps, type OperationHandler } from './app.ts';
import type { WorkerBindings } from './env.ts';
import { createAuthHandlers } from './handlers/auth.ts';

function resolveAuthConfig(env: WorkerBindings | undefined): { db: NonNullable<WorkerBindings['DB']>; config: AuthConfig } {
  if (!env?.DB || !env.ACCESS_ISSUER || !env.TRUSTED_ORIGIN || !env.CSRF_SECRET) {
    throw new AppError('DEPENDENCY_TIMEOUT');
  }
  return {
    db: env.DB,
    config: {
      issuer: env.ACCESS_ISSUER,
      trustedOrigin: env.TRUSTED_ORIGIN,
      csrfSecret: env.CSRF_SECRET
    }
  };
}

function runtimeAuthHandlers(): Record<string, OperationHandler> {
  const wrap = (op: 'getCsrf' | 'login' | 'currentAdmin' | 'logout'): OperationHandler => async (c, next) => {
    const { db, config } = resolveAuthConfig(c.env);
    const service = createAuthService({
      db,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() },
      config
    });
    return createAuthHandlers(service)[op]!(c, next);
  };
  return {
    getCsrf: wrap('getCsrf'),
    login: wrap('login'),
    currentAdmin: wrap('currentAdmin'),
    logout: wrap('logout')
  };
}

// Production composition. Principal resolution remains fail-closed (ANONYMOUS) until full runtime binding wiring.
// Logs go to console as single-line JSON (allowlisted fields only).
export const productionDeps: AppDeps = {
  logSink: { write: line => console.log(line) },
  handlers: runtimeAuthHandlers()
};

const app = createApp(productionDeps);

export default { fetch: app.fetch };
