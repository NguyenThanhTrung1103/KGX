// PHASE 3 Real Browser E2E Test (Headless Chromium via Chrome DevTools Protocol + Live HTTP Server + Miniflare D1).
// Skips cleanly only if Chromium executable is absent on the host; runs real browser rendering, DOM, CSS, cookies,
// console/pageerror checks, Stored-XSS neutralization, desktop+mobile viewports, and full Admin Atelier workflows.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import { createAdminUiHandlers } from '../src/admin-ui/admin-pages.ts';
import { createAuthHandlers } from '../src/handlers/auth.ts';
import { createAdminHomepageHandlers } from '../src/handlers/admin-homepage.ts';
import { createAdminProjectsHandlers } from '../src/handlers/admin-projects.ts';
import { createMediaHandlers } from '../src/handlers/media.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';
import { createPublicHandlers } from '../src/handlers/public.ts';
import { createSeoHandlers, createSsrHandlers } from '../src/ssr/public-pages.ts';
import {
  createAdminHomepageService,
  createAdminProjectsService,
  createAuthService,
  createImportService,
  createLeadService,
  createMediaService,
  createPublicReadService,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');

function findChromium(): string | null {
  const localAppData = process.env.LOCALAPPDATA ?? '';
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    path.join(localAppData, 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find(p => p && fs.existsSync(p)) ?? null;
}

const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: ['BRWE2E'] });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const line of sql.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('--')) continue;
    cur += (cur ? '\n' : '') + line;
    if (t.endsWith(';')) { out.push(cur.replace(/;\s*$/, '')); cur = ''; }
  }
  return out;
}

function memoryR2(): R2BucketPort {
  const store = new Map<string, Uint8Array>();
  return {
    async put(k, v) { store.set(k, v instanceof Uint8Array ? v : new Uint8Array(v)); },
    async get(k) {
      const b = store.get(k);
      return b ? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } : null;
    },
    async delete(keys) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); }
  };
}

function makeMinimalPng(): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, 13);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4);
  dv.setUint32(8, 1200);
  dv.setUint32(12, 800);
  ihdr[16] = 8; ihdr[17] = 2;
  return new Uint8Array([...sig, ...ihdr, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
}

class CdpClient {
  private ws: WebSocket;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  public consoleErrors: string[] = [];
  public exceptions: string[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string }; method?: string; params?: Record<string, unknown> };
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(JSON.stringify(msg.params));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        this.consoleErrors.push(JSON.stringify(msg.params.args));
      }
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((res, rej) => {
      ws.addEventListener('open', () => res(), { once: true });
      ws.addEventListener('error', () => rej(new Error('CDP WS open failed')), { once: true });
    });
    const c = new CdpClient(ws);
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    return c;
  }

  send(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval<T>(expression: string): Promise<T> {
    const res = (await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })) as {
      result?: { value?: T };
      exceptionDetails?: { text: string; exception?: { description?: string } };
    };
    if (res.exceptionDetails) {
      throw new Error(`Browser eval failed: ${res.exceptionDetails.exception?.description ?? res.exceptionDetails.text}`);
    }
    return res.result?.value as T;
  }

  async waitFor<T>(expr: string, pred: (v: T) => boolean, label: string): Promise<T> {
    let last: unknown;
    for (let i = 0; i < 80; i++) {
      last = await this.eval<T>(expr);
      if (pred(last as T)) return last as T;
      await new Promise(r => setTimeout(r, 50));
    }
    throw new Error(`Browser timeout waiting for: ${label} (last=${JSON.stringify(last)})`);
  }

  close() { this.ws.close(); }
}

