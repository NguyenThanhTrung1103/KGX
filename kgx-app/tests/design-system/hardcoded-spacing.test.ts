import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '../..');

/**
 * Ratchet baseline for legacy CSS files.
 * Any NEW off-grid spacing (not a multiple of 4px, excluding 0px/1px/2px)
 * in HTML or CSS will immediately FAIL this gate.
 */
const RATCHET_LIMITS: Record<string, number> = {
  'public/index.html': 0,
  'admin/index.html': 0,
  'public/styles.css': 90,
  'admin/admin.css': 40,
};

function isAllowedSpacingPx(pxValue: number): boolean {
  return pxValue === 0 || pxValue === 1 || pxValue === 2 || pxValue % 4 === 0;
}

test('Hard Gate: Spacing (padding/margin/gap) adheres to 4px grid or stays within strict ratchet', () => {
  for (const [relPath, maxAllowed] of Object.entries(RATCHET_LIMITS)) {
    const absPath = path.join(APP_ROOT, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const lines = raw.split('\n');
    const offGridLines: string[] = [];

    lines.forEach((line, idx) => {
      const propMatches = [...line.matchAll(/\b(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?\s*:\s*([^;}"']+)/g)];
      for (const prop of propMatches) {
        const pxMatches = [...prop[1].matchAll(/(\d+(?:\.\d+)?)px\b/g)];
        const bad = pxMatches.filter((m) => !isAllowedSpacingPx(Number.parseFloat(m[1])));
        if (bad.length > 0) {
          offGridLines.push(`${relPath}:${idx + 1} (${bad.map((b) => b[0]).join(', ')}) -> ${line.trim()}`);
        }
      }
    });

    assert.ok(
      offGridLines.length <= maxAllowed,
      `Off-grid spacing regression in ${relPath}: found ${offGridLines.length} lines (ratchet max: ${maxAllowed}).\n${offGridLines.slice(0, 10).join('\n')}`
    );
  }
});
