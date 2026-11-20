import {
  ANONYMOUS,
  AppError,
  createAccessJwksVerifier,
  createAuthService,
  createD1RateLimiter,
  createPrincipalResolver,
  createPublicReadService,
  createSessionCsrfOriginGuard,
  type AuthConfig,
  type ServiceTokenCredential
} from '../../core-ts/src/index.ts';
import { createApp, type AppDeps, type OperationHandler } from './app.ts';
import type { WorkerBindings } from './env.ts';
import { createAuthHandlers } from './handlers/auth.ts';
import { createPublicHandlers } from './handlers/public.ts';

function parseServiceTokens(raw: string | undefined): ServiceTokenCredential[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is ServiceTokenCredential =>
        typeof x === 'object' && x !== null &&
        typeof (x as ServiceTokenCredential).id === 'string' &&
        typeof (x as ServiceTokenCredential).clientId === 'string' &&
        typeof (x as ServiceTokenCredential).clientSecret === 'string'
    );
  } catch {
    return [];
  }
}

function resolveAuthConfig(env: WorkerBindings | undefined): { db: NonNullable<WorkerBindings['DB']>; config: AuthConfig } {
  if (!env?.DB || !env.ACCESS_ISSUER || !env.TRUSTED_ORIGIN || !env.CSRF_SECRET) {
    throw new AppError('DEPENDENCY_TIMEOUT');
  }
  return {
    db: env.DB,
    config: {
      issuer: env.ACCESS_ISSUER,
      trustedOrigin: env.TRUSTED_ORIGIN,
      csrfSecret: env.CSRF_SECRET,
      serviceTokens: parseServiceTokens(env.SERVICE_TOKENS_JSON)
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

function runtimePublicHandlers(): Record<string, OperationHandler> {
  const wrap = (op: 'categories' | 'homepage' | 'listPublicProjects' | 'publicProject'): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.CURSOR_SECRET) {
      throw new AppError('DEPENDENCY_TIMEOUT');
    }
    const service = createPublicReadService({ db: c.env.DB, cursorSecret: c.env.CURSOR_SECRET });
    return createPublicHandlers(service)[op]!(c, next);
  };
  return {
    categories: wrap('categories'),
    homepage: wrap('homepage'),
    listPublicProjects: wrap('listPublicProjects'),
    publicProject: wrap('publicProject')
  };
}

// Production composition descriptor (inspected by release-readiness gate).
export const productionDeps: AppDeps = {
  logSink: { write: line => console.log(line) },
  handlers: {
    ...runtimeAuthHandlers(),
    ...runtimePublicHandlers()
  }
};

function createRuntimeApp(env: WorkerBindings | undefined) {
  const clock = { now: () => Date.now() };
  const logSink = { write: (line: string) => console.log(line) };
  if (!env?.DB || !env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE || !env.TRUSTED_ORIGIN || !env.CSRF_SECRET) {
    // Fail-closed: ANONYMOUS principal when runtime bindings are incomplete.
    return createApp({
      logSink,
      clock,
      principalResolver: { resolve: async () => ANONYMOUS },
      handlers: productionDeps.handlers
    });
  }
  const serviceTokens = parseServiceTokens(env.SERVICE_TOKENS_JSON);
  const subjectAllowlist = (env.ADMIN_SUBJECT_ALLOWLIST ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const verifier = createAccessJwksVerifier({
    issuer: env.ACCESS_ISSUER,
    audience: env.ACCESS_AUDIENCE,
    jwksUrl: env.ACCESS_JWKS_URL ?? `${env.ACCESS_ISSUER.replace(/\/$/, '')}/cdn-cgi/access/certs`,
    subjectAllowlist,
    serviceTokenSubjects: serviceTokens.map(s => s.clientId),
    clock
  });
  const config: AuthConfig = {
    issuer: env.ACCESS_ISSUER,
    trustedOrigin: env.TRUSTED_ORIGIN,
    csrfSecret: env.CSRF_SECRET,
    serviceTokens
  };
  const authService = createAuthService({
    db: env.DB,
    clock,
    ids: { uuid: () => crypto.randomUUID() },
    config
  });
  return createApp({
    logSink,
    clock,
    principalResolver: createPrincipalResolver({ db: env.DB, clock, verifier, config }),
    writeGuard: createSessionCsrfOriginGuard({ db: env.DB, clock, trustedOrigin: env.TRUSTED_ORIGIN }),
    ...(env.RATE_LIMIT_SECRET ? { rateLimiter: createD1RateLimiter({ db: env.DB, clock, secret: env.RATE_LIMIT_SECRET }) } : {}),
    handlers: {
      ...productionDeps.handlers,
      ...createAuthHandlers(authService)
    }
  });
}

export default {
  fetch(request: Request, env?: WorkerBindings, ctx?: unknown) {
    return createRuntimeApp(env).fetch(request, env, ctx as never);
  }
};