test('Real Chromium Browser E2E: Public SSR (Desktop+Mobile), Admin Login, XSS Neutralization, Project CRUD/Publish/Unpublish, CSV Validate/Confirm, Leads & Logout', async t => {
  const chromePath = findChromium();
  if (!chromePath) {
    t.skip('Chromium binary not found on host');
    return;
  }

  const db = (await mf.getD1Database('BRWE2E')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const bucket = memoryR2();
  const clock = { now: () => Date.now() };
  const ids = { uuid: () => crypto.randomUUID() };
  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','admin@kgx.vn','https://acc','admin-sub',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  let serverPort = 0;
  const authSvc = () => createAuthService({
    db, clock, ids,
    config: { issuer: 'https://acc', trustedOrigin: `http://127.0.0.1:${serverPort}`, csrfSecret: 'browser-e2e-csrf-secret-32-bytes-ok', serviceTokens: [] }
  });
  const mediaSvc = createMediaService({
    db, bucket, clock, ids, cursorSecret: 'browser-e2e-cursor-secret-32bytes',
    images: { transformToWebp: async (src, { width }) => ({ bytes: src, width, height: Math.round(width * 0.6) }) }
  });
  const projSvc = createAdminProjectsService({ db, clock, ids, cursorSecret: 'browser-e2e-cursor-secret-32bytes' });
  const hpSvc = createAdminHomepageService({ db, clock, ids });
  const impSvc = createImportService({ db, bucket, clock, ids, cursorSecret: 'browser-e2e-cursor-secret-32bytes' });
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: 'browser-e2e-cursor-secret-32bytes' });
  const pubSvc = createPublicReadService({ db, cursorSecret: 'browser-e2e-cursor-secret-32bytes' });

  let currentPrincipal: Principal = { kind: 'ANONYMOUS' };
  const app = createApp({
    logSink: { write: () => {} },
    principalResolver: {
      resolve: async req => {
        const cookie = req.headers.get('cookie') ?? '';
        if (cookie.includes('kgx_sid=')) {
          const row = await db.prepare('SELECT id FROM sessions WHERE admin_id=? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1')
            .bind(adminId).first<{ id: string }>();
          if (row) return { kind: 'HUMAN_ADMIN', adminId, sessionId: row.id, subject: 'admin@kgx.vn' };
        }
        return currentPrincipal;
      }
    },
    handlers: {
      getCsrf: (c, n) => createAuthHandlers(authSvc()).getCsrf!(c, n),
      login: (c, n) => createAuthHandlers(authSvc()).login!(c, n),
      currentAdmin: (c, n) => createAuthHandlers(authSvc()).currentAdmin!(c, n),
      logout: (c, n) => createAuthHandlers(authSvc()).logout!(c, n),
      ...createPublicHandlers(pubSvc),
      ...createAdminHomepageHandlers(hpSvc),
      ...createAdminProjectsHandlers(projSvc),
      ...createMediaHandlers(mediaSvc),
      ...createImportHandlers(impSvc),
      ...createLeadHandlers(leadSvc)
    },
    ssrHandlers: createSsrHandlers(pubSvc),
    seoHandlers: createSeoHandlers(pubSvc),
    adminUiHandlers: createAdminUiHandlers()
  });

  // Seed 1 READY media asset, 1 project with rich body (to verify Edit preserves body!), 1 XSS Lead, and 1 CSV batch
  const uploaded = await mediaSvc.uploadMedia({ filename: 'villa-real.png', bytes: makeMinimalPng(), requestId: crypto.randomUUID() });
  await mediaSvc.processMediaJob(uploaded.id);
  await projSvc.createProject({
    content: {
      title: 'Biệt thự Gốc',
      slug: 'biet-thu-goc',
      projectCode: 'KGX-BRW-0',
      category: 'biet-thu',
      summary: 'Tóm tắt gốc',
      body: { schemaVersion: 1, blocks: [{ type: 'paragraph', text: 'Nội dung gốc cần bảo toàn' }] },
      media: [{ mediaId: uploaded.id, usage: 'COVER', sortOrder: 0, alt: 'Cover' }, { mediaId: uploaded.id, usage: 'GALLERY', sortOrder: 1, alt: 'Gal' }],
      services: ['thiet-ke-kien-truc']
    },
    idempotencyKey: crypto.randomUUID(),
    adminId,
    requestId: crypto.randomUUID()
  });
  await leadSvc.submitLead({
    input: { name: '<img src=x onerror="window.__xss=1">', phone: '0901234567', message: '<script>window.__xss=2</script>' },
    idempotencyKey: crypto.randomUUID(),
    requestId: crypto.randomUUID()
  });
  const headerLine = impSvc.getTemplateCsv().trim().split(/\r?\n/)[0]!;
  await impSvc.uploadImport({
    csvBytes: new TextEncoder().encode(`${headerLine}\n2,KGX-BRW-CSV,kgx-brw-csv,CSV Browser,biet-thu,"[""thi-cong""]",,,,,Sum,,,,media:${uploaded.id},Alt,"[""media:${uploaded.id}""]","[""Gal""]",,,,,,`),
    principal: { kind: 'HUMAN_ADMIN', adminId, sessionId: 's', subject: 'a' },
    requestId: crypto.randomUUID()
  });

  // Start real HTTP server
  const server = http.createServer(async (req, res) => {
    const url = `http://127.0.0.1:${serverPort}${req.url ?? '/'}`;
    const chunks: Buffer[] = [];
    for await (const ch of req) chunks.push(ch as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await app.fetch(new Request(url, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      ...(body && req.method !== 'GET' && req.method !== 'HEAD' ? { body } : {})
    }));
    res.statusCode = response.status;
    const setCookies = response.headers.getSetCookie?.() ?? [];
    response.headers.forEach((v, k) => {
      if (k.toLowerCase() !== 'set-cookie') res.setHeader(k, v);
    });
    if (setCookies.length) {
      // Allow plain HTTP localhost cookies in headless browser test
      res.setHeader('set-cookie', setCookies.map(c => c.replace(/;\s*Secure/gi, '')));
    }
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  serverPort = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${serverPort}`;

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kgx-chrome-'));
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let cdp: CdpClient | null = null;
  try {
    const devToolsPort = await new Promise<number>((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => {
        chrome.off('exit', onExit);
        reject(new Error(`DevTools port timeout: ${buf}`));
      }, 30_000);
      const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited before DevTools ready (code=${code}, signal=${signal}): ${buf}`));
      };
      chrome.once('exit', onExit);
      chrome.stderr.on('data', chunk => {
        buf += chunk.toString();
        const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(buf);
        if (m) { clearTimeout(timer); chrome.off('exit', onExit); resolve(Number(m[1])); }
      });
    });

    const targets = (await (await fetch(`http://127.0.0.1:${devToolsPort}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    const pageTarget = targets.find(t => t.type === 'page') ?? targets[0]!;
    cdp = await CdpClient.connect(pageTarget.webSocketDebuggerUrl);

    // 1. Public SSR check (Desktop 1440px + Mobile 390px)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const route of ['/', '/gioi-thieu', '/dich-vu', '/lien-he']) {
      await cdp.send('Page.navigate', { url: `${baseUrl}${route}` });
      await cdp.waitFor('document.readyState', s => s === 'complete', `load ${route}`);
      const ssrLayout: { font: string; overflow: boolean; h: number } = await cdp.eval<{ font: string; overflow: boolean; h: number }>(
        `({ font: getComputedStyle(document.body).fontFamily, overflow: document.documentElement.scrollWidth > window.innerWidth, h: document.querySelector('header')?.getBoundingClientRect().height ?? 0 })`
      );
      assert.ok(ssrLayout.font.includes('Be Vietnam Pro'), `${route} font must be Be Vietnam Pro`);
      assert.equal(ssrLayout.overflow, false, `${route} desktop overflow`);
      assert.equal(ssrLayout.h, 82, `${route} header height 82px`);
    }

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await cdp.waitFor('document.readyState', s => s === 'complete', 'mobile home');
    for (const width of [390, 375, 360, 320]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 2, mobile: true });
      assert.equal(await cdp.eval<number>('document.documentElement.scrollWidth'), width, 'mobile home overflow');
    }
    // A long menu must scroll inside the sticky header, even with a short fixture menu.
    assert.equal(await cdp.eval<boolean>(`(() => {
      const drawer = document.getElementById('kgxMobileDrawer');
      const links = drawer.querySelector('.mobile-drawer-links');
      while (links.childElementCount < 18) links.append(links.firstElementChild.cloneNode(true));
      document.getElementById('kgxMobileBtn').click();
      drawer.scrollTop = drawer.scrollHeight;
      return drawer.scrollTop > 0 && links.lastElementChild.getBoundingClientRect().bottom <= innerHeight;
    })()`), true, 'last mobile link reachable');
    await cdp.eval("document.getElementById('kgxMobileBtn').click()");

    // 2. Admin Login via real button click on /admin/login
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    currentPrincipal = { kind: 'ACCESS_IDENTITY', subject: 'admin-sub' };
    await cdp.send('Page.navigate', { url: `${baseUrl}/admin/login` });
    await cdp.waitFor('document.readyState', s => s === 'complete', 'login page complete');
    await cdp.waitFor('Boolean(document.getElementById("btn-login"))', Boolean, 'login button');
    await cdp.eval('document.getElementById("btn-login").click()');
    await cdp.waitFor<string>('location.pathname + "|" + (document.getElementById("login-msg")?.textContent || "")', v => v.startsWith('/admin|') && !v.startsWith('/admin/login'), 'redirect to /admin');
    await cdp.waitFor('document.getElementById("kpi-leads")?.textContent', t => t === '1', 'overview kpi-leads=1');

    // 3. Leads Tab: Stored-XSS check + status update
    await cdp.eval('document.querySelector("[data-tab=leads]").click()');
    await cdp.waitFor('document.getElementById("leads-table-wrap")?.textContent.includes("<img")', Boolean, 'XSS payload escaped as text');
    assert.equal(await cdp.eval<unknown>('window.__xss'), undefined, 'XSS payload must NOT execute in real Chromium');
    await cdp.eval('Array.from(document.querySelectorAll("#leads-table-wrap button")).find(b=>b.textContent.includes("Lưu")).click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã cập nhật thông tin khách hàng.', 'lead updated');

    // 4. Projects Tab: Edit existing project -> verify body preserved! -> Publish -> check /du-an/biet-thu-goc -> Unpublish
    await cdp.eval('document.querySelector("[data-tab=projects]").click()');
    await cdp.waitFor('Array.from(document.querySelectorAll("#projects-table-wrap button")).some(b=>b.textContent==="Sửa")', Boolean, 'edit button');
    await cdp.eval('Array.from(document.querySelectorAll("#projects-table-wrap button")).find(b=>b.textContent==="Sửa").click()');
    await cdp.waitFor('Boolean(document.getElementById("p-cover")?.value && document.getElementById("p-gallery")?.selectedOptions.length)', Boolean, 'cover & gallery preselected');
    await cdp.eval('document.getElementById("p-title").value = "Biệt thự Đã Sửa"');
    await cdp.eval('document.getElementById("p-submit-btn").click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã cập nhật hồ sơ công trình.', 'project edited');
    const editedProj = await projSvc.getProject((await db.prepare("SELECT id FROM projects WHERE slug='biet-thu-goc'").first<{ id: string }>())!.id);
    assert.deepEqual(editedProj.content.body, { schemaVersion: 1, blocks: [{ type: 'paragraph', text: 'Nội dung gốc cần bảo toàn' }] }, 'Edit must preserve existing body');

    await cdp.waitFor('document.getElementById("projects-table-wrap")?.textContent.includes("Biệt thự Đã Sửa")', Boolean, 'projects table refreshed after edit');
    await cdp.eval('Array.from(document.querySelectorAll("#projects-table-wrap button")).find(b=>b.textContent==="Xuất bản").click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã xuất bản công trình.', 'project published');
    const pubDetail = await fetch(`${baseUrl}/du-an/biet-thu-goc`);
    assert.equal(pubDetail.status, 200);
    assert.ok((await pubDetail.text()).includes('Biệt thự Đã Sửa'));

    await cdp.eval('Array.from(document.querySelectorAll("#projects-table-wrap button")).find(b=>b.textContent==="Gỡ xuất bản").click()');
    await cdp.waitFor('document.getElementById("confirm-modal")?.dataset.open', s => s === 'true', 'unpublish modal');
    await cdp.eval('document.getElementById("modal-ok").click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã gỡ xuất bản công trình.', 'project unpublished');

    // 5. CSV Imports Tab: Validate -> Confirm -> Logout
    await cdp.eval('document.querySelector("[data-tab=imports]").click()');
    await cdp.waitFor('Array.from(document.querySelectorAll("#imports-table-wrap button")).some(b=>b.textContent==="Kiểm tra")', Boolean, 'validate button');
    await cdp.eval('Array.from(document.querySelectorAll("#imports-table-wrap button")).find(b=>b.textContent==="Kiểm tra").click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã hoàn tất kiểm tra dữ liệu CSV.', 'csv validated');
    await cdp.waitFor('Array.from(document.querySelectorAll("#imports-table-wrap button")).some(b=>b.textContent==="Xác nhận nhập")', Boolean, 'confirm button');
    await cdp.eval('Array.from(document.querySelectorAll("#imports-table-wrap button")).find(b=>b.textContent==="Xác nhận nhập").click()');
    await cdp.waitFor('document.getElementById("confirm-modal")?.dataset.open', s => s === 'true', 'confirm modal');
    await cdp.eval('document.getElementById("modal-ok").click()');
    await cdp.waitFor('document.getElementById("app-alert")?.textContent', t => t === 'Đã xác nhận nhập dữ liệu thành công.', 'csv confirmed');

    currentPrincipal = { kind: 'ANONYMOUS' };
    await cdp.eval('document.getElementById("btn-logout").click()');
    await cdp.waitFor('location.pathname', p => p === '/admin/login', 'logout redirect');

    assert.deepEqual(cdp.exceptions, [], 'Zero uncaught browser exceptions');
    assert.deepEqual(cdp.consoleErrors, [], 'Zero browser console errors');
  } finally {
    cdp?.close();
    chrome.kill('SIGKILL');
    await new Promise(r => server.close(r));
    await new Promise(r => setTimeout(r, 300));
    try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
  }
});
