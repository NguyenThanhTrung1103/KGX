import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(APP_ROOT, '..');

const TOKENS_JSON_PATH = path.join(WORKSPACE_ROOT, 'design-system', 'tokens.json');
const TOKENS_CSS_PATH = path.join(WORKSPACE_ROOT, 'design-system', 'tokens.css');
const SHARED_TOKENS_CSS_PATH = path.join(APP_ROOT, 'shared', 'design-tokens.css');
const DESIGN_MD_PATH = path.join(WORKSPACE_ROOT, 'DESIGN.md');

const tokens = JSON.parse(fs.readFileSync(TOKENS_JSON_PATH, 'utf8'));

function buildRootVariablesBlock() {
  const lines = [':root {'];

  for (const [groupName, entries] of Object.entries(tokens.colors)) {
    lines.push(`  /* Colors: ${groupName} */`);
    for (const [varName, def] of Object.entries(entries)) {
      lines.push(`  ${varName}: ${def.value};`);
    }
    lines.push('');
  }

  lines.push('  /* Typography */');
  for (const [varName, val] of Object.entries(tokens.typography.families)) {
    lines.push(`  ${varName}: ${val};`);
  }
  lines.push('');

  lines.push('  /* Spacing (4px base grid) */');
  for (const [varName, val] of Object.entries(tokens.spacing)) {
    lines.push(`  ${varName}: ${val};`);
  }
  lines.push('');

  lines.push('  /* Layout & Geometry */');
  for (const [varName, val] of Object.entries(tokens.layout)) {
    lines.push(`  ${varName}: ${val};`);
  }
  for (const [varName, val] of Object.entries(tokens.radius)) {
    lines.push(`  ${varName}: ${val};`);
  }
  for (const [varName, val] of Object.entries(tokens.misc)) {
    lines.push(`  ${varName}: ${val};`);
  }
  lines.push('');

  lines.push('  /* Motion */');
  for (const [varName, val] of Object.entries(tokens.motion)) {
    lines.push(`  ${varName}: ${val};`);
  }

  lines.push('}');
  return lines.join('\n');
}

function buildDuskBlock() {
  const lines = ['[data-theme="studio-dusk"] {'];
  for (const [varName, val] of Object.entries(tokens.duskTheme)) {
    lines.push(`  ${varName}: ${val};`);
  }
  lines.push('}');
  return lines.join('\n');
}

const headerBanner = `/* ==========================================================================
   AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY
   Source: design-system/tokens.json
   Command: npm run tokens:build
   ========================================================================== */`;

const rootBlock = buildRootVariablesBlock();
const duskBlock = buildDuskBlock();

// 1. Write design-system/tokens.css
const pureTokensCss = `${headerBanner}\n\n${rootBlock}\n\n${duskBlock}\n`;
fs.writeFileSync(TOKENS_CSS_PATH, pureTokensCss, 'utf8');

// 2. Write kgx-app/shared/design-tokens.css
const sharedCss = `${headerBanner}

${rootBlock}

/* Optional Studio Dusk Theme (only when triggered via ?tweaks=1) */
${duskBlock}

*, *::before, *::after {
  box-sizing: border-box;
}

::selection {
  background: var(--kgx-green);
  color: var(--kgx-white);
}

html {
  scroll-behavior: smooth;
  -webkit-text-size-adjust: 100%;
  overflow-x: clip;
}

body {
  margin: 0;
  font-family: var(--font-sans);
  background-color: var(--kgx-paper);
  color: var(--kgx-ink);
  font-size: 15.5px;
  line-height: 1.7;
  overflow-x: clip;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.font-sans {
  font-family: var(--font-sans);
}
.tabular-nums {
  font-variant-numeric: tabular-nums;
}

/* Universal Accessible Keyboard Focus Ring (WCAG 2.4.7) */
a:focus-visible,
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
summary:focus-visible,
[tabindex]:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 3px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.skip-link {
  position: fixed;
  top: -100px;
  left: 20px;
  z-index: 10000;
  background: var(--kgx-green);
  color: var(--kgx-white);
  padding: 12px 20px;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
.skip-link:focus {
  top: 16px;
}

/* Reduced Motion Compliance (WCAG 2.3.3) */
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto !important;
  }
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;
fs.writeFileSync(SHARED_TOKENS_CSS_PATH, sharedCss, 'utf8');

// 3. Sync Token Reference Table in DESIGN.md
const tableLines = [
  '<!-- TOKENS:START -->',
  '## 6. Auto-Generated Token Reference (`design-system/tokens.json`)',
  '',
  '> Bảng tra cứu này được sinh tự động bởi `npm run tokens:build` từ `design-system/tokens.json`. Không sửa tay phần nội dung bên trong khối token tự động này.',
  '',
  '| Group | CSS Variable | Value | Role |',
  '| :--- | :--- | :--- | :--- |',
];

for (const [groupName, entries] of Object.entries(tokens.colors)) {
  for (const [varName, def] of Object.entries(entries)) {
    tableLines.push(`| color.${groupName} | \`${varName}\` | \`${def.value}\` | ${def.role} |`);
  }
}
for (const [varName, val] of Object.entries(tokens.typography.families)) {
  tableLines.push(`| typography | \`${varName}\` | \`${val}\` | Single Vietnamese-Ready Font |`);
}
for (const [varName, val] of Object.entries(tokens.spacing)) {
  tableLines.push(`| spacing | \`${varName}\` | \`${val}\` | 4px Grid Scale |`);
}
for (const [varName, val] of Object.entries(tokens.layout)) {
  tableLines.push(`| layout | \`${varName}\` | \`${val}\` | Cross-Page Layout Token |`);
}
for (const [varName, val] of Object.entries(tokens.radius)) {
  tableLines.push(`| radius | \`${varName}\` | \`${val}\` | Sharp T-Square Geometry |`);
}
for (const [varName, val] of Object.entries(tokens.motion)) {
  tableLines.push(`| motion | \`${varName}\` | \`${val}\` | Architectural Motion |`);
}
tableLines.push('<!-- TOKENS:END -->');

const generatedSection = tableLines.join('\n');
let designMd = fs.readFileSync(DESIGN_MD_PATH, 'utf8');
const startMarker = '<!-- TOKENS:START -->';
const endMarker = '<!-- TOKENS:END -->';

if (designMd.includes(startMarker) && designMd.includes(endMarker)) {
  const startIdx = designMd.indexOf(startMarker);
  const endIdx = designMd.lastIndexOf(endMarker) + endMarker.length;
  designMd = designMd.slice(0, startIdx) + generatedSection + designMd.slice(endIdx);
} else {
  designMd = designMd.trimEnd() + '\n\n---\n\n' + generatedSection + '\n';
}

fs.writeFileSync(DESIGN_MD_PATH, designMd, 'utf8');
console.log('[tokens:build] Generated design-system/tokens.css, kgx-app/shared/design-tokens.css, and synced DESIGN.md');
