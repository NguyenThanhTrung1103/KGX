import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const irDir = path.join(here, 'ir');
fs.mkdirSync(irDir, { recursive: true });

// Verified workspace relative source files (checked by build-diagrams.mjs against grounding.json)
const F = {
  arch: 'docs/KGX-ARCHITECTURE.md',
  core: 'sandbox-lab/core.mjs',
  worker: 'sandbox-lab/worker.mjs',
  server: 'sandbox-lab/server.mjs',
  transport: 'sandbox-lab/transport.mjs',
  sqliteAdapter: 'sandbox-lab/sqlite-adapter.mjs',
  integration: 'sandbox-lab/readiness/integration.mjs',
  profile: 'sandbox-lab/readiness/profile.mjs',
  service: 'sandbox-lab/readiness/service.mjs',
  guards: 'sandbox-lab/readiness/guards.mjs',
  access: 'sandbox-lab/readiness/access-verifier.mjs',
  adminComp: 'sandbox-lab/readiness/admin-composition.mjs',
  rateLimiter: 'sandbox-lab/readiness/rate-limiter.mjs',
  multipart: 'sandbox-lab/readiness/multipart.mjs',
  mediaPipe: 'sandbox-lab/readiness/media-pipeline.mjs',
  storageAdm: 'sandbox-lab/readiness/storage-admission.mjs',
  csvImport: 'sandbox-lab/readiness/csv-import.mjs',
  orchestrator: 'sandbox-lab/readiness/orchestrator.mjs',
  ledger: 'sandbox-lab/readiness/ledger-recovery.mjs',
  backfill: 'sandbox-lab/readiness/backfill.mjs',
  sqlSplitter: 'sandbox-lab/readiness/sql-splitter.mjs',
  completeChecks: 'sandbox-lab/readiness/complete-checks.mjs',
  m001: 'sandbox-lab/readiness/migrations/M-next-readiness-001.sql',
  m002: 'sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql',
  m003: 'sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql',
  schema: 'docs/contracts/schema.sqlite.sql',
  csvContract: 'docs/contracts/projects-import-v1.csv',
  p01p12: 'docs/decisions/2026-11-15-readiness-p01-p12-approved.md',
  tdd: 'docs/TDD.md',
  goNoGo: 'reports/KGX-GO-NOGO.md',
  auditRun: 'sandbox-lab/post-integration-audit-run.mjs',
  completeTest: 'sandbox-lab/readiness-complete-test.mjs',
  cloudAdapters: 'sandbox-lab/readiness/cloud-adapters.mjs',
  scenTest: 'sandbox-lab/w3-w4-adapter-scenario-test.mjs',
  stagingGate: 'sandbox-lab/w3-w4-staging-gate.mjs'
};

const grounding = [];
let current = '';

const meta = (title, subtitle, views = []) => ({
  title,
  subtitle,
  description: 'KGX Workers/Hono + D1 post-readiness v2.2. [L] Local multi-runtime verified 9/9 suites (Node, Bun, Workers Miniflare D1/R2/KV); [S] Free-tier Cloud Staging GATE-1..7 PASS; [P] Production adapter target; [G] Open W3/W4 external & EN02 gate (Production NO-GO).',
  locale: 'vi',
  visual_preset: 'classic',
  theme: 'light',
  animation: 'none',
  views
});

const view = (id, title, narrative, focus_nodes) => ({ id, title, narrative, focus_nodes });

const comp = (id, label, role, layer, description, status = 'L', source = F.arch) => {
  grounding.push({ diagram: current, id, status, source, claim: description });
  return { id, label: `[${status}] ${label}`, role, layer, description, tags: [status] };
};
const conn = (from, to, label = '', kind = 'sync') => ({ from, to, label, kind });

const part = (id, label, role = 'service', status = 'L', source = F.arch) => {
  grounding.push({ diagram: current, id, status, source, claim: `${label} (${role})` });
  return { id, label: `[${status}] ${label}`, role };
};
const msg = (from, to, label, kind = 'sync-call', note) => ({ from, to, label, kind, ...(note ? { note } : {}) });

const lane = (id, label, role) => ({ id, label, role });
const step = (id, label, laneId, kind = 'action', description = '', status = 'L', source = F.arch) => {
  grounding.push({ diagram: current, id, status, source, claim: description || label });
  return { id, label: `[${status}] ${label}`, lane: laneId, kind, description, tags: [status] };
};
const trans = (from, to, label = '', kind = 'normal') => ({ from, to, label, kind });

const dfStage = (id, label, order) => ({ id, label, order });
const dfNode = (id, label, role, stage, classification, description, status = 'L', source = F.ledger) => {
  grounding.push({ diagram: current, id, status, source, claim: description });
  return { id, label: `[${status}] ${label}`, description, role, stage, classification };
};
const dfFlow = (from, to, label = '') => ({ from, to, label });

const lcLane = (id, label) => ({ id, label });
const lcState = (id, label, laneId, kind = 'active', description = '', status = 'L', source = F.backfill) => {
  grounding.push({ diagram: current, id, status, source, claim: description || label });
  return { id, label: `[${status}] ${label}`, description, lane: laneId, kind };
};
const lcTrans = (from, to, event, kind = 'normal') => ({ from, to, event, kind });

