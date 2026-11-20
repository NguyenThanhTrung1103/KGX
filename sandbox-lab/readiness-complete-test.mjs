// Multi-runtime runner for complete readiness suite (Node real SQLite + Workers Miniflare D1 + HTTP entrypoints).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';
import { build } from 'esbuild';
import sharp from 'sharp';
import { splitSqlStatements } from './readiness/sql-splitter.mjs';
import { runCompleteChecks } from './readiness/complete-checks.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const workspace = path.dirname(root);
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const out = path.join(workspace, 'reports/raw/readiness-complete-' + runId);
fs.mkdirSync(out, { recursive: true });

const tracked = [
  'docs/contracts/schema.sqlite.sql',
  'sandbox-lab/readiness/migrations/M-next-readiness-001.sql',
  'sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql',
  'sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql',
  'sandbox-lab/core.mjs',
  'sandbox-lab/worker.mjs',
  'sandbox-lab/readiness/service.mjs',
  'sandbox-lab/readiness/integration.mjs',
  'sandbox-lab/readiness/multipart.mjs',
  'sandbox-lab/readiness/rate-limiter.mjs',
  'sandbox-lab/readiness/storage-admission.mjs',
  'sandbox-lab/readiness/media-pipeline.mjs',
  'sandbox-lab/readiness/csv-import.mjs',
  'sandbox-lab/readiness/backfill.mjs',
  'sandbox-lab/readiness/ledger-recovery.mjs',
  'sandbox-lab/readiness/orchestrator.mjs',
  'sandbox-lab/readiness/admin-composition.mjs',
  'sandbox-lab/readiness/complete-checks.mjs',
  'sandbox-lab/readiness-complete-test.mjs'
];
const hashFile = p => createHash('sha256').update(fs.readFileSync(path.join(workspace, p))).digest('hex');
const before = Object.fromEntries(tracked.map(p => [p, hashFile(p)]));

const schemaSql = fs.readFileSync(path.join(workspace, 'docs/contracts/schema.sqlite.sql'), 'utf8');
const m1Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-001.sql'), 'utf8');
const m2Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-002-approved-profile.sql'), 'utf8');
const m3Sql = fs.readFileSync(path.join(root, 'readiness/migrations/M-next-readiness-003-full-readiness.sql'), 'utf8');
const fullSql = [schemaSql, m1Sql, m2Sql, m3Sql].join('\n');
const migrationEntries = [
  { version: 'M-next-readiness-001', sql: m1Sql },
  { version: 'M-next-readiness-002-approved-profile', sql: m2Sql },
  { version: 'M-next-readiness-003-full-readiness', sql: m3Sql }
];

// Build valid and adversarial binary image corpus via Sharp once
function makeSyntheticPngHeaderBytes(width, height) {
  const ihdr = new Uint8Array(8 + 25 + 12);
  // PNG sig
  ihdr.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const v = new DataView(ihdr.buffer);
  v.setUint32(8, 13, false);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 12);
  v.setUint32(16, width, false);
  v.setUint32(20, height, false);
  ihdr[24] = 8; // bit depth
  ihdr[25] = 2; // RGB
  // IEND chunk right after
  v.setUint32(33, 0, false);
  ihdr.set([0x49, 0x45, 0x4e, 0x44], 37);
  return ihdr;
}

const pngValidBuf = await sharp({ create: { width: 480, height: 320, channels: 3, background: { r: 24, g: 49, b: 39 } } }).png().toBuffer();
const webpValidBuf = await sharp({ create: { width: 480, height: 320, channels: 3, background: { r: 24, g: 49, b: 39 } } }).webp({ quality: 80 }).toBuffer();

// Inject acTL chunk after IHDR to synthesize APNG animation attack
const apngFakeBuf = Buffer.concat([
  pngValidBuf.subarray(0, 33),
  Buffer.from([0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]),
  pngValidBuf.subarray(33)
]);

// Synthetic animated WebP RIFF VP8X + animation bit (0x02) + VP8L frame
const animWebpBuf = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 30, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
  0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0x02, 0, 0, 0, 9, 0, 0, 9, 0, 0,
  0x41, 0x4e, 0x49, 0x4d, 0, 0, 0, 0
]);

