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

// D-3: hard cap for JSON request bodies. TDD gives no generic JSON number; the largest JSON payload is the
// bulk import (BulkImportRequest, <= 500 rows), the JSON twin of the CSV import capped at 5 MiB / 500 rows
// (TDD §OWASP #6). Same cap applied to every JSON body; exceeding it => 413 PAYLOAD_TOO_LARGE (§C.3).
export const JSON_BODY_LIMIT_BYTES = 5 * 1024 * 1024;

// Reads the body counting real bytes (Content-Length is advisory and may lie); stops as soon as the cap is passed.
export async function readJsonBodyLimited(req: Request, limit = JSON_BODY_LIMIT_BYTES): Promise<string> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) throw new AppError('PAYLOAD_TOO_LARGE');
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      throw new AppError('PAYLOAD_TOO_LARGE');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) { all.set(ch, off); off += ch.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(all);
}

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
    // Required names come from the schema. Unknown property names come from user input
    // and may contain PII; point to their enclosing object instead of reflecting them.
    const extra = e.keyword === 'required' ? `/${String(e.params.missingProperty)}` : '';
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
      let text: string;
      try {
        text = await readJsonBodyLimited(c.req.raw);
      } catch (e) {
        if (e instanceof AppError) throw e;
        throw new AppError('MALFORMED_JSON'); // invalid UTF-8 or aborted stream
      }
      let body: unknown;
      try {
        body = JSON.parse(text);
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
