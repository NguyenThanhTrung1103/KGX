import {
  ANONYMOUS,
  AppError,
  createAccessJwksVerifier,
  createAdminHomepageService,
  createAdminProjectsService,
  createAuthService,
  createBackupSnapshot,
  createCloudflareImagesAdapter,
  createD1RateLimiter,
  createImportService,
  createLeadService,
  createMediaService,
  createMenuService,
  createPrincipalResolver,
  createPublicReadService,
  createResendEmailAdapter,
  createSessionCsrfOriginGuard,
  isRateLimitedPath,
  runProcessImageJobs,
  runProcessImportRowJobs,
  runT1Dispatcher,
  runT2OpsInboxCron,
  runT3RetentionGc,
  type AuthConfig,
  type CfImagesBinding,
  type ImageTransformPort,
  type ResendPort,
  type ServiceTokenCredential
} from '../../core-ts/src/index.ts';
import { createApp, type AppDeps, type OperationHandler, type SSR_ROUTES } from './app.ts';
import { createAdminUiHandlers } from './admin-ui/admin-pages.ts';
import type { WorkerBindings } from './env.ts';
import { createAdminHomepageHandlers } from './handlers/admin-homepage.ts';
import { createAdminProjectsHandlers } from './handlers/admin-projects.ts';
import { createAuthHandlers } from './handlers/auth.ts';
import { createImportHandlers } from './handlers/imports.ts';
import { createLeadHandlers } from './handlers/leads.ts';
import { createMediaHandlers } from './handlers/media.ts';
import { createMenuHandlers } from './handlers/menus.ts';
import { createPublicHandlers } from './handlers/public.ts';
import { createBrandLogoHandler, createMenuArticleHandler, createSeoHandlers, createSsrHandlers } from './ssr/public-pages.ts';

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

function runtimeAdminHomepageHandlers(): Record<string, OperationHandler> {
  const wrap = (op: 'adminHomepageSection' | 'updateHomepageSection'): OperationHandler => async (c, next) => {
    if (!c.env?.DB) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createAdminHomepageService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() }
    });
    return createAdminHomepageHandlers(service)[op]!(c, next);
  };
  return {
    adminHomepageSection: wrap('adminHomepageSection'),
    updateHomepageSection: wrap('updateHomepageSection')
  };
}

function runtimeAdminProjectsHandlers(): Record<string, OperationHandler> {
  const ops = [
    'listAdminProjects', 'createProject', 'adminProject', 'updateProject',
    'publishProject', 'unpublishProject', 'previewProject'
  ] as const;
  const wrap = (op: (typeof ops)[number]): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createAdminProjectsService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() },
      cursorSecret: c.env.CURSOR_SECRET
    });
    return createAdminProjectsHandlers(service)[op]!(c, next);
  };
  return Object.fromEntries(ops.map(op => [op, wrap(op)]));
}

function runtimeSsrHandlers(): Record<(typeof SSR_ROUTES)[number], OperationHandler> {
  const routes = ['/', '/gioi-thieu', '/dich-vu', '/lien-he', '/du-an/:slug'] as const;
  const wrap = (route: (typeof routes)[number]): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createPublicReadService({ db: c.env.DB, cursorSecret: c.env.CURSOR_SECRET });
    const menuService = createMenuService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() }
    });
    return createSsrHandlers(service, menuService)[route](c, next);
  };
  return {
    '/': wrap('/'),
    '/gioi-thieu': wrap('/gioi-thieu'),
    '/dich-vu': wrap('/dich-vu'),
    '/lien-he': wrap('/lien-he'),
    '/du-an/:slug': wrap('/du-an/:slug')
  };
}

function runtimeMenuHandlers() {
  const wrap = (op: 'publicList' | 'adminList' | 'adminCreate' | 'adminUpdate' | 'adminDelete'): OperationHandler => async (c, next) => {
    if (!c.env?.DB) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createMenuService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() }
    });
    return createMenuHandlers(service)[op](c, next);
  };
  return {
    publicList: wrap('publicList'),
    adminList: wrap('adminList'),
    adminCreate: wrap('adminCreate'),
    adminUpdate: wrap('adminUpdate'),
    adminDelete: wrap('adminDelete')
  };
}

