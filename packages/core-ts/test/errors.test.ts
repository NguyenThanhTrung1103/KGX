import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError, SAFE_ERROR_STATUS, toErrorBody } from '../src/index.ts';

const RID = '11111111-1111-4111-8111-111111111111';

test('AppError maps approved TDD §C.3 safe codes to HTTP status', () => {
  assert.equal(new AppError('VALIDATION_FAILED').status, 422);
  assert.equal(new AppError('CSRF_INVALID').status, 403);
  assert.equal(new AppError('AUTH_REQUIRED').status, 401);
  assert.equal(new AppError('MALFORMED_JSON').status, 400);
  assert.equal(new AppError('INTERNAL_ERROR').status, 500);
});

test('safe code table excludes deferred Estimator codes (OD-01=C)', () => {
  for (const code of Object.keys(SAFE_ERROR_STATUS)) assert.doesNotMatch(code, /ESTIMAT/);
});

test('toErrorBody: P10 envelope {error:{code,message,requestId,fieldErrors?}}', () => {
  const body = toErrorBody(new AppError('VALIDATION_FAILED', [{ path: '/name', code: 'required', message: 'x' }]), RID);
  assert.deepEqual(Object.keys(body), ['error']);
  assert.equal(body.error.code, 'VALIDATION_FAILED');
  assert.equal(body.error.requestId, RID);
  assert.equal(body.error.fieldErrors?.length, 1);
  assert.equal(typeof body.error.message, 'string');
});

test('toErrorBody: unknown errors become INTERNAL_ERROR without leaking message/stack', () => {
  const leak = new Error("SELECT * FROM leads WHERE phone='0912345678'");
  const body = toErrorBody(leak, RID);
  assert.equal(body.error.code, 'INTERNAL_ERROR');
  const text = JSON.stringify(body);
  assert.doesNotMatch(text, /SELECT|0912345678|leads|stack/i);
  assert.equal(body.error.fieldErrors, undefined);
});

test('fieldErrors are capped at 100 (Error schema maxItems)', () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ path: `/x/${i}`, code: 'type', message: 'm' }));
  assert.equal(toErrorBody(new AppError('VALIDATION_FAILED', many), RID).error.fieldErrors?.length, 100);
});
