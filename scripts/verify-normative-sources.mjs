#!/usr/bin/env node
/**
 * Mechanical Normative Source & Baseline Integrity Verifier (D-16 / ADR 2026-11-16 §10)
 *
 * Hardened v2 (post-Independent Adversarial Audit):
 *  1. Immutable SHA-256 verification on contracts, specs, 15/11 ADRs, and preserved history snapshots;
 *     readinessProfile.productionEnabled === false (Production = NO-GO).
 *  2. Relative Markdown link verification across baseline docs, ADRs, design-system/**, and Atlas v3 README.
 *  3. Design System & Descriptive Atlas v3 (`DOD-L1-04` / `G-18` / `DISC-02`) drift checks:
 *     - Verifies Atlas v3 `build-manifest.json` (`architectureSHA256`) matches current `docs/KGX-ARCHITECTURE.md`,
 *       `browser-validation.json` === PASS, non-normative `ADR 2026-11-16` framing present, and `externalUnits<=1`.
 *     - Verifies `design-system/MASTER.md` & `design-system/pages/admin-atelier.md` carry zero stale mineral hexes
 *       and zero superseded CRM/RBAC/password-form body rules.
 *  4. Strict `[src: <StableID> | <file>@<version>:<line>]` verification:
 *     - Rejects forbidden sources (`sandbox-lab/`, `KGX-ARCHITECTURE.md`, `diagrams/`, `history/`, `reports/`
 *       except `KGX-RELEASE-TEST-READINESS-SPEC.md` strictly for `P01..P12`).
 *     - Rejects blank target lines (`""`).
 *     - Enforces zero table-row bleed-over (`±0`): when `<line>` is a Markdown table row (`| ... |`), row-keyed
 *       IDs (`BR-*`, `FR-*`, `NFR-*`, `DR-*`, `DV-*`, `P01..P12`, `BM-*`) MUST appear on `<line>` itself.
 *     - Verifies enclosing parent block for dotted `Schema.prop` (`openapi.json`) and `table.col` (`schema.sqlite.sql`),
 *       verifies `--*` CSS tokens against `DESIGN.md`, and forbids synthetic `§<Word>` IDs.
 *  5. Full normative clause coverage across SoW (including §8.2 `C-01..C-09`) and DoD (Levels 1–5, prose, §6 ASVS,
 *     §8.1 Release Blockers, §8.2 `C-01..C-09`), plus ID discipline & G-16 3-column status tally reconciliation.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const errors = [];

function fail(msg) {
  errors.push(msg);
}

function sha256File(relPath) {
  const abs = path.resolve(ROOT, relPath);
  if (!fs.existsSync(abs)) {
    fail(`Missing required file: ${relPath}`);
    return null;
  }
  return crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
}

// 1. Immutable baseline & preserved history SHA-256 verification
const PINNED_HASHES = {
  'docs/PRODUCT_BRIEF.md': 'ccf95c1cdbdb47103d97077e1ccfee49bc2a947224f844be5c5c0b662972d49d',
  'docs/contracts/openapi.json': 'c4e6633de2110de9b751416e9ec6286c2e24b1886081905bdc22898e303e87a3',
  'docs/contracts/schema.sqlite.sql': '261e0ef0e67cdd017564acb5d34cd8a507c2541855e3134e1ce1b373d77da08f',
  'docs/contracts/projects-import-v1.csv': 'b75fb0760415e2da421497a08be51ccb29aae5981820fbf915b80cde5feee1cf',
  'reports/KGX-RELEASE-TEST-READINESS-SPEC.md': 'df53ebd1caa7ed29cb0b9c4d2ebc5ef9fe0fc6110decb785ef303e14abf4317a',
  'docs/decisions/2026-11-15-workers-hono-d1-conditional.md': '4cb3d3da2df42f320d1e292d78fb9e6651b6c4e16060b949ca51dcb226e713a8',
  'docs/decisions/2026-11-15-tdd-auth-providers-slo.md': 'e26797a066fa66d96ff9668d413d35d5c3e66202c191a44235292d5f188d6aad',
  'docs/decisions/2026-11-15-readiness-p01-p12-approved.md': '37b567c7eda6af6124ad12f00a815ca3a537fbfc047d40d380ef81accf754e1c',
  'docs/history/SDD-v1.2.md': '7dcf7896a80c2b2fcb31e4bebbc445ff591fd784727949f9121e88136474d0b1',
  'docs/history/DDD-v1.0.md': '15f0fab227e4bd8180f22178b3ca4c688b05c732b4064ebd8481b83ce71b41d6',
  'docs/history/TDD-v2.2-FINAL.md': '8c9ac56b5de6cd6c5525b94fecb3a00b7a6413876ebd92f7c35031b469eb482d',
  'docs/history/KGX-ARCHITECTURE-v2.1.md': '0281bf2c53e031785d1aecd042217fdde50233a93f2ee6af81e8dd7015ba424d',
  'docs/history/KGX-ARCHITECTURE-v2.2.md': 'dfb1ecead6e998afeb36cc60db137834c817d843bc6545c02bcc77aa22bbe0e8',
  'docs/history/SCOPE_OF_WORK-v1.0.2.md': '137906cbebf00e6022295d609955962c5a1d8d4e90e5358332ff7c228fc48f68',
  'docs/history/DEFINITION_OF_DONE-v1.0.2.md': 'a97284a4e4fa9dc04190c558b0af941437ecb7a7abce633d3bd441cb197da670'
};

for (const [relPath, expected] of Object.entries(PINNED_HASHES)) {
  const actual = sha256File(relPath);
  if (actual && actual !== expected) {
    fail(`Immutable hash drift in ${relPath}: expected ${expected}, got ${actual}`);
  }
}

// Check OpenAPI structural counts & productionEnabled === false
const openapi = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'docs/contracts/openapi.json'), 'utf8'));
let opCount = 0;
for (const pathObj of Object.values(openapi.paths || {})) {
  for (const method of ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']) {
    if (pathObj[method]) opCount++;
  }
}
const schemaCount = Object.keys(openapi.components?.schemas || {}).length;
if (opCount !== 39) fail(`Expected 39 OpenAPI operations, got ${opCount}`);
if (schemaCount !== 51) fail(`Expected 51 OpenAPI schemas, got ${schemaCount}`);

const sqlText = fs.readFileSync(path.resolve(ROOT, 'docs/contracts/schema.sqlite.sql'), 'utf8');
const sqlTables = [...sqlText.matchAll(/CREATE TABLE\s+([a-z_]+)\s*\(/g)].map(m => m[1]);
if (sqlTables.length !== 22) fail(`Expected 22 canonical SQL tables, got ${sqlTables.length}`);

const csvHeader = fs.readFileSync(path.resolve(ROOT, 'docs/contracts/projects-import-v1.csv'), 'utf8').split(/\r?\n/)[0];
const csvCols = csvHeader.split(',').map(s => s.trim()).filter(Boolean);
if (csvCols.length !== 24) fail(`Expected 24 CSV columns, got ${csvCols.length}`);

const profileMod = await import(pathToFileURL(path.resolve(ROOT, 'sandbox-lab/readiness/profile.mjs')).href);
if (profileMod.readinessProfile?.productionEnabled !== false) {
  fail(`Expected readinessProfile.productionEnabled === false`);
}

// Check Descriptive Architecture & Atlas v3 Grounding (G-18 / DOD-L1-04) + design-system sync (DISC-02)
const archHash = sha256File('docs/KGX-ARCHITECTURE.md');
const archText = fs.readFileSync(path.resolve(ROOT, 'docs/KGX-ARCHITECTURE.md'), 'utf8');
if (!archText.includes('ADR 2026-11-16') || archText.includes('externalUnits >= 1')) {
  fail('docs/KGX-ARCHITECTURE.md missing ADR 2026-11-16 non-normative banner or still has externalUnits >= 1');
}
const atlasManifest = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'docs/diagrams/kgx-workers-d1-v3/build-manifest.json'), 'utf8'));
const atlasBrowser = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'docs/diagrams/kgx-workers-d1-v3/browser-validation.json'), 'utf8'));
const atlasIndex = fs.readFileSync(path.resolve(ROOT, 'docs/diagrams/kgx-workers-d1-v3/index.html'), 'utf8');
const atlasIr06 = fs.readFileSync(path.resolve(ROOT, 'docs/diagrams/kgx-workers-d1-v3/ir/06-bounded-scheduler-orchestrator.json'), 'utf8');
if (atlasManifest.architectureSHA256 !== archHash) {
  fail(`Atlas v3 build-manifest.json architectureSHA256 (${atlasManifest.architectureSHA256}) != current KGX-ARCHITECTURE.md (${archHash})`);
}
if (atlasBrowser.status !== 'PASS') {
  fail(`Atlas v3 browser-validation.json status is '${atlasBrowser.status}' (expected 'PASS')`);
}
if (!atlasIndex.includes('ADR 2026-11-16') || atlasIr06.includes('externalUnits>=1') || atlasIr06.includes('extUnits>=1')) {
  fail('Atlas v3 index.html / 06-bounded-scheduler-orchestrator.json missing G-18 fixes');
}
if (!fs.existsSync(path.resolve(ROOT, 'docs/history/atlas-v3-build-manifest-pre-G18.json'))) {
  fail('Missing preserved pre-G18 Atlas v3 manifest snapshot in docs/history/');
}

const masterDs = fs.readFileSync(path.resolve(ROOT, 'design-system/MASTER.md'), 'utf8');
const adminDs = fs.readFileSync(path.resolve(ROOT, 'design-system/pages/admin-atelier.md'), 'utf8');
for (const stale of ['#8C5E14', '#9A4322', '#8F2822', 'Đã ký HĐ', 'Đang thương thảo']) {
  if (masterDs.includes(stale)) fail(`design-system/MASTER.md still contains stale token/CRM text: '${stale}'`);
}
for (const stale of ['PHÂN HỆ 01', '4 vai trò RBAC', 'ẩn/hiện mật khẩu']) {
  if (adminDs.includes(stale)) fail(`design-system/pages/admin-atelier.md still contains superseded text: '${stale}'`);
}

// 2. Build approved StableID sets, CSS tokens & parent-block maps
const APPROVED_VERSIONS = {
  'docs/PRODUCT_BRIEF.md': '1.0',
  'docs/SDD.md': '1.4',
  'docs/DDD.md': '1.2',
  'docs/TDD.md': '2.4',
  'DESIGN.md': '3.0',
  'AGENTS.md': '1.0',
  'docs/contracts/openapi.json': '2.1.0',
  'docs/contracts/schema.sqlite.sql': '2.1.0',
  'docs/contracts/projects-import-v1.csv': '2.0',
  'docs/decisions/2026-11-15-workers-hono-d1-conditional.md': '1.0',
  'docs/decisions/2026-11-15-tdd-auth-providers-slo.md': '1.0',
  'docs/decisions/2026-11-15-readiness-p01-p12-approved.md': '1.0',
  'docs/decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md': '1.0',
  'reports/KGX-RELEASE-TEST-READINESS-SPEC.md': '1.0'
};

const fileLinesCache = new Map();
function getLines(relPath) {
  if (!fileLinesCache.has(relPath)) {
    const abs = path.resolve(ROOT, relPath);
    if (!fs.existsSync(abs)) return null;
    fileLinesCache.set(relPath, fs.readFileSync(abs, 'utf8').split(/\r?\n/));
  }
  return fileLinesCache.get(relPath);
}

const designTokens = new Set(
  [...fs.readFileSync(path.resolve(ROOT, 'DESIGN.md'), 'utf8').matchAll(/(--[a-z0-9-]+)/g)].map(m => m[1])
);

const openapiOpIds = new Set();
for (const pathObj of Object.values(openapi.paths || {})) {
  for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
    if (pathObj[method]?.operationId) openapiOpIds.add(pathObj[method].operationId);
  }
}
const openapiSchemaSet = new Set(Object.keys(openapi.components?.schemas || {}));
const openapiNames = new Set([
  ...openapiOpIds,
  ...openapiSchemaSet,
  'kgx_sid',
  'version',
  'website',
  'notification'
]);

// Build line-range maps for SQL CREATE TABLE blocks and OpenAPI schema blocks
const sqlTableRanges = new Map();
{
  const lines = getLines('docs/contracts/schema.sqlite.sql');
  let cur = null;
  let start = 0;
  lines.forEach((l, idx) => {
    const m = l.match(/^CREATE TABLE\s+([a-z_]+)\s*\(/);
    if (m) {
      cur = m[1];
      start = idx + 1;
    } else if (cur && /^\);/.test(l.trim())) {
      sqlTableRanges.set(cur, [start, idx + 1]);
      cur = null;
    }
  });
}

const openapiSchemaRanges = new Map();
{
  const lines = getLines('docs/contracts/openapi.json');
  let cur = null;
  let start = 0;
  lines.forEach((l, idx) => {
    const m = l.match(/^ {6}"([A-Za-z0-9_]+)":\s*\{$/);
    if (m && openapiSchemaSet.has(m[1])) {
      if (cur) openapiSchemaRanges.set(cur, [start, idx]);
      cur = m[1];
      start = idx + 1;
    } else if (cur && /^ {6}\},?$/.test(l)) {
      openapiSchemaRanges.set(cur, [start, idx + 1]);
      cur = null;
    }
  });
}

const sqlTableSet = new Set(sqlTables);
const csvColSet = new Set(csvCols);
const adrNames = new Set([
  '2026-11-15-workers-hono-d1-conditional.md',
  '2026-11-15-tdd-auth-providers-slo.md',
  '2026-11-15-readiness-p01-p12-approved.md',
  '2026-11-16-lead-deletion-cli-and-zero-budget.md'
]);

const ROW_KEYED_ID_RE = /^(BR-(0[1-9]|10)|FR-(0[1-9]|1[0-3])|NFR-(0[1-9]|10)|DR-[PHMCINEA]0[1-8]|DV-(0[1-9]|1[0-9]|2[0-2])|P(0[1-9]|1[0-2])|P01–P03|P05–P07|P08–P09|P10–P12|BM-(0[1-9]|1[01]))$/;

function isValidStableId(id, file) {
  if (/^(BR-(0[1-9]|10)|FR-(0[1-9]|1[0-3])|NFR-(0[1-9]|10))$/.test(id)) return true;
  if (/^DR-[PHMCINEA]0[1-8]$/.test(id)) return true;
  if (/^DV-(0[1-9]|1[0-9]|2[0-2])$/.test(id)) return true;
  if (/^TD-0[2-5]$/.test(id)) return true;
  if (/^P(0[1-9]|1[0-2])$/.test(id)) return true;
  if (/^P01–P03$|^P05–P07$|^P08–P09$|^P10–P12$/.test(id)) return true;
  if (/^BM-(0[1-9]|1[01])$/.test(id)) return true;
  if (openapiNames.has(id)) return true;
  if (id.includes('.') && openapiSchemaSet.has(id.split('.')[0])) return true;
  if (sqlTableSet.has(id)) return true;
  if (id.includes('.') && sqlTableSet.has(id.split('.')[0])) return true;
  if (csvColSet.has(id)) return true;
  if (adrNames.has(id) && path.basename(file) === id) return true;
  if (/^§([0-9]+(\.[0-9]+)*|[A-L](\.[0-9a-z]+)*|OWASP)$/.test(id)) return true;
  if (designTokens.has(id)) return true;
  return false;
}

function splitTableCells(line) {
  return line
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map(c => c.replace(/\\\|/g, '|').trim());
}

function enclosingHeadingsAt(lines, oneIndexedLine) {
  const active = {};
  for (let i = 0; i < oneIndexedLine && i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,4})\s+(.+)$/);
    if (m) {
      const depth = m[1].length;
      active[depth] = m[2].trim();
      for (let d = depth + 1; d <= 4; d++) delete active[d];
    }
  }
  return Object.values(active).join(' | ');
}

function stableIdSearchToken(id) {
  if (id.startsWith('§')) return id.slice(1);
  if (id.includes('.') && (sqlTableSet.has(id.split('.')[0]) || openapiSchemaSet.has(id.split('.')[0]))) {
    return id.split('.')[1];
  }
  return id;
}

// 3. Relative Markdown link verification
const LINK_CHECK_FILES = [
  'docs/SDD.md',
  'docs/DDD.md',
  'docs/TDD.md',
  'docs/SCOPE_OF_WORK.md',
  'docs/DEFINITION_OF_DONE.md',
  'docs/KGX-ARCHITECTURE.md',
  'docs/README.md',
  'DESIGN.md',
  'design-system/MASTER.md',
  'design-system/pages/public-monograph.md',
  'design-system/pages/admin-atelier.md',
  'docs/diagrams/kgx-workers-d1-v3/README.md',
  'docs/decisions/README.md',
  'docs/decisions/2026-11-15-workers-hono-d1-conditional.md',
  'docs/decisions/2026-11-15-tdd-auth-providers-slo.md',
  'docs/decisions/2026-11-15-readiness-p01-p12-approved.md',
  'docs/decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md'
];

let checkedLinks = 0;
for (const relFile of LINK_CHECK_FILES) {
  const lines = getLines(relFile);
  if (!lines) {
    fail(`Missing document for link check: ${relFile}`);
    continue;
  }
  const baseDir = path.dirname(path.resolve(ROOT, relFile));
  lines.forEach((line, idx) => {
    const withoutCode = line.replace(/`[^`]*`/g, '');
    for (const m of withoutCode.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const rawTarget = m[1].trim();
      if (/^(https?:|mailto:|file:|conversation:|#)/.test(rawTarget)) continue;
      const targetPath = rawTarget.split('#')[0];
      if (!targetPath) continue;
      checkedLinks++;
      const resolved = path.resolve(baseDir, targetPath);
      if (!fs.existsSync(resolved)) {
        fail(`${relFile}:${idx + 1} broken relative link -> ${rawTarget}`);
      }
    }
  });
}

// 4. Number & token normalization helpers for D-16 content verification
function extractNormalizedNumbers(text) {
  const cleaned = text
    .replace(/^\s*\d+\.\s+/, ' ')
    .replace(/\[src:[^\]]+\]/g, ' ')
    .replace(/\]\([^)]+\)/g, '] ')
    .replace(/§[0-9A-Za-z.]+/g, ' ')
    .replace(/\bMục\s+\d+(?:\.\d+)*/g, ' ')
    .replace(/\b(SOW-F\d+|DEL-\d+|DOD-L\d+-\d+|BR-\d+|FR-\d+|NFR-\d+|DR-[A-Z]\d+|DV-\d+|TD-\d+|P\d+(?:–P\d+)?|BM-\d+|DISC-\d+|C-\d+|GATE-\d+(?:\.\.\d+)?|M-next-readiness-\d+|M[12]|T[1-4]|L[1-3])\b/g, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, ' ')
    .replace(/\bv\d+(?:\.\d+)*\b/gi, ' ')
    .replace(/\b(?:RFC\s*8785|RFC8785|SHA-?256|Ed25519|RS256|UTF-?8|IPv[46]|NAT64|WCAG\s*2\.2|ASVS\s*5\.0\.0|Top\s*10:(?:2021|2025)|A0\d:2021|AJV\s*2020-12|V\d{1,2}|H[1-6]|q80|w(?:480|960|1600|2400))\b/g, ' ')
    .replace(/\^\+84\[35789\]\[0-9\]\{8\}\$/g, ' ')
    .replace(/\b(?:127\.0\.0\.0\/8|10\.0\.0\.0\/8|172\.16\.0\.0\/12|192\.168\.0\.0\/16|169\.254\.169\.254)\b/g, ' ');

  const out = new Set();
  for (const m of cleaned.matchAll(/(?<![A-Za-z0-9_/-])(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|M|MiB|KiB|GB|MB|MP)?(?![A-Za-z0-9_])/g)) {
    const rawNum = m[1];
    const unit = m[2] || '';
    let digits = rawNum;
    if (/^\d{1,3}(\.\d{3})+$/.test(rawNum)) {
      digits = rawNum.replace(/\./g, '');
    } else if (/^\d{1,3}(,\d{3})+$/.test(rawNum)) {
      digits = rawNum.replace(/,/g, '');
    } else if (/^\d+,\d+$/.test(rawNum)) {
      digits = rawNum.replace(',', '.');
    }
    if (unit === 'k') {
      out.add(String(Math.round(Number(digits) * 1000)));
    } else if (unit === 'M') {
      out.add(String(Math.round(Number(digits) * 1000000)));
    } else {
      out.add(digits);
    }
  }
  return out;
}