function writeIR(name, type, body, title, subtitle, views = []) {
  const spec = {
    schema_version: 1,
    diagram_type: type,
    meta: meta(
      title,
      subtitle,
      views.length
        ? [view('overview', 'Toan canh', 'Hien toan bo thanh phan va luong da noi trong he thong.', []), ...views]
        : []
    ),
    ...body
  };
  fs.writeFileSync(path.join(irDir, `${name}.json`), JSON.stringify(spec, null, 2) + '\n');
}

// 1. System Topology (architecture)
current = '01-system-topology';
writeIR(current, 'architecture', {
  components: [
    comp('visitor', 'Public Browser / Client', 'frontend', 0, 'Doc cong trinh PUBLISHED, khong bao gio truy cap truc tiep D1/R2.', 'L', F.core),
    comp('admin-ui', 'Solo Admin via Access', 'frontend', 0, 'Quan tri CMS/Media/CSV/Leads qua Cloudflare Access + IdP MFA.', 'P', F.adminComp),
    comp('edge', 'HTTPS & CF-Connecting-IP', 'gateway', 1, 'Bo qua X-Forwarded-For/X-Real-IP gia mao; chuan hoa IPv6 /64.', 'L', F.rateLimiter),
    comp('hono-core', 'Hono Entrypoint (core/worker)', 'gateway', 1, 'Pure Web-API router, security headers (no-store, CSP none), DomainError Retry-After.', 'L', F.core),
    comp('rate-limit', 'HMAC Edge Rate Limiter', 'auth', 2, 'Atomic rate_limit_windows: 10/10s + 60/1m read, 3/10m + 10/day lead.', 'L', F.rateLimiter),
    comp('auth-comp', 'Access JWT + DB Session + CSRF', 'auth', 2, 'RS256 JWKS + sub allowlist (403) + HttpOnly session + Origin/CSRF + fail-closed config.', 'L', F.adminComp),
    comp('media-gw', 'Private Media Gateway', 'gateway', 2, 'Chi serve w480..w2400 khi ref PUBLISHED/homepage active; SOURCE luon 404; no-store.', 'L', F.adminComp),
    comp('domain-svc', 'ReadinessService & Domain', 'backend', 3, 'Transaction assertions plan(), lead/job atomic, sendBudgetPlan requireAdmissionProof.', 'L', F.service),
    comp('media-pipe', 'Multipart + Image + Storage Quota', 'backend', 3, 'Streaming 20MB cancel, static PNG/JPEG/WebP <=40MP, 52MB + 4 transforms admission.', 'L', F.mediaPipe),
    comp('csv-ssrf', 'CSV v1 + SSRF Remote Fetcher', 'backend', 3, '23-col CSV v1 atomic IMPORT pins + HTTPS allowlist <=3 hops, chong DNS rebind.', 'L', F.csvImport),
    comp('orch', 'Bounded Orchestrator', 'worker', 3, 'Reclaim expired RUNNING, uu tien SLA <=7d -> Email (proof) -> Images -> GC cutover.', 'L', F.orchestrator),
    comp('ledger-rec', 'Deletion Ledger & Restore Barrier', 'backend', 4, 'Canonical 4-key <=1024B, HMAC-SHA256, external Trust Anchor, 14d/30d gates.', 'L', F.ledger),
    comp('backfill', 'Migration Checksums & Backfill', 'backend', 4, 'Tamper check M-001..M-003, keyset media backfill truoc khi pin import va mo GC.', 'L', F.backfill),
    comp('d1-db', 'D1 / SQLite (M-001..M-003)', 'database', 5, 'Canonical schema + readiness triggers/assertions, Miniflare D1 & Node SQLite verified.', 'L', F.m003),
    comp('r2-store', 'R2 Private Object Store', 'storage', 5, 'Memory/local store verified [L]; R2 binding cloud that can do kiem chung o W3 [G].', 'G', F.mediaPipe),
    comp('ext-apis', 'Resend / CF Images / Access Live', 'external', 5, 'External providers ngoai DB transaction; live conformance & 10ms CPU dang cho W3/W4.', 'G', F.goNoGo)
  ],
  boundaries: [
    { id: 'worker-monolith', label: 'Pure Web-API Worker Monolith (zero node:* / Buffer)', role: 'cluster', components: ['hono-core', 'rate-limit', 'auth-comp', 'media-gw', 'domain-svc', 'media-pipe', 'csv-ssrf', 'orch', 'ledger-rec', 'backfill'] },
    { id: 'cloud-gates', label: 'Open Cloud Gates W3/W4 (Production NO-GO)', role: 'external-zone', components: ['r2-store', 'ext-apis'] }
  ],
  connections: [
    conn('visitor', 'edge', 'public GET / POST'),
    conn('admin-ui', 'edge', 'Admin HTTPS + Access JWT'),
    conn('edge', 'hono-core', 'fetch(req, env)'),
    conn('hono-core', 'rate-limit', '/api/v1/public/* & /media/*'),
    conn('hono-core', 'auth-comp', '/api/v1/auth/* & /admin/*'),
    conn('hono-core', 'media-gw', '/media/:id/:profile'),
    conn('rate-limit', 'domain-svc', 'allowed public lead'),
    conn('auth-comp', 'domain-svc', 'verified admin command'),
    conn('auth-comp', 'media-pipe', 'admin upload'),
    conn('auth-comp', 'csv-ssrf', 'admin CSV import'),
    conn('media-gw', 'd1-db', 'verify PUBLISHED ref'),
    conn('media-gw', 'r2-store', 'stream variant bytes', 'stream'),
    conn('domain-svc', 'd1-db', 'atomic batch + assertions'),
    conn('media-pipe', 'd1-db', 'PUT_UNKNOWN -> VERIFIED'),
    conn('media-pipe', 'r2-store', 'private source + 4 WebP', 'stream'),
    conn('csv-ssrf', 'd1-db', 'IMPORT work pins'),
    conn('orch', 'domain-svc', 'dispatchEmail(proof=true)'),
    conn('orch', 'ledger-rec', 'SLA export / hardDelete'),
    conn('orch', 'media-pipe', 'PROCESS_IMAGE'),
    conn('orch', 'backfill', 'assertHandlerCompatible'),
    conn('ledger-rec', 'd1-db', 'checkpoints & barriers'),
    conn('backfill', 'd1-db', 'keyset cursors & GC_CUTOVER'),
    conn('orch', 'ext-apis', 'Resend / Images (W3 gate)', 'async')
  ]
}, '01 · System Topology (v2.2 Post-Readiness)', 'Modular monolith pure Web-API da hoan thien local; R2/Images/Resend live van la cong W3/W4 (Production NO-GO)', [
  view('public-edge', 'Public & Rate Limit', 'Request public di qua CF-Connecting-IP HMAC limiter truoc khi vao D1.', ['visitor', 'edge', 'hono-core', 'rate-limit', 'media-gw', 'd1-db']),
  view('admin-sec', 'Admin & Import', 'Access JWKS + sub allowlist + DB session + CSRF + Streaming upload + CSV v1.', ['admin-ui', 'auth-comp', 'media-pipe', 'csv-ssrf', 'd1-db']),
  view('worker-bg', 'Background & Recovery', 'Bounded orchestrator, deletion ledger, backfill cutover va cong W3/W4.', ['orch', 'ledger-rec', 'backfill', 'domain-svc', 'ext-apis', 'r2-store'])
]);

