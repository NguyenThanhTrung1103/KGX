import { Hono, type Context, type Handler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import {
  AppError, ANONYMOUS, InfrastructureError, SAFE_ERROR_STATUS, createLogger, toErrorBody,
  type Clock, type IdGenerator, type LogSink, type PrincipalResolver, type RateLimiter, type WriteSecurityGuard
} from '../../core-ts/src/index.ts';
import { OPERATIONS } from './generated/contract.ts';
import { contractGuard } from './middleware/contract-guard.ts';
import type { AppEnv } from './env.ts';
import { renderErrorPage } from './ssr/public-pages.ts';

// 5 public SSR routes (CR-BW). /dich-vu/:slug is forbidden. Rendering lands in WP-04.
export const SSR_ROUTES = ['/', '/gioi-thieu', '/dich-vu', '/lien-he', '/du-an/:slug'] as const;

export type OperationHandler = Handler<AppEnv>;

export interface AppDeps {
  logSink: LogSink;
  clock?: Clock;
  ids?: IdGenerator;
  // Fail-closed default: everyone is ANONYMOUS until runtime Access/session resolver is wired.
  principalResolver?: PrincipalResolver;
  writeGuard?: WriteSecurityGuard;
  rateLimiter?: RateLimiter;
  handlers?: Partial<Record<string, OperationHandler>>;
  ssrHandlers?: Partial<Record<(typeof SSR_ROUTES)[number], OperationHandler>>;
  seoHandlers?: {
    robots?: OperationHandler;
    sitemap?: OperationHandler;
    logo?: OperationHandler;
    llmsTxt?: OperationHandler;
    llmsFullTxt?: OperationHandler;
    markdownTwin?: OperationHandler;
  };
  adminUiHandlers?: { adminRoot?: OperationHandler; adminLogin?: OperationHandler };
  menuHandlers?: {
    publicList?: OperationHandler;
    adminList?: OperationHandler;
    adminCreate?: OperationHandler;
    adminUpdate?: OperationHandler;
    adminDelete?: OperationHandler;
  };
  menuArticleHandler?: OperationHandler;
}

const notImplemented: OperationHandler = () => {
  throw new AppError('NOT_IMPLEMENTED');
};

// D-1 release gate: every contract operation without a real handler, plus SSR routes without a real handler.
export function unimplementedRoutes(deps: AppDeps): string[] {
  const ops = OPERATIONS.filter(op => !deps.handlers?.[op.operationId]).map(op => `${op.method} ${op.honoPath}`);
  const ssr = SSR_ROUTES.filter(r => !deps.ssrHandlers?.[r]).map(r => `GET ${r}`);
  return [...ops, ...ssr];
}

function errorResponse(c: Context<AppEnv>, err: unknown): Response {
  const body = toErrorBody(err, c.get('requestId'));
  // Logs get the safe diagnostic code for infrastructure failures; the client only ever sees the P10 envelope.
  c.set('errorCode', err instanceof InfrastructureError ? err.diagnosticCode : body.error.code);
  const status = SAFE_ERROR_STATUS[body.error.code] as ContentfulStatusCode;
  const url = new URL(c.req.url);
  if (c.req.method === 'GET' && !/^\/(api|admin|media)(\/|$)/.test(url.pathname) && (c.req.header('Accept') ?? '').includes('text/html')) {
    const page = renderErrorPage(status, url.origin, body.error.requestId);
    c.header('Content-Security-Policy', page.csp);
    return c.html(page.html, status);
  }
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  return c.json(body, status);
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const clock = deps.clock ?? { now: () => Date.now() };
  const ids = deps.ids ?? { uuid: () => crypto.randomUUID() };
  const resolver = deps.principalResolver ?? { resolve: async () => ANONYMOUS };
  const logger = createLogger(deps.logSink, clock);
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const started = clock.now();
    c.set('requestId', ids.uuid());
    c.set('logger', logger);
    c.set('principal', ANONYMOUS);
    try {
      if (deps.rateLimiter) {
        const decision = await deps.rateLimiter.check(c.req.raw, new URL(c.req.url).pathname);
        if (!decision.allowed) {
          c.header('Retry-After', String(decision.retryAfterSec));
          throw new AppError('RATE_LIMITED');
        }
      }
      c.set('principal', await resolver.resolve(c.req.raw));
      await next();
    } catch (err) {
      // Resolver/rate-limit failures occur before Hono's downstream error boundary. Finalize them
      // here so they receive the same safe envelope, no-store header and access log.
      c.res = errorResponse(c, err);
    }
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    if (!c.res.headers.has('Content-Security-Policy')) {
      c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    }
    const { pathname: reqPath, hostname } = new URL(c.req.url);
    // Bản staging không được xuất hiện trên công cụ tìm kiếm.
    if (hostname.startsWith('staging.')) c.header('X-Robots-Tag', 'noindex, nofollow');
    c.header('Referrer-Policy', reqPath.startsWith('/admin') ? 'no-referrer' : 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const status = c.res.status;
    const code = c.get('errorCode');
    logger.log({
      severity: status >= 500 ? 'ERROR' : status >= 400 ? 'WARN' : 'INFO',
      module: 'http',
      action: c.get('operation')?.operationId.toLowerCase() ?? 'unmatched',
      requestId: c.get('requestId'),
      durationMs: clock.now() - started,
      ...(code ? { code } : {})
    });
  });

  app.onError((err, c) => errorResponse(c, err));
  app.notFound(c => errorResponse(c, new AppError('NOT_FOUND')));

  // Static segments before parameterised ones so e.g. /imports/template is not shadowed by /imports/:id.
  const ordered = [...OPERATIONS].sort((a, b) => (a.honoPath.match(/:/g)?.length ?? 0) - (b.honoPath.match(/:/g)?.length ?? 0));
  for (const op of ordered) {
    const handler = deps.handlers?.[op.operationId] ?? notImplemented;
    app.on(op.method, op.honoPath, async (c, next) => {
      c.set('operation', op);
      if (deps.writeGuard) {
        await deps.writeGuard.verify({
          operationId: op.operationId,
          method: op.method,
          principal: c.get('principal'),
          origin: c.req.header('Origin') ?? null,
          csrfHeader: c.req.header('X-CSRF-Token') ?? null
        });
      }
      await next();
    }, contractGuard(op), handler);
  }

  for (const route of SSR_ROUTES) app.get(route, deps.ssrHandlers?.[route] ?? notImplemented);
  if (deps.seoHandlers?.robots) app.get('/robots.txt', deps.seoHandlers.robots);
  if (deps.seoHandlers?.sitemap) app.get('/sitemap.xml', deps.seoHandlers.sitemap);
  if (deps.seoHandlers?.logo) app.get('/logo.svg', deps.seoHandlers.logo);
  if (deps.seoHandlers?.llmsTxt) app.get('/llms.txt', deps.seoHandlers.llmsTxt);
  if (deps.seoHandlers?.llmsFullTxt) app.get('/llms-full.txt', deps.seoHandlers.llmsFullTxt);
  if (deps.seoHandlers?.markdownTwin) {
    for (const mdPath of ['/index.md', '/index.html.md', '/gioi-thieu.md', '/dich-vu.md', '/lien-he.md']) {
      app.get(mdPath, deps.seoHandlers.markdownTwin);
    }
  }
  if (deps.adminUiHandlers?.adminLogin) app.get('/admin/login', deps.adminUiHandlers.adminLogin);
  if (deps.adminUiHandlers?.adminRoot) app.get('/admin', deps.adminUiHandlers.adminRoot);
  if (deps.menuArticleHandler) app.get('/chuyen-muc/:slug', deps.menuArticleHandler);
  if (deps.menuHandlers?.publicList) app.get('/api/v1/public/menus', deps.menuHandlers.publicList);
  if (deps.menuHandlers?.adminList) app.get('/api/v1/admin/menus', deps.menuHandlers.adminList);
  const guardMenuWrite = (opId: string, method: string): OperationHandler => async (c, next) => {
    if (deps.writeGuard) {
      await deps.writeGuard.verify({
        operationId: opId,
        method,
        principal: c.get('principal'),
        origin: c.req.header('Origin') ?? null,
        csrfHeader: c.req.header('X-CSRF-Token') ?? null
      });
    }
    await next();
  };
  if (deps.menuHandlers?.adminCreate) app.post('/api/v1/admin/menus', guardMenuWrite('createMenu', 'POST'), deps.menuHandlers.adminCreate);
  if (deps.menuHandlers?.adminUpdate) app.put('/api/v1/admin/menus/:id', guardMenuWrite('updateMenu', 'PUT'), deps.menuHandlers.adminUpdate);
  if (deps.menuHandlers?.adminDelete) app.delete('/api/v1/admin/menus/:id', guardMenuWrite('deleteMenu', 'DELETE'), deps.menuHandlers.adminDelete);

  return app;
}