function windowHasNumber(windowText, normNum) {
  const windowNums = extractNormalizedNumbersForWindow(windowText);
  if (windowNums.has(normNum)) return true;
  const equiv = {
    '1024': ['1KiB', '1 KiB'],
    '16384': ['16KiB', '16 KiB', '16.384'],
    '65536': ['64KiB', '64 KiB', '65.536'],
    '8000000': ['8MB', '8 MB', '8.000.000'],
    '20000000': ['20MB', '20 MB', '20.000.000', '20M'],
    '52000000': ['52MB', '52 MB', '52.000.000'],
    '40000000': ['40MP', '40 MP', '40.000.000'],
    '50000': ['50k', '50.000'],
    '70000': ['70k', '70.000'],
    '3000000': ['3M', '3.000.000'],
    '1000': ['1s', '1.000']
  };
  if (equiv[normNum]) {
    for (const alt of equiv[normNum]) {
      if (windowText.includes(alt)) return true;
    }
  }
  return false;
}

function extractNormalizedNumbersForWindow(windowText) {
  const out = new Set();
  for (const m of windowText.matchAll(/(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|M)?/g)) {
    const raw = m[1];
    const suffix = m[2] || '';
    if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
      out.add(raw.replace(/\./g, ''));
    } else if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
      out.add(raw.replace(/,/g, ''));
    } else if (/^\d+,\d+$/.test(raw)) {
      out.add(raw.replace(',', '.'));
    } else {
      out.add(raw);
    }
    if (suffix === 'k' && /^\d+$/.test(raw)) out.add(String(Number(raw) * 1000));
    if (suffix === 'M' && /^\d+$/.test(raw)) out.add(String(Number(raw) * 1000000));
  }
  return out;
}

