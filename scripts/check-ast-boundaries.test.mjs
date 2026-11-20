// RED/GREEN tests for NFR-08 AST boundary gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSource } from './check-ast-boundaries.mjs';

const v = (rel, src) => analyzeSource(rel, src).map(x => x.rule);

test('domain may not import application/ports/adapters or external packages', () => {
  assert.deepEqual(v('packages/core-ts/src/domain/a.ts', "import { x } from '../application/b.ts';"), ['layer']);
  assert.deepEqual(v('packages/core-ts/src/domain/a.ts', "import { Hono } from 'hono';"), ['external']);
  assert.deepEqual(v('packages/core-ts/src/domain/a.ts', "import { y } from './c.ts';"), []);
});

test('application may use domain + ports, never adapters', () => {
  assert.deepEqual(v('packages/core-ts/src/application/a.ts', "import type { Clock } from '../ports/index.ts';\nimport { AppError } from '../domain/errors.ts';"), []);
  assert.deepEqual(v('packages/core-ts/src/application/a.ts', "import { d1 } from '../adapters/d1/x.ts';"), ['layer']);
});

test('adapter of one module may not import another module adapter', () => {
  assert.deepEqual(v('packages/core-ts/src/adapters/d1/a.ts', "import { r2 } from '../r2/b.ts';"), ['cross-adapter']);
  assert.deepEqual(v('packages/core-ts/src/adapters/d1/a.ts', "import type { Clock } from '../../ports/index.ts';"), []);
});

test('core-ts may not import packages/web', () => {
  assert.deepEqual(v('packages/core-ts/src/application/a.ts', "import { x } from '../../../web/src/app.ts';"), ['outside-core']);
});

test('web may import hono and core-ts public entry only', () => {
  assert.deepEqual(v('packages/web/src/app.ts', "import { Hono } from 'hono';\nimport { AppError } from '../../core-ts/src/index.ts';"), []);
  assert.deepEqual(v('packages/web/src/app.ts', "import { x } from '../../core-ts/src/domain/errors.ts';"), ['core-deep-import']);
});

test('no dynamic code execution: eval, new Function, dynamic import(), require()', () => {
  assert.deepEqual(v('packages/web/src/a.ts', 'eval("1")'), ['dynamic-code']);
  assert.deepEqual(v('packages/web/src/a.ts', 'const f = new Function("return 1")'), ['dynamic-code']);
  assert.deepEqual(v('packages/web/src/a.ts', 'await import("./x.ts")'), ['dynamic-code']);
  assert.deepEqual(v('packages/web/src/a.ts', 'const m = require("x")'), ['dynamic-code']);
});