// 2. Admin Auth, Session & CSRF (sequence)
current = '02-admin-auth-session-csrf';
writeIR(current, 'sequence', {
  participants: [
    part('browser', 'Admin Browser', 'client', 'L', F.completeChecks),
    part('hostguard', 'Host / Origin & Config', 'gateway', 'L', F.adminComp),
    part('access', 'Access Verifier (JWKS)', 'service', 'L', F.access),
    part('guards', 'Subject Allowlist', 'service', 'L', F.guards),
    part('session', 'Session & CSRF Routes', 'service', 'L', F.adminComp),
    part('db', 'D1 / SQLite (admin/sessions)', 'database', 'L', F.schema)
  ],
  messages: [
    msg('hostguard', 'hostguard', 'assertSafeProductionAuthConfig: deny allowTestBypass/http issuer', 'self-call'),
    msg('browser', 'hostguard', 'GET /api/v1/auth/csrf (wrong host workers.dev -> 403 ORIGIN_FORBIDDEN)'),
    msg('hostguard', 'access', 'verifyDetailed(cf-access-jwt-assertion RS256)'),
    msg('access', 'guards', 'Check allowedSubjects via verifyIdentityClaims'),
    msg('guards', 'browser', 'Non-allowlisted sub -> 403 ACCESS_FORBIDDEN (no auto-signup)', 'error'),
    msg('guards', 'session', 'Verified sub + pre-provisioned admin_users active=1'),
    msg('session', 'browser', '200 csrfToken + Set-Cookie kgx_pre_csrf (HttpOnly, Lax, Secure)', 'return'),
    msg('browser', 'hostguard', 'POST /api/v1/auth/login (Origin + kgx_pre_csrf + X-CSRF-Token)'),
    msg('session', 'db', 'INSERT sessions(SHA-256 token_hash, csrf_hash, idle/abs expiry)'),
    msg('db', 'browser', '200 Set-Cookie kgx_session + rotated csrfToken', 'return'),
    msg('browser', 'session', 'PUT/POST /api/v1/admin/* (Access JWT + kgx_session + X-CSRF-Token + Origin)'),
    msg('session', 'db', 'Verify session not revoked + update idle_expires_at (+30m)'),
    msg('db', 'browser', '200 / 202 mutation committed or 403/401/409/422', 'return'),
    msg('browser', 'session', 'POST /api/v1/auth/logout (CSRF protected)'),
    msg('session', 'db', 'UPDATE sessions SET revoked_at=now'),
    msg('session', 'browser', '200 X-Access-Logout-Url: /cdn-cgi/access/logout', 'return')
  ]
}, '02 · Admin Access JWT, Session & CSRF', 'INT-AU3 (KGX-AU01..05, EN01): Access RS256 + allowlist 403 + pre-CSRF + DB session rotation & logout', [
  view('login', 'Bootstrap & Login', 'Host allowlist, JWKS subject allowlist 403 va CSRF pre-cookie.', ['browser', 'hostguard', 'access', 'guards', 'session', 'db']),
  view('logout', 'Session & Logout', 'Kiem tra DB session + CSRF cho moi mutation va logout xoa session + Access URL.', ['browser', 'session', 'db'])
]);