const NON_ERROR_UPPER_SNAKE = new Set([
  'SCOPE_OF_WORK',
  'DEFINITION_OF_DONE',
  'PRODUCT_BRIEF',
  'LOCKED_DESIGN_AND_MVP_SCOPE',
  'NOT_TESTED',
  'NOT_APPLICABLE',
  'NOT_IMPLEMENTED',
  'OUT_OF_SCOPE',
  'BASELINE_CONDITIONALLY_READY',
  'MODEL_SWITCH_REQUIRED',
  'RETRY_WAIT'
]);

function extractErrorAndAuditCodes(text) {
  const cleaned = text.replace(/\[src:[^\]]+\]/g, ' ');
  const codes = new Set();
  for (const m of cleaned.matchAll(/\b([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\b/g)) {
    const code = m[1];
    if (!NON_ERROR_UPPER_SNAKE.has(code)) codes.add(code);
  }
  return codes;
}

function extractSqlTables(text) {
  const cleaned = text.replace(/\[src:[^\]]+\]/g, ' ');
  const tables = new Set();
  for (const tbl of sqlTableSet) {
    const re = new RegExp(`(?<![A-Za-z0-9_/-])${tbl}(?![A-Za-z0-9_/-])`);
    if (re.test(cleaned)) tables.add(tbl);
  }
  return tables;
}

