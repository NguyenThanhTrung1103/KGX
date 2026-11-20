import type { MiddlewareHandler } from 'hono';
import { AppError, type FieldError, type PrincipalKind } from '../../../core-ts/src/index.ts';
import type { Operation } from '../generated/contract.ts';
import * as paramValidators from '../generated/validators-params.js';
import * as bodyValidators from '../generated/validators-body.js';
import type { Validate } from '../generated/validators-params.js';
import type { AppEnv } from '../env.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CSRF_TOKEN = /^[\x21-\x7e]{32,128}$/;
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const P = paramValidators as unknown as Record<string, Validate>;
const B = bodyValidators as unknown as Record<string, Validate>;

// OpenAPI security alternatives -> principal kinds allowed to call the operation.
export function allowedPrincipals(op: Operation): Set<PrincipalKind> {
  const kinds = new Set<PrincipalKind>();
  if (op.security.length === 0) return new Set(['ANONYMOUS', 'ACCESS_IDENTITY', 'HUMAN_ADMIN', 'SERVICE_TOKEN']);
  for (const alt of op.security) {
    if (alt.includes('accessClientId')) kinds.add('SERVICE_TOKEN');
    else if (alt.includes('adminSession')) kinds.add('HUMAN_ADMIN');
    else if (alt.includes('accessAssertion')) {
      kinds.add('ACCESS_IDENTITY');
      kinds.add('HUMAN_ADMIN');
    }
  }
  return kinds;
}

// RT-03: CSRF header is required for every browser/cookie principal on writes (incl. createBulkImport and
// pre-auth login), never for SERVICE_TOKEN (explicit header credentials, no ambient cookie).
// Value verification against sessions.csrf_hash and Origin check are WP-03.
export function csrfRequired(op: Operation, kind: PrincipalKind): boolean {
  if (kind === 'SERVICE_TOKEN' || kind === 'ANONYMOUS') return false;
  return WRITE_METHODS.has(op.method) || op.csrfParam;
}

function fieldErrors(v: Validate, prefix = ''): FieldError[] {
  return (v.errors ?? []).map(e => {
    const extra = e.keyword === 'required' ? `/${String(e.params.missingProperty)}`
      : e.keyword === 'additionalProperties' ? `/${String(e.params.additionalProperty)}` : '';
    return { path: `${prefix}${e.instancePath}${extra}` || '/', code: e.keyword, message: `Giá trị không hợp lệ (${e.keyword}).` };
  });
}

function queryObject(url: URL): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const k of new Set(url.searchParams.keys())) {
    const all = url.searchParams.getAll(k);
    out[k] = all.length === 1 ? all[0]! : all;
  }
  return out;
}

export function contractGuard(op: Operation): MiddlewareHandler<AppEnv> {
  const allowed = allowedPrincipals(op);
  return async (c, next) => {
    const principal = c.get('principal');
    if (!allowed.has(principal.kind)) throw new AppError('AUTH_REQUIRED');

    if (csrfRequired(op, principal.kind) && !CSRF_TOKEN.test(c.req.header('X-CSRF-Token') ?? '')) {
      throw new AppError('CSRF_INVALID');
    }

    if (op.idempotency && !UUID.test(c.req.header('Idempotency-Key') ?? '')) {
      throw new AppError('VALIDATION_FAILED', [{ path: '/headers/Idempotency-Key', code: 'format', message: 'Giá trị không hợp lệ (format).' }]);
    }

    if (op.hasPathParams) {
      const v = P[`${op.operationId}__path`];
      if (!v || !v({ ...c.req.param() })) throw new AppError('NOT_FOUND');
    }

    const q = P[`${op.operationId}__query`];
    if (q) {
      const query = queryObject(new URL(c.req.url));
      if (!q(query)) throw new AppError('VALIDATION_FAILED', fieldErrors(q, '/query'));
      c.set('query', query);
    }

    const contentType = (c.req.header('content-type') ?? '').toLowerCase();
    if (op.bodyKind === 'json') {
      if (!contentType.startsWith('application/json')) throw new AppError('UNSUPPORTED_MEDIA_TYPE');
      let body: unknown;
      try {
        body = JSON.parse(await c.req.text());
      } catch {
        throw new AppError('MALFORMED_JSON');
      }
      const v = B[`${op.operationId}__body`];
      if (!v || !v(body)) throw new AppError('VALIDATION_FAILED', v ? fieldErrors(v) : undefined);
      c.set('body', body);
    } else if (op.bodyKind === 'multipart' && !contentType.startsWith('multipart/form-data')) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    }

    await next();
  };
}