// 3. Public Edge Rate Limit & Lead Admission (sequence)
current = '03-public-edge-rate-limit-lead-admission';
writeIR(current, 'sequence', {
  participants: [
    part('visitor', 'Public Client', 'client', 'L', F.completeChecks),
    part('ipguard', 'Trusted IP Extractor', 'gateway', 'L', F.rateLimiter),
    part('limiter', 'HMAC Rate Limiter', 'service', 'L', F.rateLimiter),
    part('runtime', 'Readiness Runtime', 'service', 'L', F.integration),
    part('svc', 'ReadinessService', 'service', 'L', F.service),
    part('db', 'D1 / SQLite Tables', 'database', 'L', F.m001)
  ],
  messages: [
    msg('visitor', 'ipguard', 'Request with X-Forwarded-For (spoofed) / CF-Connecting-IP'),
    msg('ipguard', 'ipguard', 'Ignore XFF/X-Real-IP; canonicalize IPv6 /64', 'self-call'),
    msg('ipguard', 'visitor', 'Missing CF-Connecting-IP (fallback=false) -> 503 CLIENT_IP_UNAVAILABLE', 'error'),
    msg('ipguard', 'limiter', 'HMAC-SHA256(key, scope + canonical_ip)'),
    msg('limiter', 'db', 'Atomic batch: assert counter < limit & increment rate_limit_windows'),
    msg('db', 'visitor', 'Burst 10/10s, 60/1m read or 3/10m, 10/day lead exceeded -> 429 Retry-After', 'error'),
    msg('visitor', 'limiter', 'POST /api/v1/public/leads with existing Idempotency-Key'),
    msg('limiter', 'db', 'Existing leads row exempts 3/10m & 10/day quota caps (burst 10/10s still holds)', 'return'),
    msg('limiter', 'runtime', 'Origin check -> runtime.submit(input)'),
    msg('runtime', 'svc', 'Attach EMAIL_DAY/EMAIL_MONTH (fresh <=60s) & maxPending=70 / 15m oldestAllowed'),
    msg('svc', 'db', 'Atomic plan: assertions + reserve quota + INSERT lead/job/intent/receipt'),
    msg('db', 'visitor', '201 receiptCode (0 raw IPs ever stored in DB)', 'return')
  ]
}, '03 · Public Edge Rate Limit & Lead Admission', 'INT-UT3 (P12): Bo qua header gia mao, chuan hoa IPv6 /64, hash HMAC-SHA256 va admission control truoc khi luu lead');

// 4. Streaming Media, Image Header Guard & R2/Images Pipeline (workflow)
current = '04-streaming-media-r2-images-pipeline';
writeIR(current, 'workflow', {
  lanes: [
    lane('stream', 'Streaming Edge Guard', 'frontend'),
    lane('quota', 'Storage & Image Admission', 'orchestrator'),
    lane('worker', 'R2 & Images Worker', 'worker'),
    lane('delivery', 'Private Media Gateway', 'approver')
  ],
  steps: [
    step('upload', 'POST multipart stream', 'stream', 'start', 'parseStreamingMultipartUpload doc ReadableStream tung chunk.', 'L', F.multipart),
    step('bounds', 'Bounds & Timeout Check', 'stream', 'decision', '20MB file / 20.06MB env / 16KB hdr / 255B name / 10s idle / 60s wall -> reader.cancel().', 'L', F.multipart),
    step('abort', '413/400/422/503 + Cancel Reader', 'stream', 'terminal-failure', 'Huy stream ngay khi vuot gioi han hoac timeout, khong buffer tron file.', 'L', F.multipart),
    step('header', 'inspectImageHeader (No Anim)', 'stream', 'decision', 'Tu choi GIF, APNG acTL, animated WebP ANIM/ANMF, file cut (415) & >16384px/40MP (413).', 'L', F.multipart),
    step('reserve', 'reserveMediaUploadQuota', 'quota', 'action', 'Dat cho 52MB STORAGE + 4 TRANSFORMS; tinh backup factor <= 7GB & <= 3500.', 'L', F.storageAdm),
    step('put-unk', 'Mark PUT_UNKNOWN -> R2 Put/Head', 'worker', 'action', 'Ghi PUT_UNKNOWN truoc R2 put; doi soat SHA-256 + byteSize thanh VERIFIED.', 'L', F.mediaPipe),
    step('job', 'Enqueue PROCESS_IMAGE Job', 'worker', 'action', 'Luu background_jobs + journal UPLOADING sau khi source verified.', 'L', F.mediaPipe),
    step('variants', '4 WebP Profiles w480..w2400', 'worker', 'subprocess', 'Chay tuan tu, resume dung object key/checksum khong transform lai profile da VERIFIED; IMAGES auto_retry_until=NULL.', 'L', F.mediaPipe),
    step('settle', 'settleMediaUploadQuota -> READY', 'quota', 'action', 'Quyet toan dung so bytes thuc te (source + 4 WebP), giai phong pin va chuyen READY.', 'L', F.storageAdm),
    step('gateway', 'GET /media/:id/:profile', 'delivery', 'decision', 'Chi serve w480..w2400 cho asset gắn project PUBLISHED hoac homepage_media_refs; SOURCE luon 404.', 'L', F.adminComp),
    step('serve', 'Serve WebP (Cache-Control: no-store)', 'delivery', 'terminal-success', 'Tra anh private kem nosniff & no-store; unpublish lap tuc chan request moi (404).', 'L', F.adminComp)
  ],
  transitions: [
    trans('upload', 'bounds'),
    trans('bounds', 'abort', 'overflow / multi-part / timeout', 'branch-false'),
    trans('bounds', 'header', 'within stream bounds', 'branch-true'),
    trans('header', 'abort', 'anim / corrupt / >40MP', 'branch-false'),
    trans('header', 'reserve', 'static valid image', 'branch-true'),
    trans('reserve', 'abort', 'headroom exhausted (503)', 'exception'),
    trans('reserve', 'put-unk'),
    trans('put-unk', 'job'),
    trans('job', 'variants'),
    trans('variants', 'settle'),
    trans('settle', 'gateway'),
    trans('gateway', 'abort', 'SOURCE or unpublished (404)', 'branch-false'),
    trans('gateway', 'serve', 'published ref active', 'branch-true')
  ]
}, '04 · Streaming Multipart, Image Guard & Media Pipeline', 'INT-IE3, INT-IE4, INT-SC2, INT-IN2: Streaming cancel, static image guard, 52MB admission va 4 WebP resume', [
  view('ingest', 'Upload & Image Guards', 'Kiem soat byte/header/animation va stream cancellation truoc khi ghi R2.', ['upload', 'bounds', 'abort', 'header', 'reserve']),
  view('process', 'Crash-Resumable Variants & Gateway', 'Resume khong lap transform, settle bytes chinh xac va gateway no-store.', ['put-unk', 'job', 'variants', 'settle', 'gateway', 'serve'])
]);

