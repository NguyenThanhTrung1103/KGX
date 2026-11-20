import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
const irDir = path.join(here, 'ir');
const workspace = path.resolve(here, '../../..');

const skill = [
  process.env.AK_DIAGRAM_DIR,
  'C:/Users/nguyen.thanh-trung9/.gemini/config/skills/ak-diagram',
  path.join(os.homedir(), '.codex/skills/ak-diagram')
].find(p => p && fs.existsSync(path.join(p, 'scripts/compiler/compile.mjs')));

if (!skill) throw Error('ak-diagram skill directory not found');

const { compile, validateIR, layoutScene } = await import(
  pathToFileURL(path.join(skill, 'scripts/compiler/compile.mjs')).href
);

const require = createRequire(path.join(workspace, 'sandbox-lab/package.json'));
const Ajv = require('ajv');
const ajv = new Ajv({ strict: false, allErrors: true });
for (const name of ['common', 'architecture', 'dataflow', 'sequence', 'workflow', 'lifecycle']) {
  ajv.addSchema(JSON.parse(fs.readFileSync(path.join(skill, 'schemas', `${name}.schema.json`), 'utf8')));
}

const grounding = JSON.parse(fs.readFileSync(path.join(here, 'grounding.json'), 'utf8'));
const hash = s => createHash('sha256').update(s).digest('hex');
const escape = s =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function hits(p, q, n) {
  const x0 = n.x + 1;
  const x1 = n.x + n.w - 1;
  const y0 = n.y + 1;
  const y1 = n.y + n.h - 1;
  if (Math.abs(p.y - q.y) < 0.01) {
    return p.y > y0 && p.y < y1 && Math.max(p.x, q.x) > x0 && Math.min(p.x, q.x) < x1;
  }
  if (Math.abs(p.x - q.x) < 0.01) {
    return p.x > x0 && p.x < x1 && Math.max(p.y, q.y) > y0 && Math.min(p.y, q.y) < y1;
  }
  return false;
}

