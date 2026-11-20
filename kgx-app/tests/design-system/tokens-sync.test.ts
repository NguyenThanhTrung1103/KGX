import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '../..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..');

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('Hard Gate: tokens.json, tokens.css, shared/design-tokens.css, and DESIGN.md are 100% synced', () => {
  const tokensJson = JSON.parse(
    fs.readFileSync(path.join(WORKSPACE_ROOT, 'design-system', 'tokens.json'), 'utf8')
  );
  const tokensCss = fs.readFileSync(path.join(WORKSPACE_ROOT, 'design-system', 'tokens.css'), 'utf8');
  const sharedCss = fs.readFileSync(path.join(APP_ROOT, 'shared', 'design-tokens.css'), 'utf8');
  const designMd = fs.readFileSync(path.join(WORKSPACE_ROOT, 'DESIGN.md'), 'utf8');

  assert.ok(designMd.includes('<!-- TOKENS:START -->'), 'DESIGN.md must contain <!-- TOKENS:START -->');
  assert.ok(designMd.includes('<!-- TOKENS:END -->'), 'DESIGN.md must contain <!-- TOKENS:END -->');

  const tokenBlock = designMd.slice(
    designMd.indexOf('<!-- TOKENS:START -->'),
    designMd.indexOf('<!-- TOKENS:END -->')
  );

  // Verify every color, spacing, layout, radius, motion, and typography token exists in all 3 targets
  for (const entries of Object.values(tokensJson.colors) as Array<Record<string, { value: string }>>) {
    for (const [varName, def] of Object.entries(entries)) {
      const decl = `${varName}: ${def.value};`;
      assert.ok(tokensCss.includes(decl), `Missing ${decl} in design-system/tokens.css`);
      assert.ok(sharedCss.includes(decl), `Missing ${decl} in kgx-app/shared/design-tokens.css`);
      assert.ok(tokenBlock.includes(`\`${varName}\``), `Missing ${varName} in DESIGN.md token table`);
      assert.ok(tokenBlock.includes(`\`${def.value}\``), `Missing value ${def.value} for ${varName} in DESIGN.md`);
    }
  }

  for (const group of [
    tokensJson.typography.families,
    tokensJson.spacing,
    tokensJson.layout,
    tokensJson.radius,
    tokensJson.motion,
  ] as Array<Record<string, string>>) {
    for (const [varName, val] of Object.entries(group)) {
      const decl = `${varName}: ${val};`;
      assert.ok(tokensCss.includes(decl), `Missing ${decl} in design-system/tokens.css`);
      assert.ok(sharedCss.includes(decl), `Missing ${decl} in kgx-app/shared/design-tokens.css`);
      assert.ok(tokenBlock.includes(`\`${varName}\``), `Missing ${varName} in DESIGN.md token table`);
    }
  }
});

test('Hard Gate: Primary text/surface pairs meet WCAG 2.2 AA (>= 4.5:1)', () => {
  const tokensJson = JSON.parse(
    fs.readFileSync(path.join(WORKSPACE_ROOT, 'design-system', 'tokens.json'), 'utf8')
  );
  const c = tokensJson.colors;
  const pairs: Array<[string, string, string]> = [
    ['--kgx-ink on --kgx-paper', c.text['--kgx-ink'].value, c.surface['--kgx-paper'].value],
    ['--kgx-ink on --kgx-vellum', c.text['--kgx-ink'].value, c.surface['--kgx-vellum'].value],
    ['--kgx-muted on --kgx-paper', c.text['--kgx-muted'].value, c.surface['--kgx-paper'].value],
    ['--kgx-white on --kgx-green', c.surface['--kgx-white'].value, c.brand['--kgx-green'].value],
    ['--kgx-dark-ink on --kgx-charcoal', c.dark['--kgx-dark-ink'].value, c.dark['--kgx-charcoal'].value],
    ['--kgx-dark-muted on --kgx-charcoal', c.dark['--kgx-dark-muted'].value, c.dark['--kgx-charcoal'].value],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `WCAG AA contrast failed for ${label}: ${ratio.toFixed(2)}:1 < 4.5:1`);
  }
});