function runtimeMenuArticleHandler(): OperationHandler {
  return async (c, next) => {
    if (!c.env?.DB) throw new AppError('DEPENDENCY_TIMEOUT');
    const menuService = createMenuService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() }
    });
    const publicService = c.env.CURSOR_SECRET
      ? createPublicReadService({ db: c.env.DB, cursorSecret: c.env.CURSOR_SECRET })
      : undefined;
    return createMenuArticleHandler(menuService, publicService)(c, next);
  };
}

function resolveImagesPort(images: WorkerBindings['IMAGES']): ImageTransformPort | undefined {
  if (!images) return undefined;
  if ('transformToWebp' in images) return images;
  return createCloudflareImagesAdapter(images as CfImagesBinding);
}

function resolveResendPort(env: WorkerBindings): ResendPort | undefined {
  if (env.RESEND) return env.RESEND;
  if (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL && env.RESEND_TO_EMAIL) {
    return createResendEmailAdapter({
      apiKey: env.RESEND_API_KEY,
      fromEmail: env.RESEND_FROM_EMAIL,
      toEmail: env.RESEND_TO_EMAIL
    });
  }
  return undefined;
}

function runtimeMediaHandlers(): Record<string, OperationHandler> {
  const ops = [
    'listMedia', 'uploadMedia', 'getMedia', 'updateMediaMetadata',
    'retryMedia', 'publicMediaMetadata', 'publicMediaVariant', 'privateMediaVariant'
  ] as const;
  const wrap = (op: (typeof ops)[number]): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.MEDIA_BUCKET || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const imagesPort = resolveImagesPort(c.env.IMAGES);
    const service = createMediaService({
      db: c.env.DB,
      bucket: c.env.MEDIA_BUCKET,
      ...(imagesPort ? { images: imagesPort } : {}),
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() },
      cursorSecret: c.env.CURSOR_SECRET
    });
    return createMediaHandlers(service)[op]!(c, next);
  };
  return Object.fromEntries(ops.map(op => [op, wrap(op)]));
}

function runtimeImportHandlers(): Record<string, OperationHandler> {
  const ops = [
    'importTemplate', 'listImports', 'uploadImport', 'createBulkImport',
    'getImport', 'getImportRows', 'validateImport', 'confirmImport', 'retryImportRows'
  ] as const;
  const wrap = (op: (typeof ops)[number]): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.MEDIA_BUCKET || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createImportService({
      db: c.env.DB,
      bucket: c.env.MEDIA_BUCKET,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() },
      cursorSecret: c.env.CURSOR_SECRET
    });
    return createImportHandlers(service)[op]!(c, next);
  };
  return Object.fromEntries(ops.map(op => [op, wrap(op)]));
}

function runtimeLeadHandlers(): Record<string, OperationHandler> {
  const ops = ['submitLead', 'listLeads', 'getLead', 'setLeadStatus', 'retryNotification'] as const;
  const wrap = (op: (typeof ops)[number]): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createLeadService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() },
      cursorSecret: c.env.CURSOR_SECRET
    });
    return createLeadHandlers(service)[op]!(c, next);
  };
  return Object.fromEntries(ops.map(op => [op, wrap(op)]));
}

function runtimeSeoHandlers(): {
  robots: OperationHandler;
  sitemap: OperationHandler;
  logo: OperationHandler;
  llmsTxt: OperationHandler;
  llmsFullTxt: OperationHandler;
  markdownTwin: OperationHandler;
} {
  const wrap = (op: 'robots' | 'sitemap' | 'llmsTxt' | 'llmsFullTxt' | 'markdownTwin'): OperationHandler => async (c, next) => {
    if (!c.env?.DB || !c.env.CURSOR_SECRET) throw new AppError('DEPENDENCY_TIMEOUT');
    const service = createPublicReadService({ db: c.env.DB, cursorSecret: c.env.CURSOR_SECRET });
    const menuService = createMenuService({
      db: c.env.DB,
      clock: { now: () => Date.now() },
      ids: { uuid: () => crypto.randomUUID() }
    });
    return createSeoHandlers(service, menuService)[op](c, next);
  };
  return {
    robots: wrap('robots'),
    sitemap: wrap('sitemap'),
    logo: createBrandLogoHandler(),
    llmsTxt: wrap('llmsTxt'),
    llmsFullTxt: wrap('llmsFullTxt'),
    markdownTwin: wrap('markdownTwin')
  };
}