const CITATION_RE = /\[src:\s*([^|\\[\]]+?)\s*\\?\|\s*([^@|\\[\]]+?)@([^:|\\[\]]+?):(\d+)\s*\]/g;

function parseAndVerifyCitations(docPath, lineNo, text) {
  const citations = [];
  for (const m of text.matchAll(CITATION_RE)) {
    const stableId = m[1].trim();
    const targetFile = m[2].trim();
    const version = m[3].trim();
    const targetLine = Number(m[4]);

    const isForbidden =
      targetFile.startsWith('sandbox-lab/') ||
      targetFile.includes('KGX-ARCHITECTURE') ||
      targetFile.includes('diagrams/') ||
      targetFile.includes('history/') ||
      (targetFile.startsWith('reports/') && targetFile !== 'reports/KGX-RELEASE-TEST-READINESS-SPEC.md');

    if (isForbidden) {
      fail(`${docPath}:${lineNo} cites forbidden non-normative source: ${targetFile}`);
      continue;
    }

    if (targetFile === 'reports/KGX-RELEASE-TEST-READINESS-SPEC.md' && !/^P(0[1-9]|1[0-2])/.test(stableId)) {
      fail(`${docPath}:${lineNo} cites KGX-RELEASE-TEST-READINESS-SPEC.md with non-P01..P12 StableID '${stableId}'`);
      continue;
    }

    const expectedVersion = APPROVED_VERSIONS[targetFile];
    if (!expectedVersion) {
      fail(`${docPath}:${lineNo} cites unapproved file '${targetFile}'`);
      continue;
    }
    if (version !== expectedVersion) {
      fail(`${docPath}:${lineNo} version mismatch for ${targetFile}: expected @${expectedVersion}, got @${version}`);
      continue;
    }

    if (!isValidStableId(stableId, targetFile)) {
      fail(`${docPath}:${lineNo} invalid StableID '${stableId}' for ${targetFile}`);
      continue;
    }

    const srcLines = getLines(targetFile);
    if (!srcLines) {
      fail(`${docPath}:${lineNo} missing cited file '${targetFile}'`);
      continue;
    }
    if (targetLine < 1 || targetLine > srcLines.length) {
      fail(`${docPath}:${lineNo} out-of-range line ${targetLine} for ${targetFile} (max ${srcLines.length})`);
      continue;
    }

    const exactLineText = srcLines[targetLine - 1];
    if (exactLineText.trim() === '') {
      fail(`${docPath}:${lineNo} cites blank line ${targetFile}:${targetLine}`);
      continue;
    }

    // Verify dotted parent block ownership
    if (stableId.includes('.') && targetFile === 'docs/contracts/schema.sqlite.sql') {
      const parentTbl = stableId.split('.')[0];
      const range = sqlTableRanges.get(parentTbl);
      if (!range || targetLine < range[0] || targetLine > range[1]) {
        fail(`${docPath}:${lineNo} '${stableId}' at ${targetFile}:${targetLine} is outside CREATE TABLE ${parentTbl} (${JSON.stringify(range)})`);
      }
    }
    if (stableId.includes('.') && targetFile === 'docs/contracts/openapi.json') {
      const parentSchema = stableId.split('.')[0];
      const range = openapiSchemaRanges.get(parentSchema);
      if (!range || targetLine < range[0] || targetLine > range[1]) {
        fail(`${docPath}:${lineNo} '${stableId}' at ${targetFile}:${targetLine} is outside schema ${parentSchema} (${JSON.stringify(range)})`);
      }
    }

    const start = Math.max(0, targetLine - 4);
    const end = Math.min(srcLines.length - 1, targetLine + 2);
    const windowText = srcLines.slice(start, end + 1).join('\n');

    if (!adrNames.has(stableId)) {
      const token = stableIdSearchToken(stableId);
      if (stableId.startsWith('§')) {
        const headingTrail = enclosingHeadingsAt(srcLines, targetLine);
        if (!windowText.includes(token) && !headingTrail.includes(token)) {
          fail(`${docPath}:${lineNo} Section '${stableId}' not active at ${targetFile}:${targetLine} (headings='${headingTrail}')`);
        }
      } else if (exactLineText.trim().startsWith('|') && ROW_KEYED_ID_RE.test(stableId)) {
        // Zero table-row bleed-over: row-keyed StableID must appear on the exact cited table row!
        if (!exactLineText.includes(token)) {
          fail(`${docPath}:${lineNo} Table-row StableID '${stableId}' not on exact row ${targetFile}:${targetLine} (zero bleed-over enforced)`);
        }
      } else if (!windowText.includes(token)) {
        fail(`${docPath}:${lineNo} StableID '${stableId}' (token '${token}') not found within ${targetFile}:${targetLine}±3`);
      }
    }

    citations.push({ stableId, targetFile, version, targetLine, windowText });
  }
  return citations;
}

