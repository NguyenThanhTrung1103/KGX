import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../src/index.ts';

const ALLOWED = new Set(['timestamp', 'severity', 'requestId', 'jobId', 'module', 'action', 'durationMs', 'code']);
const CANARIES = ['0912345678', 'khach@example.com', 'Nguyễn Văn A', 'secret-token-abc', 'SELECT'];

function capture() {
  const lines: string[] = [];
  const logger = createLogger({ write: (l: string) => lines.push(l) }, { now: () => 0 });
  return { lines, logger };
}

test('logger emits only allowlisted structured fields (NFR-06)', () => {
  const { lines, logger } = capture();
  logger.log({
    severity: 'INFO', module: 'inquiry', action: 'submit-lead',
    requestId: '11111111-1111-4111-8111-111111111111', durationMs: 12.6, code: 'VALIDATION_FAILED',
    // @ts-expect-error extra props must be dropped at runtime even if a caller bypasses types
    phone: '0912345678', email: 'khach@example.com', body: { name: 'Nguyễn Văn A' }
  });
  assert.equal(lines.length, 1);
  const rec = JSON.parse(lines[0] ?? '{}');
  for (const k of Object.keys(rec)) assert.ok(ALLOWED.has(k), `unexpected key ${k}`);
  assert.equal(rec.timestamp, '1970-01-01T00:00:00.000Z');
  assert.equal(rec.durationMs, 13);
  assert.equal(rec.code, 'VALIDATION_FAILED');
});

test('logger rejects PII smuggled through allowlisted fields (PII canary)', () => {
  const { lines, logger } = capture();
  logger.log({ severity: 'ERROR', module: 'khach@example.com', action: 'Nguyễn Văn A', requestId: '0912345678', jobId: 'secret-token-abc', code: 'SELECT name' });
  const text = lines.join('\n');
  for (const c of CANARIES) assert.ok(!text.includes(c), `canary leaked: ${c}`);
  const rec = JSON.parse(lines[0] ?? '{}');
  assert.equal(rec.requestId, undefined);
  assert.equal(rec.jobId, undefined);
  assert.equal(rec.code, undefined);
});