// Production composition descriptor (inspected by release-readiness gate).
export const productionDeps: AppDeps = {
  logSink: { write: line => console.log(line) },
  handlers: {
    ...runtimeAuthHandlers(),
    ...runtimePublicHandlers(),
    ...runtimeAdminHomepageHandlers(),
    ...runtimeAdminProjectsHandlers(),
    ...runtimeMediaHandlers(),
    ...runtimeImportHandlers(),
    ...runtimeLeadHandlers()
  },
  ssrHandlers: runtimeSsrHandlers(),
  seoHandlers: runtimeSeoHandlers(),
  adminUiHandlers: createAdminUiHandlers(),
  menuHandlers: runtimeMenuHandlers(),
  menuArticleHandler: runtimeMenuArticleHandler()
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
      handlers: productionDeps.handlers,
      ssrHandlers: productionDeps.ssrHandlers,
      seoHandlers: productionDeps.seoHandlers,
      adminUiHandlers: productionDeps.adminUiHandlers,
      menuHandlers: productionDeps.menuHandlers,
      menuArticleHandler: productionDeps.menuArticleHandler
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
    rateLimiter: env.RATE_LIMIT_SECRET
      ? createD1RateLimiter({ db: env.DB, clock, secret: env.RATE_LIMIT_SECRET, trustForwardedFor: false })
      : {
          // Fail-closed on rate-limited endpoints when RATE_LIMIT_SECRET is missing.
          check: async (req, pathname) => {
            if (isRateLimitedPath(req.method, pathname)) throw new AppError('DEPENDENCY_TIMEOUT');
            return { allowed: true };
          }
        },
    handlers: {
      ...productionDeps.handlers,
      ...createAuthHandlers(authService)
    },
    ssrHandlers: productionDeps.ssrHandlers,
    seoHandlers: productionDeps.seoHandlers,
    adminUiHandlers: productionDeps.adminUiHandlers,
    menuHandlers: productionDeps.menuHandlers,
    menuArticleHandler: productionDeps.menuArticleHandler
  });
}

export default {
  fetch(request: Request, env?: WorkerBindings, ctx?: unknown) {
    return createRuntimeApp(env).fetch(request, env, ctx as never);
  },
  async scheduled(event: { cron?: string }, env?: WorkerBindings) {
    if (!env?.DB) return;
    const clock = { now: () => Date.now() };
    const ids = { uuid: () => crypto.randomUUID() };
    const resend = resolveResendPort(env);
    const images = resolveImagesPort(env.IMAGES);

    if (event.cron === '* * * * *') {
      if (resend) await runT1Dispatcher({ db: env.DB, resend, clock });
      if (env.MEDIA_BUCKET && env.CURSOR_SECRET) {
        const mediaService = createMediaService({
          db: env.DB,
          bucket: env.MEDIA_BUCKET,
          ...(images ? { images } : {}),
          clock,
          ids,
          cursorSecret: env.CURSOR_SECRET
        });
        if (images) await runProcessImageJobs({ db: env.DB, mediaService, clock });
        await runProcessImportRowJobs({ db: env.DB, bucket: env.MEDIA_BUCKET, ...(images ? { images } : {}), mediaService, clock, ids });
      }
    } else if (event.cron === '*/2 * * * *') {
      if (!env.OPS_INBOX_BUCKET || !env.OWNER_ED25519_PUBLIC_KEY) {
        console.log(JSON.stringify({
          timestamp: new Date(clock.now()).toISOString(),
          severity: 'ERROR',
          module: 'cron',
          action: 'ops_inbox_deletion',
          code: 'OPS_INBOX_CONFIG_MISSING'
        }));
        return;
      }
      await runT2OpsInboxCron({
        db: env.DB,
        opsBucket: env.OPS_INBOX_BUCKET,
        ownerPublicKeySpkiB64u: env.OWNER_ED25519_PUBLIC_KEY,
        clock,
        ids
      });
    } else if (event.cron === '15 2 * * *') {
      await runT3RetentionGc({ db: env.DB, ...(env.MEDIA_BUCKET ? { bucket: env.MEDIA_BUCKET } : {}), clock });
    } else if (event.cron === '30 3 * * *') {
      if (!env.RECOVERY_BUCKET) {
        console.log(JSON.stringify({
          timestamp: new Date(clock.now()).toISOString(),
          severity: 'ERROR',
          module: 'cron',
          action: 'backup_snapshot',
          code: 'RECOVERY_BUCKET_MISSING'
        }));
        return;
      }
      await createBackupSnapshot({
        db: env.DB,
        bucket: env.RECOVERY_BUCKET,
        ...(resend ? { resend } : {}),
        clock
      });
    }
  }
};
