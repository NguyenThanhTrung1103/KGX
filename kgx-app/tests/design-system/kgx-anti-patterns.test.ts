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
  'shared/design-tokens.css',
];

test('Hard Gate: Zero font-mono, font-serif, JetBrains Mono, Cormorant Garamond, or monospace in UI', () => {
  const forbidden = /(font-mono|font-serif|JetBrains|Cormorant|monospace)/g;
  const violations: string[] = [];

  for (const relPath of UI_FILES) {
    const content = fs.readFileSync(path.join(APP_ROOT, relPath), 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      const m = line.match(forbidden);
      if (m) {
        violations.push(`${relPath}:${idx + 1} matched [${m.join(', ')}] -> ${line.trim()}`);
      }
    });
  }

  assert.equal(
    violations.length,
    0,
    `Forbidden font classes/families found:\n${violations.join('\n')}`
  );
});

test('Hard Gate: Zero numeric prefixes (01, 01 /, 01., I., II.) in Navbar, Section Eyebrows, and Admin Navigation', () => {
  const publicHtml = fs.readFileSync(path.join(APP_ROOT, 'public/index.html'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(APP_ROOT, 'admin/index.html'), 'utf8');
  const publicJs = fs.readFileSync(path.join(APP_ROOT, 'public/app.js'), 'utf8');
  const adminJs = fs.readFileSync(path.join(APP_ROOT, 'admin/admin.js'), 'utf8');

  // 1. Desktop nav & mobile drawer & footer nav must have no numeric prefixes
  const desktopNav = publicHtml.match(/<nav class="desktop-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.ok(!/>\s*0\d\b/.test(desktopNav) && !/class="nav-idx"/.test(desktopNav), 'Desktop nav must not contain numeric prefixes');

  const mobileDrawer = publicHtml.match(/<nav id="mobileDrawer"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.ok(!/<span>0\d<\/span>/.test(mobileDrawer), 'Mobile drawer must not contain numeric prefixes');

  const footerLinks = publicHtml.match(/<nav class="footer-links"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.ok(!/>\s*0\d\./.test(footerLinks), 'Footer links must not contain numeric prefixes');

  // 2. Section eyebrows in HTML and JS must not start with "01 /" etc.
  const eyebrowMatches = [
    ...publicHtml.matchAll(/class="section-eyebrow"[^>]*>([^<]+)</g),
    ...publicJs.matchAll(/class="section-eyebrow"[^>]*>([^<]+)</g),
  ];
  for (const m of eyebrowMatches) {
    assert.ok(!/^\s*\d{2}\s*\//.test(m[1]), `Section eyebrow must not have numeric prefix: "${m[1]}"`);
  }

  // 3. Admin sidebar & KPI labels & VIEW_TITLES must not have numeric prefixes
  assert.ok(!/class="side-idx"/.test(adminHtml), 'Admin sidebar must not contain .side-idx numeric prefixes');
  const kpiMatches = [...adminJs.matchAll(/class="kpi-label">([^<]+)</g)];
  for (const m of kpiMatches) {
    assert.ok(!/^\s*\d{2}\s*\//.test(m[1]), `Admin KPI label must not have numeric prefix: "${m[1]}"`);
  }
  const viewTitleBlock = adminJs.match(/const VIEW_TITLES = \{[\s\S]*?\};/)?.[0] ?? '';
  assert.ok(!/'\d{2}\.\s/.test(viewTitleBlock), 'Admin VIEW_TITLES must not contain numeric prefixes');
});