// 5. CSV v1, IMPORT Work Pins & Controlled Remote SSRF (workflow)
current = '05-csv-v1-url-import-work-pins';
writeIR(current, 'workflow', {
  lanes: [
    lane('csv', 'CSV v1 Validator & Batch', 'orchestrator'),
    lane('ssrf', 'Controlled Remote Fetcher', 'system'),
    lane('gc', 'Work Pins & GC Protection', 'worker')
  ],
  steps: [
    step('upload-csv', 'uploadAndValidateCsvImport', 'csv', 'start', 'Parse du 23 cot chuan projects-import-v1.csv, <=5MiB, <=500 dong (>500 -> 413 CSV_ROW_LIMIT).', 'L', F.csvContract),
    step('ssrf-url', 'fetchControlledRemoteImage', 'ssrf', 'decision', 'Chi cho phep https:, host trong allowedHosts, redact user:pass trong loi/log.', 'L', F.csvImport),
    step('dns-hop', 'Hop Redirects <=3 & DNS Rebind Guard', 'ssrf', 'decision', '20s deadline; resolveHostIps chan 127.0.0.1, 10.x, 169.254.169.254, ::1 o moi hop.', 'L', F.csvImport),
    step('reject-ssrf', '422 REMOTE_SOURCE_FORBIDDEN / REDIRECT_LIMIT', 'ssrf', 'terminal-failure', 'Fail closed khong ro ri credential khi host/IP/redirect khong hop le.', 'L', F.csvImport),
    step('validated', 'Commit VALIDATED + Atomic IMPORT Pins', 'gc', 'action', 'Tao asset_work_pins(owner_type=IMPORT) ngay trong batch VALIDATED cho moi media:<uuid>.', 'L', F.csvImport),
    step('gc-blocked', 'GC Mark Blocked (422 MEDIA_REFERENCE_INVALID)', 'gc', 'action', 'Khong cho phep GC xoa asset dang nam trong batch import cho confirm.', 'L', F.service),
    step('confirm', 'confirmCsvImportBatch -> DRAFT + Release Pins', 'csv', 'terminal-success', 'Tao projects status=DRAFT (khong ghi de project cu) va giai phong pin theo tung dong.', 'L', F.csvImport)
  ],
  transitions: [
    trans('upload-csv', 'validated', 'schema & <=500 rows OK', 'branch-true'),
    trans('upload-csv', 'ssrf-url', 'remote cover/gallery URLs', 'normal'),
    trans('ssrf-url', 'reject-ssrf', 'credentials / bad host', 'branch-false'),
    trans('ssrf-url', 'dns-hop', 'https allowlisted', 'branch-true'),
    trans('dns-hop', 'reject-ssrf', 'private IP / >3 hops', 'branch-false'),
    trans('dns-hop', 'validated', 'valid static image bytes', 'branch-true'),
    trans('validated', 'gc-blocked'),
    trans('validated', 'confirm'),
    trans('confirm', 'gc-blocked', 'IMPORT pin deleted', 'normal')
  ]
}, '05 · CSV v1 Import, Atomic Work Pins & SSRF Guard', 'INT-DI2 (KGX-DI01, KGX-IN03): Full 23-column CSV v1, chong GC xoa nham khi cho confirm va chong SSRF/DNS rebinding');