const artifacts = [];
for (const name of fs.readdirSync(irDir).filter(x => /^\d{2}-.+\.json$/.test(x)).sort()) {
  const raw = fs.readFileSync(path.join(irDir, name), 'utf8');
  const spec = JSON.parse(raw);
  const check = ajv.getSchema(`https://agentkit.best/schemas/diagram/${spec.diagram_type}.schema.json`);
  if (!check(spec)) throw Error(`${name} schema ${JSON.stringify(check.errors)}`);

  const scene = layoutScene(validateIR(spec), spec);
  const vb = scene.viewBox;
  const inside = p => p.x >= vb.x - 0.5 && p.x <= vb.x + vb.w + 0.5 && p.y >= vb.y - 0.5 && p.y <= vb.y + vb.h + 0.5;
  const basename = name.slice(0, -5);

  for (let i = 0; i < scene.nodes.length; i++) {
    const n = scene.nodes[i];
    if (!inside(n) || !inside({ x: n.x + n.w, y: n.y + n.h })) {
      throw Error(`${name} node outside viewport: ${n.id}`);
    }
    for (let j = i + 1; j < scene.nodes.length; j++) {
      if (overlap(n, scene.nodes[j])) throw Error(`${name} node overlap: ${n.id} & ${scene.nodes[j].id}`);
    }
    const source = grounding.nodes.find(x => x.diagram === basename && x.id === n.id);
    if (!source || !fs.existsSync(path.join(workspace, source.source))) {
      throw Error(`${name} ungrounded node ${n.id} (${source?.source})`);
    }
  }
  for (const e of scene.edges) {
    if (e.points.some(p => !inside(p))) throw Error(`${name} edge outside viewport`);
    if (scene.kind !== 'sequence') {
      for (let i = 0; i < e.points.length - 1; i++) {
        for (const n of scene.nodes) {
          if (n.id !== e.source && n.id !== e.target && hits(e.points[i], e.points[i + 1], n)) {
            throw Error(`${name} edge crosses node ${n.id}`);
          }
        }
      }
    }
  }

  const html = compile(raw, { format: 'html' });
  const svg = compile(raw, { format: 'svg' });
  const fragment = compile(raw, { format: 'fragment' }).replace(/<script>[\s\S]*?<\/script>/g, '');
  if (svg !== compile(raw, { format: 'svg' }) || html !== compile(raw, { format: 'html' })) {
    throw Error(`${name} nondeterministic output`);
  }
  if (/<(script|img|iframe)[^>]+src\s*=\s*["']https?:|<link[^>]+href\s*=\s*["']https?:/i.test(html)) {
    throw Error('External resource embed');
  }

  fs.writeFileSync(path.join(here, `${basename}.html`), html);
  fs.writeFileSync(path.join(here, `${basename}.svg`), svg);
  artifacts.push({
    name: basename,
    irPath: `ir/${name}`,
    title: spec.meta.title,
    subtitle: spec.meta.subtitle,
    kind: spec.diagram_type,
    nodes: scene.nodes.length,
    edges: scene.edges.length,
    viewBox: vb,
    irSHA256: hash(raw),
    htmlSHA256: hash(html),
    svgSHA256: hash(svg),
    fragment
  });
  console.log(`${basename}: schema / grounding / geometry / offline / deterministic OK`);
}

const labels = [
  'System Topology',
  'Admin Auth & CSRF',
  'Rate Limit & Lead',
  'Streaming Media',
  'CSV v1 & SSRF',
  'Bounded Orchestrator',
  'Ledger & Restore',
  'Schema M001..M003',
  'Backfill & Cutover',
  'Release W1..W4'
];

const notes = [
  'Kien truc modular monolith pure Web-API (zero node:*/Buffer). Tat ca 11 hang muc readiness va ranh gioi sendBudgetPlan da dong [L]; R2/Images/Resend live thuoc cong W3/W4 [G].',
  'Admin Auth composition: RS256 JWKS + allowedSubjects 403 ACCESS_FORBIDDEN + SHA-256 D1 session + pre-CSRF & Origin + logout revoke & /cdn-cgi/access/logout.',
  'P12 Public Edge Rate Limiter: bo qua XFF/X-Real-IP, chuan hoa IPv6 /64, hash HMAC-SHA256, 10/10s & 60/1m read, 3/10m & 10/day lead (mien tru replay idempotencyKey).',
  'P05/P06/P09 Streaming Multipart (huy reader khi vuot 20MB / 10s idle / 60s wall) -> static image check -> 52MB + 4 transforms -> PUT_UNKNOWN -> 4 WebP resume -> gateway no-store.',
  'CSV v1 23 cot (5MiB, <=500 dong) cap IMPORT asset_work_pins atomic chong GC mark -> confirm giai phong theo dong; URL fetcher chan redirect >3 hops, DNS rebinding & private IPs.',
  'Bounded Orchestrator: chi reclaim job RUNNING het han (khong cuop PENDING), uu tien SLA xoa <=7d -> CONTACT_EMAIL (requireAdmissionProof=true chan bare fixtures) -> PROCESS_IMAGE -> GC cutover.',
  'Canonical 4-key <=1024B deletion ledger (0 PII), HMAC-SHA256 + SHA-256 readback, external Trust Anchor chong rollback, 14d backup & 30d purge gates, thu hoi session khi restore.',
  'Chuoi schema canonical + M-001 (frozen) + M-002 (APPROVED_DESIGN_PROFILE) + M-003 (checksums, cutover_gates, keys, signatures, append-only checkpoints, barriers, backup_objects).',
  'Backfill phan trang keyset quet het media_assets/variants truoc roi moi quet import_rows tao IMPORT pin (khac phuc skip theo thu tu UUID), sau do mo GC_CUTOVER=READY.',
  'W1 & W2 Local Multi-Runtime PASS (8/8 suites, 22/22 checks, NOT_IMPLEMENTED=0); W3 & W4 can do Cloudflare that (CPU 10ms, p95 latency, live bindings, DR drill) -> NO-GO.'
];

const runtime = fs
  .readFileSync(path.join(skill, 'assets/reader.js'), 'utf8')
  .replace(
    "document.addEventListener('keydown', (e) => {",
    "document.addEventListener('keydown', (e) => { if(!root.isConnected || root.closest('[hidden]')) return;"
  );

const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KGX | Architecture Atlas v3 (Post-Readiness v2.2)</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f1;color:#183127;font:15px/1.55 system-ui,'Segoe UI',sans-serif}header{padding:26px 30px 20px;background:#fff;border-bottom:1px solid #d6dfd7}.eyebrow{font:11px ui-monospace,monospace;letter-spacing:2px;color:#456958}h1{font:600 32px/1.2 system-ui;margin:9px 0}header p{max-width:980px;margin:8px 0;color:#526159}.state{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.badge{border:1px solid #a3bcae;padding:4px 10px;font-size:12px;border-radius:4px;background:#edf5ef}.ok{color:#155e3b;border-color:#84c3a1;background:#e6f6ec}.blocked{color:#8c2f24;border-color:#dcb0a7;background:#fff0ec}.links{display:flex;flex-wrap:wrap;gap:18px;font-size:13px}a{color:#17603e}.legend{padding:12px 30px;display:flex;flex-wrap:wrap;gap:14px;font-size:12px;background:#e8eee7;border-bottom:1px solid #cfdbcf}.tabs{padding:0 20px;display:flex;flex-wrap:wrap;background:#183127}.tabs button{background:transparent;border:0;border-right:1px solid #456050;padding:13px 12px;color:#eaf3ea;font:13px system-ui;cursor:pointer}.tabs button[aria-selected=true]{background:#cce5cc;color:#183127;font-weight:650}.tabs button:focus-visible{outline:3px solid #e6b64a;outline-offset:-3px}.panel{padding:14px 20px}.panel[hidden]{display:none}.note{background:white;border-left:4px solid #577d5f;padding:11px 16px;margin-bottom:12px;max-width:1400px}.downloads{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;padding:10px 0}.ak-diagram-root{max-width:none!important;width:100%!important;border-radius:5px!important}.ak-diagram-viewport{min-height:510px!important}.ak-diagram-title{max-width:52%;white-space:normal!important}.ak-diagram-toolbar,.ak-diagram-controls{flex-wrap:wrap!important}footer{padding:20px 30px;border-top:1px solid #ccd8cd;font-size:13px;color:#526159}footer strong{color:#183127}@media(max-width:700px){header{padding:18px}h1{font-size:24px}.legend{padding:10px 18px}.tabs{padding:0 8px}.tabs button{padding:11px 9px}.panel{padding:10px}.ak-diagram-title{max-width:100%}.ak-diagram-viewport{min-height:440px!important}}
</style></head><body>
<header><div class="eyebrow">KGX / ARCHITECTURE ATLAS V3 / DESCRIPTIVE NON-NORMATIVE (ADR 2026-11-16)</div><h1>Workers/Hono + D1 — Local Sandbox Readiness Slice (Descriptive)</h1><p><strong>Luu y chuan tac (ADR 2026-11-16):</strong> Atlas nay la tai lieu mo ta kien truc slice thu nghiem local (<code>sandbox-lab/</code>), <strong>khong phai nguon chuan tac</strong> de suy quy tac nghiep vu, security hay contract. Quy tac chuan tac nam tai <code>SDD v1.3</code>, <code>DDD v1.1</code>, <code>TDD v2.3 FINAL</code>, <code>contracts/</code> va <code>ADRs</code>.</p><div class="state"><span class="badge ok">DESCRIPTIVE SLICE · LOCAL 9/9 SUITES PASS</span><span class="badge">NORMATIVE BASELINE · TDD V2.3 FINAL</span><span class="badge blocked">PRODUCTION · NO-GO (EXTERNAL + EN02 PENDING)</span></div><div class="links"><a href="../../KGX-ARCHITECTURE.md">Tai lieu kien truc (mo ta)</a><a href="../../../reports/KGX-READINESS-COMPLETION-REPORT.md">Completion &amp; OWASP Report</a><a href="../../decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md">Quyet dinh ADR 2026-11-16</a><a href="../kgx-workers-d1-v2/index.html">Atlas v2 (lich su)</a><a href="README.md">Grounding &amp; Build README</a></div></header>
<div class="legend"><span><strong>L</strong> · Verified Local Multi-Runtime (Node + Bun + Miniflare D1)</span><span><strong>P</strong> · Production Target Adapter</span><span><strong>G</strong> · Open Cloud Gate W3/W4 (NO-GO)</span><span>Mau the hien vai tro; nhan L/P/G the hien muc bang chung.</span></div>
<nav class="tabs" role="tablist" aria-label="10 post-readiness architecture views">${artifacts.map((a, i) => `<button id="tab-${i}" role="tab" aria-controls="panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-index="${i}">${String(i + 1).padStart(2, '0')} ${labels[i]}</button>`).join('')}</nav>
${artifacts.map((a, i) => `<section id="panel-${i}" class="panel" role="tabpanel" aria-labelledby="tab-${i}" ${i === 0 ? '' : 'hidden'}><div class="note"><strong>${escape(a.title)}</strong><br>${escape(notes[i])}<br><small>Nhap node de xem mo ta · / tim kiem · R duong di · L vai tro · F toan man hinh · [ / ] guided view · keo/zoom.</small></div>${a.fragment}<div class="downloads"><a href="${a.name}.html">Reader rieng</a><a href="${a.name}.svg" download>SVG vector</a><a href="${a.irPath}" download>JSON IR</a></div></section>`).join('')}
<footer><strong>Local implementation &amp; multi-runtime tests da hoan tat (<code>NOT_IMPLEMENTED = 0</code>); Production van <code>NO-GO</code>.</strong> Khong tu suy dien Miniflare D1 / Node local PASS thanh W3/W4 Workers CPU 10ms, live R2/Images/Resend hoac DR cloud restore PASS.</footer>
<script>const tabs=[...document.querySelectorAll('[role=tab]')];function show(i){tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(i===j));t.tabIndex=i===j?0:-1;document.getElementById('panel-'+j).hidden=i!==j});window.dispatchEvent(new Event('resize'))}tabs.forEach((t,i)=>{t.addEventListener('click',()=>{show(i);history.replaceState(null,'','#'+(i+1))});t.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;show(j);tabs[j].focus()}})});function routeTab(){const m=/^#(10|[1-9])$/.exec(location.hash);if(m)show(Number(m[1])-1)}routeTab();window.addEventListener('hashchange',routeTab);</script><script>${runtime}</script></body></html>`;

fs.writeFileSync(path.join(here, 'index.html'), html);
fs.writeFileSync(
  path.join(here, 'build-manifest.json'),
  JSON.stringify(
    {
      generator: 'ak-diagram 3.0 typed IR compiler',
      architecture: grounding.architecture,
      architectureSHA256: hash(fs.readFileSync(path.join(workspace, grounding.architecture))),
      p01p12Decision: grounding.decision,
      p01p12DecisionSHA256: hash(fs.readFileSync(path.join(workspace, grounding.decision))),
      tddDecision: grounding.tddDecision,
      tddDecisionSHA256: hash(fs.readFileSync(path.join(workspace, grounding.tddDecision))),
      validation: [
        'AJV JSON Schema',
        'IR semantics',
        'source-grounded entities',
        'node bounds/overlap',
        'edge bounds/obstacles',
        'deterministic HTML/SVG',
        'no remote resource embeds'
      ],
      artifacts: artifacts.map(({ fragment, ...a }) => a),
      atlasSHA256: hash(html)
    },
    null,
    2
  ) + '\n'
);

console.log('Atlas v3 built: ' + path.join(here, 'index.html'));
