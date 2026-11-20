import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '../..');

const UI_FILES = [
  'public/index.html',
  'public/styles.css',
  'public/app.js',
  'admin/index.html',
  'admin/admin.css',
  'admin/admin.js',
];

function stripCommentsAndBrandSvgs(content: string, ext: string): string {
  // Brand logo SVGs use explicit vector geometry fills; exclude <svg>...</svg> blocks.
  let cleaned = content.replace(/<svg[\s\S]*?<\/svg>/g, '');
  if (ext === '.css') {
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');
  } else if (ext === '.html') {
    cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
  } else if (ext === '.js') {
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  }
  return cleaned;
}

test('Hard Gate: Zero hardcoded hex or rgb/rgba colors outside var(--kgx-*) tokens', () => {
  const violations: string[] = [];

  for (const relPath of UI_FILES) {
    const absPath = path.join(APP_ROOT, relPath);
    const ext = path.extname(relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const cleaned = stripCommentsAndBrandSvgs(raw, ext);
    const lines = cleaned.split('\n');

    lines.forEach((line, idx) => {
      // Match #xxx / #xxxxxx / #xxxxxxxx hex literals (not URL hash fragments like href="#du-an" or id="...")
      const hexMatches = [...line.matchAll(/(?<![\w-])#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)];
      for (const m of hexMatches) {
        // Ignore HTML anchor href="#..." or SVG/URL fragment references
        const prefix = line.slice(0, m.index ?? 0);
        if (/href=["']$|url\(["']?$|#/.test(prefix.slice(-6))) continue;
        violations.push(`${relPath}:${idx + 1} hardcoded hex "${m[0]}" -> ${line.trim()}`);
      }

      const rgbMatches = [...line.matchAll(/\brgba?\s*\([^)]+\)/gi)];
      for (const m of rgbMatches) {
        violations.push(`${relPath}:${idx + 1} hardcoded rgb/rgba "${m[0]}" -> ${line.trim()}`);
      }
    });
  }

  assert.equal(
    violations.length,
    0,
    `Found hardcoded colors outside var(--kgx-*) tokens:\n${violations.join('\n')}`
  );
});