// 6. Bounded Orchestrator & Admission Proof Closure (workflow)
current = '06-bounded-scheduler-orchestrator';
writeIR(current, 'workflow', {
  lanes: [
    lane('gate', 'Pre-Tick Guards & Reclaim', 'orchestrator'),
    lane('prio', 'Strict Priority Queue (extUnits<=1)', 'worker'),
    lane('proof', 'Trust Boundary & GC Cutover', 'approver')
  ],
  steps: [
    step('tick', 'runTick({pageSize<=10, externalUnits<=1})', 'gate', 'start', 'Validation bounds (422 neu pageSize>10 hoac externalUnits>1 theo P08), khoi chay cron bounded.', 'L', F.orchestrator),
    step('barriers', 'assertRestoreClear + Handler Version', 'gate', 'decision', 'Fail closed (503/409) neu restore_barriers dang ACTIVE/FAILED hoac handlerVersion cu.', 'L', F.backfill),
    step('reclaim', 'Reclaim ONLY Expired RUNNING Leases', 'gate', 'action', 'Chi quet RUNNING lease_until<=now -> RETRY_WAIT/FAILED; tuyet doi khong cuop job PENDING.', 'L', F.orchestrator),
    step('p1-del', 'Priority 1: <=7d Deletion SLA & Hard Delete', 'prio', 'action', 'Xuat pending ledger_exports va hardDelete lead LEDGERED; cap nhat maintenance_checkpoints.', 'L', F.orchestrator),
    step('p2-mail', 'Priority 2: Claim Due CONTACT_EMAIL', 'prio', 'action', 'Lay toi da 1 intent PREPARED/UNKNOWN khi remainingExternal > 0.', 'L', F.orchestrator),
    step('adm-check', 'dispatchEmail(..., {requireAdmissionProof: true})', 'proof', 'decision', 'sendBudgetPlan kiem quota_reservations; intent fixture khong co proof bi tu choi ngay!', 'L', F.service),
    step('deny-bare', '503 MISSING_ADMISSION_RESERVATION', 'proof', 'terminal-failure', 'Dong rui ro sendBudgetPlan legacy fallback; 0 cuoc goi provider ngoai.', 'L', F.service),
    step('send-ok', 'External Email Port -> CONFIRMED / UNKNOWN', 'prio', 'terminal-success', 'Fenced finishSend voi lease_token & quyet toan quota_windows.', 'L', F.service),
    step('p3-img', 'Priority 3: PROCESS_IMAGE Resumable Job', 'prio', 'action', 'Chay processMediaGenerationJob khi con externalUnits.', 'L', F.mediaPipe),
    step('p4-gc', 'Priority 4: GC Mark/Sweep (Cutover Gated)', 'proof', 'decision', 'Chi chay khi cutover_gates(GC_CUTOVER).state == READY; bo qua pin/backup.', 'L', F.orchestrator)
  ],
  transitions: [
    trans('tick', 'barriers'),
    trans('barriers', 'deny-bare', 'barrier active / mixed ver', 'branch-false'),
    trans('barriers', 'reclaim', 'clear & compatible', 'branch-true'),
    trans('reclaim', 'p1-del'),
    trans('p1-del', 'p2-mail'),
    trans('p2-mail', 'adm-check'),
    trans('adm-check', 'deny-bare', 'no quota_reservations (trust fix)', 'branch-false'),
    trans('adm-check', 'send-ok', 'admitted reservation verified', 'branch-true'),
    trans('p2-mail', 'p3-img'),
    trans('p3-img', 'p4-gc')
  ]
}, '06 · Bounded Orchestrator & sendBudgetPlan Closure', 'TRUST-BOUNDARY fix: Reclaim an toan khong cuop PENDING, uu tien SLA xoa va bat buoc requireAdmissionProof=true');

// 7. Deletion Ledger, External Anchor & Restore Barrier (dataflow)
current = '07-deletion-ledger-anchor-restore-barrier';
writeIR(current, 'dataflow', {
  stages: [
    dfStage('s0', 'Tombstone & Minimize', 0),
    dfStage('s1', 'Sign & Anchor Export', 1),
    dfStage('s2', 'Backup & Restore Barrier', 2),
    dfStage('s3', 'Replay & 30d Purge', 3)
  ],
  nodes: [
    dfNode('tombstone', 'tombstone + Suppress Email', 'source', 's0', 'pii', 'An lead ngay, dat hard_delete_due_at=7d, chan email; tao record_document.', 'L', F.service),
    dfNode('schema4', 'validateCanonicalLedgerRecord', 'filter', 's0', 'restricted', 'Ep schema 4 keys (schemaVersion,eventId,leadId,requestedAt) <=1024B; trigger DB chan PII.', 'L', F.ledger),
    dfNode('hmac-exp', 'exportDeletionLedgers (HMAC-SHA256)', 'transform', 's1', 'confidential', 'Ghi R2/store + SHA-256 readback + recovery_catalog_checkpoints (append-only trigger).', 'L', F.ledger),
    dfNode('anchor', 'External Anti-Rollback Trust Anchor', 'store', 's1', 'restricted', 'CAS epoch checkpoint ben ngoai D1 chong rollback snapshot backup.', 'P', F.ledger),
    dfNode('harddel', 'hardDelete Live Lead & Job PII', 'sink', 's1', 'restricted', 'Xoa leads, snapshots & payload_document chua PII <=7 ngay.', 'L', F.service),
    dfNode('backup14', 'captureBackupSet / expireBackupSet (14d)', 'governance', 's2', 'internal', 'Pin asset 14 ngay; giu pin neu store.head timeout/UNKNOWN truoc khi xoa.', 'L', F.ledger),
    dfNode('barrier', 'verifyAndReplayRestore (Barrier Guard)', 'governance', 's2', 'restricted', 'Block public/admin -> check anchor epoch -> fail closed LEDGER_INCOMPLETE neu thieu event.', 'L', F.ledger),
    dfNode('replay', 'Crash-Safe Replay & Session Revoke', 'transform', 's3', 'confidential', 'Replay deletion len DB restore, xoa PII canary, thu hoi all sessions, nap quotaFeed doc lap.', 'L', F.ledger),
    dfNode('purge30', 'purgeExpiredLedgerRecords & Retire Key', 'consumer', 's3', 'internal', 'Chi purge ledger >=30d sau khi pre-deletion backup DELETED; chi retire key khi 0 chu ky tham chieu.', 'L', F.ledger)
  ],
  flows: [
    dfFlow('tombstone', 'schema4', '4-key check'),
    dfFlow('schema4', 'hmac-exp', 'canonical JSON'),
    dfFlow('hmac-exp', 'anchor', 'CAS rolling SHA-256'),
    dfFlow('hmac-exp', 'harddel', 'phase=LEDGERED'),
    dfFlow('harddel', 'backup14', 'pre-delete backup pin'),
    dfFlow('anchor', 'barrier', 'verify epoch & chain'),
    dfFlow('backup14', 'barrier', 'snapshot restored'),
    dfFlow('barrier', 'replay', 'verified chain'),
    dfFlow('replay', 'purge30', 'barrier=READY')
  ]
}, '07 · Deletion Ledger, Anti-Rollback Anchor & Restore Barrier', 'INT-ST4, INT-CO2, INT-CO3: Chuoi bam khong PII, Trust Anchor chong rollback va thu hoi session khi restore', [
  view('export', 'Sign & Hard Delete', 'Loaibo PII trong <=7 ngay sau khi ledger export + anchor epoch xac nhan.', ['tombstone', 'schema4', 'hmac-exp', 'anchor', 'harddel']),
  view('recovery', 'Restore Replay & Key Lifecycle', 'Fail-closed khi thieu ledger/rollback anchor, 14d backup & 30d purge gates.', ['backup14', 'barrier', 'replay', 'purge30'])
]);