function verifyNormativeClause(docPath, lineNo, clauseText) {
  const rawSrcCount = (clauseText.match(/\[src:/g) || []).length;
  const citations = parseAndVerifyCitations(docPath, lineNo, clauseText);
  if (citations.length !== rawSrcCount) {
    fail(`${docPath}:${lineNo} malformed [src: ...] tag syntax in: ${clauseText.slice(0, 120)}`);
    return 0;
  }

  const nums = extractNormalizedNumbers(clauseText);
  const codes = extractErrorAndAuditCodes(clauseText);
  const tables = extractSqlTables(clauseText);

  if ((nums.size > 0 || codes.size > 0 || tables.size > 0) && citations.length === 0) {
    fail(
      `${docPath}:${lineNo} normative clause has uncited facts (nums=[${[...nums]}], codes=[${[...codes]}], tables=[${[...tables]}]): ${clauseText.slice(0, 120)}`
    );
    return 0;
  }

  if (citations.length > 0) {
    const combinedWindow = citations.map(c => c.windowText).join('\n');
    for (const code of codes) {
      if (!combinedWindow.includes(code)) {
        fail(`${docPath}:${lineNo} code '${code}' not found in cited ±3 window(s)`);
      }
    }
    for (const tbl of tables) {
      if (!combinedWindow.includes(tbl)) {
        fail(`${docPath}:${lineNo} SQL table '${tbl}' not found in cited ±3 window(s)`);
      }
    }
    for (const num of nums) {
      if (!windowHasNumber(combinedWindow, num)) {
        fail(`${docPath}:${lineNo} number '${num}' not found in cited ±3 window(s) for clause: ${clauseText.slice(0, 110)}`);
      }
    }
  }
  return citations.length;
}

function splitClauses(text) {
  return text
    .split(/<br\s*\/?>/i)
    .map(s => s.trim())
    .filter(Boolean);
}

// 5. Audit SCOPE_OF_WORK.md and DEFINITION_OF_DONE.md
let totalCitations = 0;

function auditSoW() {
  const rel = 'docs/SCOPE_OF_WORK.md';
  const lines = getLines(rel);
  if (!lines) return;

  let currentSection = '';
  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (/^#{2,3}\s+/.test(line)) {
      currentSection = line.trim();
      return;
    }

    if (line.startsWith('|')) {
      const cells = splitTableCells(line);
      if (cells.length >= 2 && !/^:?-+:?$/.test(cells[0])) {
        const firstCol = cells[0].replace(/`/g, '').trim();
        if (/^[A-Z]{2,6}-[A-Z0-9]+$/.test(firstCol)) {
          const allowedPrefix =
            firstCol.startsWith('SOW-') ||
            firstCol.startsWith('DEL-') ||
            (firstCol.startsWith('DISC-') && currentSection.includes('10.2')) ||
            (firstCol.startsWith('C-') && currentSection.includes('8.2'));
          if (!allowedPrefix) {
            fail(`${rel}:${lineNo} defines unauthorized ID '${firstCol}' outside SOW-/DEL-`);
          }
        }
      }
    }

    if (
      !currentSection ||
      currentSection.startsWith('## 2.') ||
      currentSection.startsWith('### 10.1') ||
      currentSection.startsWith('## 11.')
    ) {
      totalCitations += parseAndVerifyCitations(rel, lineNo, line).length;
      return;
    }

    const trimmed = line.trim();
    if (!trimmed || trimmed === '---' || trimmed.startsWith('>')) {
      totalCitations += parseAndVerifyCitations(rel, lineNo, line).length;
      return;
    }

    if (trimmed.startsWith('|')) {
      const cells = splitTableCells(trimmed);
      if (cells.every(c => /^:?-+:?$/.test(c))) return;
      if (['Mã SoW', 'Thành phần', 'Mã', 'Giả định'].includes(cells[0].replace(/\*/g, '').trim())) return;

      if (currentSection.startsWith('## 3.')) {
        for (const clause of splitClauses(cells[2] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
      } else if (currentSection.startsWith('## 5.')) {
        for (const clause of splitClauses(cells[1] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
      } else if (currentSection.startsWith('## 7.')) {
        for (const clause of splitClauses(cells[2] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
      } else if (currentSection.includes('8.2')) {
        // C-01..C-09 runtime assumptions cell (col 1)
        for (const clause of splitClauses(cells[1] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
      } else if (currentSection.includes('10.2')) {
        for (const clause of splitClauses(cells[4] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
      } else {
        totalCitations += parseAndVerifyCitations(rel, lineNo, line).length;
      }
      return;
    }

    for (const clause of splitClauses(trimmed)) {
      totalCitations += verifyNormativeClause(rel, lineNo, clause);
    }
  });
}

const VALID_DOD_STATUSES = new Set(['PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED', 'NOT_APPLICABLE']);

function auditDoD() {
  const rel = 'docs/DEFINITION_OF_DONE.md';
  const lines = getLines(rel);
  if (!lines) return;

  let currentSection = '';
  const levelCounts = {
    1: { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 },
    2: { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 },
    3: { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 },
    4: { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 },
    5: { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 }
  };
  const tallyRows = {};

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (/^#{2,3}\s+/.test(line)) {
      currentSection = line.trim();
      return;
    }

    if (!currentSection || currentSection.startsWith('## 7.') || currentSection.startsWith('## 10.')) {
      totalCitations += parseAndVerifyCitations(rel, lineNo, line).length;
      return;
    }

    const trimmed = line.trim();
    if (!trimmed || trimmed === '---' || trimmed.startsWith('>')) {
      totalCitations += parseAndVerifyCitations(rel, lineNo, line).length;
      return;
    }

    const levelMatch = currentSection.match(/^## Cấp ([1-5])\b/);
    if (levelMatch && trimmed.startsWith('|')) {
      const lvl = Number(levelMatch[1]);
      const cells = splitTableCells(trimmed);
      if (cells.every(c => /^:?-+:?$/.test(c))) return;
      if (cells[0] === 'ID') return;

      const dodId = cells[0].replace(/`/g, '').trim();
      if (!new RegExp(`^DOD-L${lvl}-\\d{2}$`).test(dodId)) {
        fail(`${rel}:${lineNo} invalid DoD ID '${dodId}' in Level ${lvl}`);
        return;
      }

      for (const clause of splitClauses(cells[2] || '')) {
        totalCitations += verifyNormativeClause(rel, lineNo, clause);
      }
      totalCitations += parseAndVerifyCitations(rel, lineNo, cells[3] || '').length;
      totalCitations += parseAndVerifyCitations(rel, lineNo, cells[8] || '').length;

      const appTsStatus = (cells[6] || '').replace(/`/g, '').trim();
      const gateStatus = (cells[7] || '').replace(/`/g, '').trim();
      if (!VALID_DOD_STATUSES.has(appTsStatus)) {
        fail(`${rel}:${lineNo} (${dodId}) invalid Kết quả App TS Production status '${appTsStatus}'`);
      }
      if (!VALID_DOD_STATUSES.has(gateStatus)) {
        fail(`${rel}:${lineNo} (${dodId}) invalid Trạng thái Tổng status '${gateStatus}'`);
      }
      if ((appTsStatus === 'NOT_TESTED' || appTsStatus === 'BLOCKED') && gateStatus === 'FAIL') {
        fail(`${rel}:${lineNo} (${dodId}) borrows historical FAIL into Trạng thái Tổng while App TS is ${appTsStatus} (violates G-16)`);
      }

      levelCounts[lvl].total++;
      if (VALID_DOD_STATUSES.has(gateStatus)) levelCounts[lvl][gateStatus]++;
      return;
    }

    if (trimmed.startsWith('|')) {
      const cells = splitTableCells(trimmed);
      if (cells.every(c => /^:?-+:?$/.test(c))) return;
      const firstCol = (cells[0] || '').replace(/`/g, '').replace(/\*/g, '').trim();

      if (/^[A-Z]{2,6}-[A-Z0-9]+$/.test(firstCol)) {
        const ok =
          firstCol.startsWith('DOD-') ||
          firstCol.startsWith('DEL-') ||
          firstCol.startsWith('SOW-') ||
          (firstCol.startsWith('C-') && currentSection.includes('8.2'));
        if (!ok) {
          fail(`${rel}:${lineNo} defines unauthorized ID '${firstCol}' in DoD`);
        }
      }

      if (currentSection.startsWith('## 6.')) {
        if (firstCol.startsWith('Nhóm')) return;
        for (const clause of splitClauses(cells[2] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
        return;
      }

      if (currentSection.includes('8.1')) {
        if (firstCol.startsWith('Cổng DoD')) return;
        for (const clause of splitClauses(cells[4] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
        return;
      }

      if (currentSection.includes('8.2')) {
        if (firstCol === 'Mã') return;
        for (const clause of splitClauses(cells[1] || '')) {
          totalCitations += verifyNormativeClause(rel, lineNo, clause);
        }
        return;
      }

      if (currentSection.startsWith('## 9.')) {
        const mCap = firstCol.match(/^Cấp ([1-5])\b/);
        if (mCap) {
          tallyRows[Number(mCap[1])] = cells.slice(1).map(c => Number(c.replace(/`/g, '').replace(/\*/g, '').trim()));
        } else if (firstCol.startsWith('TỔNG CỘNG')) {
          tallyRows.total = cells.slice(1).map(c => Number(c.replace(/`/g, '').replace(/\*/g, '').trim()));
        }
        return;
      }
      return;
    }

    // Verify all DoD prose lines as normative clauses!
    for (const clause of splitClauses(trimmed)) {
      totalCitations += verifyNormativeClause(rel, lineNo, clause);
    }
  });

  const sum = { total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, NOT_APPLICABLE: 0 };
  for (let lvl = 1; lvl <= 5; lvl++) {
    const c = levelCounts[lvl];
    sum.total += c.total;
    for (const k of VALID_DOD_STATUSES) sum[k] += c[k];
    const row = tallyRows[lvl];
    const expectedArr = [c.total, c.PASS, c.FAIL, c.BLOCKED, c.NOT_TESTED, c.NOT_APPLICABLE];
    if (!row || JSON.stringify(row) !== JSON.stringify(expectedArr)) {
      fail(`${rel}: Section 9 tally mismatch for Cấp ${lvl}: expected ${JSON.stringify(expectedArr)}, got ${JSON.stringify(row)}`);
    }
  }
  const expectedTotal = [sum.total, sum.PASS, sum.FAIL, sum.BLOCKED, sum.NOT_TESTED, sum.NOT_APPLICABLE];
  if (!tallyRows.total || JSON.stringify(tallyRows.total) !== JSON.stringify(expectedTotal)) {
    fail(`${rel}: Section 9 TỔNG CỘNG mismatch: expected ${JSON.stringify(expectedTotal)}, got ${JSON.stringify(tallyRows.total)}`);
  }
}

auditSoW();
auditDoD();

if (totalCitations < 40) {
  fail(`Expected comprehensive normative citations (>= 40), found only ${totalCitations}`);
}

if (errors.length > 0) {
  console.error(JSON.stringify({ status: 'FAIL', errorCount: errors.length, errors }, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: 'PASS',
      checkedImmutableFiles: Object.keys(PINNED_HASHES).length,
      checkedRelativeLinks: checkedLinks,
      verifiedNormativeCitations: totalCitations,
      atlasV3BrowserValidation: atlasBrowser.status,
      openapiOperations: opCount,
      openapiSchemas: schemaCount,
      canonicalSqlTables: sqlTables.length,
      csvColumns: csvCols.length,
      productionEnabled: profileMod.readinessProfile.productionEnabled
    },
    null,
    2
  )
);
