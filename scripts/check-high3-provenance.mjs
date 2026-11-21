#!/usr/bin/env node
// HIGH-3 Provenance Static Audit (RT-02):
// Ensures NO module outside packages/core-ts/src/application/contact-email-last-error.ts
// writes background_jobs.last_error via SQL INSERT/UPDATE.
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED = 'packages/core-ts/src/application/contact-email-last-error.ts';
const ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGES_DIR = path.join(ROOT, 'packages');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && e.name !== 'generated' && e.name !== 'test') walk(full, out);
    } else if (/\.(ts|js|mjs)$/.test(e.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(PACKAGES_DIR);
const violations = [];

for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (rel === ALLOWED) continue;
  const text = fs.readFileSync(f, 'utf8');
  if (/(INSERT\s+INTO\s+background_jobs|UPDATE\s+background_jobs)[\s\S]{0,200}last_error/i.test(text)) {
    violations.push({ file: rel, reason: 'Direct SQL write to background_jobs.last_error outside contact-email-last-error.ts' });
  }
}

const result = {
  status: violations.length === 0 ? 'PASS' : 'FAIL',
  filesChecked: files.length,
  allowedWriter: ALLOWED,
  violations
};

console.log(JSON.stringify(result, null, 2));
if (violations.length > 0) process.exit(1);