// 8. D1 / SQLite Schema & Migrations M-001..M-003 (architecture)
current = '08-d1-sqlite-schema-migrations-m001-m003';
writeIR(current, 'architecture', {
  components: [
    comp('canon-sql', 'schema.sqlite.sql (Canonical MVP)', 'database', 0, 'leads, projects, project_media, media_assets, sessions, rate_limit_windows, transaction_assertions.', 'L', F.schema),
    comp('splitter', 'sql-splitter.mjs', 'backend', 0, 'Pure Web-API SQLite statement parser giu nguyen trigger BEGIN...END cho Miniflare D1.', 'L', F.sqlSplitter),
    comp('m001', 'M-next-readiness-001.sql', 'database', 1, 'asset_generations, asset_objects (immutable trigger), pins, quotas, provider_intents, ledger_exports.', 'L', F.m001),
    comp('m002', 'M-next-readiness-002-approved-profile.sql', 'database', 2, 'Khoa APPROVED_DESIGN_PROFILE (production_enabled=0) theo TD-05 & P01..P12.', 'L', F.m002),
    comp('m003', 'M-next-readiness-003-full-readiness.sql', 'database', 3, 'readiness_migration_checksums, cutover_gates, key_versions, signatures, recovery_checkpoints (append-only), restore_barriers, backup_objects.', 'L', F.m003),
    comp('chk-ver', 'verifyAndRecordMigrations', 'auth', 4, 'Tinh SHA-256 SQL; chan ngay 503 MIGRATION_CHECKSUM_MISMATCH neu file bi sua.', 'L', F.backfill),
    comp('rt-gate', 'assertReady / assertFullReady', 'auth', 4, 'Runtime yeu cau du 3 migration markers truoc khi mo production/orchestrator.', 'L', F.integration),
    comp('d1-exec', 'Node SQLite / Workers Miniflare D1', 'storage', 5, 'Ca hai runtime deu ap dung va kiem chung thanh cong chuoi schema + M-001..M-003.', 'L', F.completeTest)
  ],
  boundaries: [
    { id: 'migration-chain', label: 'Immutable Additive Migration Chain (M-001 & M-002 frozen)', role: 'trust-boundary', components: ['canon-sql', 'm001', 'm002', 'm003'] }
  ],
  connections: [
    conn('canon-sql', 'm001', 'additive FK tables'),
    conn('m001', 'm002', 'profile seed'),
    conn('m002', 'm003', 'full readiness tables + triggers'),
    conn('splitter', 'm003', 'split BEGIN..END'),
    conn('m001', 'chk-ver', 'SHA-256 record'),
    conn('m003', 'chk-ver', 'SHA-256 verify'),
    conn('chk-ver', 'rt-gate', '3 markers OK'),
    conn('rt-gate', 'd1-exec', 'parity Node & D1')
  ]
}, '08 · Schema & Additive Migrations (M-001..M-003)', 'M-001 va M-002 giu nguyen hash; M-003 bo sung 7 bang + append-only triggers kem kiem tra SHA-256');

