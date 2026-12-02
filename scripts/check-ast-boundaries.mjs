#!/usr/bin/env node
// NFR-08 AST boundary gate: modules must not import another module's infrastructure adapters, core-ts stays
// framework-free, web imports core-ts only via its public entry, and no dynamic code execution anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const CORE = 'packages/core-ts/src/';
const WEB = 'packages/web/src/';
const CORE_ENTRY = 'packages/core-ts/src/index.ts';
const WEB_EXTERNAL = [/^hono(\/|$)/];

const posix = p => p.split(path.sep).join('/');
const resolveRel = (from, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));

function layerOf(rel) {
  if (!rel.startsWith(CORE)) return null;
  const parts = rel.slice(CORE.length).split('/');
  if (parts[0] === 'adapters') return { layer: 'adapters', adapter: parts[1] };
  return { layer: parts.length > 1 ? parts[0] : 'root' };
}

const ALLOWED_LAYERS = {
  domain: ['domain'],
  ports: ['domain', 'ports'],
  application: ['domain', 'ports', 'application'],
  adapters: ['domain', 'ports', 'adapters'],
  root: ['domain', 'ports', 'application', 'adapters', 'root']
};

function collect(rel, text) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true);
  const specs = [];
  const dynamic = [];
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) dynamic.push('import()');
      if (ts.isIdentifier(node.expression) && ['eval', 'require'].includes(node.expression.text)) dynamic.push(node.expression.text);
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Function') dynamic.push('new Function');
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { specs, dynamic };
}

export function analyzeSource(rel, text) {
  const out = [];
  const { specs, dynamic } = collect(rel, text);
  for (const d of dynamic) out.push({ rule: 'dynamic-code', file: rel, detail: d });

  for (const spec of specs) {
    const relative = spec.startsWith('.');
    if (rel.startsWith(CORE)) {
      const me = layerOf(rel);
      if (!relative) {
        if (!(me.layer === 'adapters') && !spec.startsWith('node:')) out.push({ rule: 'external', file: rel, detail: spec });
        continue;
      }
      const target = resolveRel(rel, spec);
      if (!target.startsWith(CORE)) {
        out.push({ rule: 'outside-core', file: rel, detail: spec });
        continue;
      }
      const t = layerOf(target);
      if (!ALLOWED_LAYERS[me.layer].includes(t.layer)) out.push({ rule: 'layer', file: rel, detail: `${me.layer} -> ${t.layer}` });
      else if (me.layer === 'adapters' && t.layer === 'adapters' && t.adapter !== me.adapter) out.push({ rule: 'cross-adapter', file: rel, detail: `${me.adapter} -> ${t.adapter}` });
    } else if (rel.startsWith(WEB)) {
      if (!relative) {
        if (!WEB_EXTERNAL.some(r => r.test(spec))) out.push({ rule: 'external', file: rel, detail: spec });
        continue;
      }
      const target = resolveRel(rel, spec);
      if (target.startsWith('packages/core-ts/') && target !== CORE_ENTRY) out.push({ rule: 'core-deep-import', file: rel, detail: spec });
      else if (!target.startsWith(WEB) && !target.startsWith('packages/core-ts/')) out.push({ rule: 'outside-package', file: rel, detail: spec });
    }
  }
  return out;
}

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'generated') walk(full, files);
    } else if (/\.(ts|mts|js|mjs)$/.test(e.name) && !e.name.endsWith('.d.ts')) files.push(full);
  }
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.cwd();
  const files = [...walk(path.join(root, CORE)), ...walk(path.join(root, WEB))];
  const violations = files.flatMap(f => analyzeSource(posix(path.relative(root, f)), fs.readFileSync(f, 'utf8')));
  console.log(JSON.stringify({ status: violations.length ? 'FAIL' : 'PASS', filesChecked: files.length, violations }, null, 2));
  process.exit(violations.length ? 1 : 0);
}
