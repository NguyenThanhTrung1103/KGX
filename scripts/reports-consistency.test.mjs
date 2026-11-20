// ak:test — report consistency guard: scenario summary counts must equal the table, every row must carry an
// explicit result status, and the real-Cloudflare results must never be reported better than measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const md = fs.readFileSync(new URL('../reports/audit-action-catalog-review.md', import.meta.url), 'utf8');
const section = md.slice(md.indexOf('## 2. Scenario report'));
const rows = section.split('\n').filter(l => /^\|\s*\d+\s*\|/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.replace(/\*\*/g, '').trim()));
const STATUSES = new Set(['TEST_PASS', 'TEST_FAIL', 'NOT_TESTED', 'TEST_COVERED']);

test('scenario summary counts equal the table rows', () => {
  const count = sev => rows.filter(r => r[3] === sev).length;
  const m = section.match(/Summary: Critical (\d+) · High (\d+) · Medium (\d+) · Low (\d+) · Total (\d+)/);
  assert.ok(m, 'summary line present');
  assert.deepEqual(m.slice(1).map(Number), [count('Critical'), count('High'), count('Medium'), count('Low'), rows.length]);
});

test('every scenario row has an explicit result status', () => {
  for (const r of rows) assert.ok(STATUSES.has(r[5]), `row ${r[0]} status '${r[5]}'`);
});

test('real-cloud outcomes are not upgraded: #10 TEST_FAIL, #12 NOT_TESTED, #11 marked simulated-only', () => {
  const byId = Object.fromEntries(rows.map(r => [r[0], r]));
  assert.equal(byId['10'][5], 'TEST_FAIL');
  assert.equal(byId['12'][5], 'NOT_TESTED');
  assert.equal(byId['11'][5], 'TEST_PASS');
  assert.match(byId['11'].join(' '), /simulated/i);
});