// 9. Populated-DB Backfill & Cutover Gate Lifecycle (lifecycle)
current = '09-populated-db-backfill-cutover-gate';
writeIR(current, 'lifecycle', {
  lanes: [
    lcLane('pre', 'Cutover Gate & Handler Compat'),
    lcLane('bf', 'Keyset Paginated Backfill')
  ],
  states: [
    lcState('locked', 'LOCKED (Initial / Pre-Backfill)', 'pre', 'initial', 'GC bi chan 503 GC_CUTOVER_LOCKED; handlerVersion < min_ver bi chan 409 MIXED_VERSION_FORBIDDEN.', 'L', F.backfill),
    lcState('media-bf', 'BACKFILLING: Media Keyset Scan', 'bf', 'active', 'runPopulatedDbBackfillPage quet media_assets theo cursor id > lastMediaId -> tao asset_generations & objects.', 'L', F.backfill),
    lcState('import-bf', 'BACKFILLING: Import Work-Pin Scan', 'bf', 'waiting', 'Chi chay khi remainingMedia == 0! Quet import_rows tao IMPORT asset_work_pins chong skip theo thu tu UUID.', 'L', F.backfill),
    lcState('ready', 'READY (GC_CUTOVER Open)', 'pre', 'terminal-success', 'remainingMedia == 0 & importRows < pageSize -> verified_at set; cho phep Orchestrator chay GC v2.', 'L', F.backfill),
    lcState('mixed-err', '409 MIXED_VERSION_FORBIDDEN', 'pre', 'failure-fatal', 'Legacy handler v1 bi cam ghi/GC khi cutover gate yeu cau min_handler_version=2.', 'L', F.backfill)
  ],
  transitions: [
    lcTrans('locked', 'media-bf', 'runPopulatedDbBackfillPage', 'normal'),
    lcTrans('media-bf', 'media-bf', 'remainingMedia > 0 (next keyset page)', 'retry'),
    lcTrans('media-bf', 'import-bf', 'remainingMedia == 0', 'normal'),
    lcTrans('import-bf', 'import-bf', 'importRows == pageSize', 'retry'),
    lcTrans('import-bf', 'ready', 'importRows < pageSize & 0 remaining', 'normal'),
    lcTrans('locked', 'mixed-err', 'handlerVersion < min_handler_version', 'fail'),
    lcTrans('ready', 'mixed-err', 'v1 handler tries GC', 'fail')
  ]
}, '09 · Populated-DB Backfill & GC Cutover Lifecycle', 'INT-ST3 (KGX-DI04): Backfill xong toan bo media_assets roi moi quet import_rows (da va race theo UUID order) va khoa mixed-version');

// 10. Release Waves W1-W4 Verification Gate (workflow)
current = '10-release-waves-w1-w4-verification-gate';
writeIR(current, 'workflow', {
  lanes: [
    lane('w1w2', 'W1 & W2 Local Multi-Runtime (DONE)', 'worker'),
    lane('w3', 'W3 Cloud Staging & Bindings (BLOCKED_ENV)', 'orchestrator'),
    lane('w4', 'W4 Disaster Drill & Owner Sign-Off (NO-GO)', 'approver')
  ],
  steps: [
    step('w1', 'W1: Deterministic Core & Policy Suites', 'w1w2', 'start', 'entrypoint, wave1 (Node+Bun+Workers), policy, scenario, auth & auth-worker regressions PASS.', 'L', F.auditRun),
    step('w2', 'W2: Readiness + SCEN-01..11 (9/9 Suites)', 'w1w2', 'action', 'readiness-complete-test (22/22) + w3-w4-adapter-scenario-test (11/11), 9/9 suites PASS, NOT_IMPLEMENTED=0.', 'L', F.scenTest),
    step('reconcile', '48-Case Audit & 46-Oracle Reconciled', 'w1w2', 'action', 'Tat ca 11 item NOT_IMPLEMENTED chuyen sang PASS_LOCAL; giu trung thuc 4 BLOCKED_ENVIRONMENT + 1 PARTIAL.', 'L', F.completeChecks),
    step('w3-cpu', 'W3/W4 Free Staging GATE-1..7 + EN02', 'w3', 'decision', 'GATE-1..7 PASS (cleanup VERIFIED); warm burst 0.756ms, mixed/full-session P99 23.492-48.132ms (>10ms Free -> KGX-EN02 open).', 'G', F.stagingGate),
    step('w3-bindings', 'W3: Live Access, R2, Images & Resend', 'w3', 'subprocess', 'BLOCKED_EXTERNAL_PREREQUISITE: R2 (403/10042), Images (403), Access (appsCount=0), Resend (MISSING_ENV_SECRET).', 'G', F.cloudAdapters),
    step('w4-dr', 'W4: D1+KV Staging Drill & R2 DR Pending', 'w4', 'decision', 'Live D1+KV restore drill PASS (GATE-5); full D1+R2 14d DR & Paid Workers load test cho Owner bat external bindings.', 'G', F.goNoGo),
    step('nogo', 'Current Verdict: PRODUCTION NO-GO', 'w4', 'terminal-failure', 'productionEnabled=false; khong tu dong GO neu thieu bang chung cloud W3/W4 va duyet cua Owner.', 'G', F.profile)
  ],
  transitions: [
    trans('w1', 'w2', '7/7 -> 8/8 suites', 'normal'),
    trans('w2', 'reconcile', '0 unimplemented items', 'branch-true'),
    trans('reconcile', 'w3-cpu', 'pending cloud deploy'),
    trans('w3-cpu', 'w3-bindings', 'CPU <=10ms & latency OK', 'branch-true'),
    trans('w3-bindings', 'w4-dr', 'adapters verified', 'branch-true'),
    trans('reconcile', 'nogo', 'missing cloud creds/env', 'exception'),
    trans('w3-cpu', 'nogo', 'W3 blocked / fail', 'branch-false'),
    trans('w4-dr', 'nogo', 'pending owner approval', 'branch-false')
  ]
}, '10 · Release Waves W1–W4 & Production NO-GO Boundary', 'W1 & W2 local 9/9 PASS; Free-tier Staging GATE-1..7 PASS (cleanup VERIFIED); giu Production NO-GO vi external bindings & KGX-EN02');

fs.writeFileSync(
  path.join(here, 'grounding.json'),
  JSON.stringify(
    {
      decision: F.p01p12,
      tddDecision: 'docs/decisions/2026-11-15-tdd-auth-providers-slo.md',
      architecture: F.arch,
      nodes: grounding
    },
    null,
    2
  ) + '\n'
);

console.log(`Authored 10 typed IR diagrams into ${irDir} with ${grounding.length} grounded entities`);