const fixturesB64 = {
  pngValid: pngValidBuf.toString('base64'),
  webpValid: webpValidBuf.toString('base64'),
  gifImg: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;').toString('base64'),
  apngFake: apngFakeBuf.toString('base64'),
  animWebpFake: animWebpBuf.toString('base64'),
  oversizeAxisPng: Buffer.from(makeSyntheticPngHeaderBytes(16385, 1)).toString('base64'),
  over40MpPng: Buffer.from(makeSyntheticPngHeaderBytes(7000, 6000)).toString('base64'),
  truncatedPng: pngValidBuf.subarray(0, Math.floor(pngValidBuf.length / 2)).toString('base64')
};

const results = [];

// 1. Node-real-SQLite
{
  const raw = new DatabaseSync(':memory:');
  try {
    raw.exec('PRAGMA foreign_keys=ON');
    raw.exec(fullSql);
    const prepare = q => {
      const stmt = a => ({
        first: async () => raw.prepare(q).get(...a) ?? null,
        all: async () => ({ results: raw.prepare(q).all(...a) }),
        run: async () => raw.prepare(q).run(...a)
      });
      return { ...stmt([]), bind: (...a) => stmt(a) };
    };
    const binding = {
      prepare,
      batch: async ss => {
        raw.exec('BEGIN IMMEDIATE');
        try {
          const outRes = [];
          for (const s of ss) outRes.push(await s.run());
          raw.exec('COMMIT');
          return outRes;
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      }
    };
    const res = await runCompleteChecks(binding, fixturesB64, migrationEntries);
    results.push({ runtime: 'Node-real-SQLite', ...res });
  } catch (e) {
    results.push({ runtime: 'Node-real-SQLite', status: 'HARNESS_ERROR', error: String(e.stack || e) });
    process.exitCode = 1;
  } finally {
    raw.close();
  }
}

// 2. Workers-Miniflare-D1 (real esbuild platform:'browser' + Miniflare D1)
{
  let mf;
  try {
    const bundle = await build({
      stdin: {
        contents: `
          import { runCompleteChecks } from './readiness/complete-checks.mjs';
          export default {
            async fetch(req, env) {
              const { fixturesB64, migrationEntries } = await req.json();
              return Response.json(await runCompleteChecks(env.DB, fixturesB64, migrationEntries));
            }
          };
        `,
        resolveDir: root
      },
      bundle: true,
      format: 'esm',
      platform: 'browser',
      write: false,
      logLevel: 'silent'
    });

    mf = new Miniflare({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: '2025-04-01',
      d1Databases: ['DB']
    });
    const d1 = await mf.getD1Database('DB');
    for (const stmt of splitSqlStatements(fullSql)) {
      await d1.prepare(stmt).run();
    }
    const resp = await mf.dispatchFetch('http://localhost/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fixturesB64, migrationEntries })
    });
    const body = await resp.json();
    results.push({ runtime: 'Workers-Miniflare-D1', ...body });
  } catch (e) {
    results.push({ runtime: 'Workers-Miniflare-D1', status: 'HARNESS_ERROR', error: String(e.stack || e) });
    process.exitCode = 1;
  } finally {
    await mf?.dispose();
  }
}

const after = Object.fromEntries(tracked.map(p => [p, hashFile(p)]));
const unchanged = JSON.stringify(before) === JSON.stringify(after);
const allChecks = results.flatMap(r => r.checks ?? []);
const summary = {
  PASS: allChecks.filter(c => c.status === 'PASS').length,
  FAIL: allChecks.filter(c => c.status === 'FAIL').length,
  HARNESS_ERROR: results.filter(r => r.status === 'HARNESS_ERROR').length
};
if (summary.FAIL || summary.HARNESS_ERROR || !unchanged) process.exitCode = 1;

const receipt = {
  runId,
  timestamp: new Date().toISOString(),
  node: process.version,
  production: 'NO-GO',
  scope: 'Local multi-runtime W1/W2 verification of 11 completed readiness modules and trust-boundary closure; no cloud/staging calls',
  sourceBefore: before,
  sourceAfter: after,
  unchangedDuringExecution: unchanged,
  summary,
  results
};

fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2));
fs.writeFileSync(path.join(workspace, 'reports/KGX-READINESS-COMPLETE-LATEST.json'), JSON.stringify({
  runId,
  receipt: path.relative(workspace, path.join(out, 'receipt.json')).replaceAll('\\', '/')
}, null, 2));

console.log(JSON.stringify({
  runId,
  summary,
  unchanged,
  failures: allChecks.filter(c => c.status === 'FAIL'),
  harnessErrors: results.filter(r => r.status === 'HARNESS_ERROR')
}));
