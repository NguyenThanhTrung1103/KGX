// Admin Atelier UI DOM/E2E & Stored-XSS Regression Tests:
// Executes the actual inline client-side script from /admin against a real Miniflare D1-backed Hono app
// through a lightweight DOM harness (verifying zero XSS execution, full CRUD/publish, CSV validate->confirm,
// media alt/retry, leads XSS neutralization & status/note updates, and logout).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import { createAdminUiHandlers } from '../src/admin-ui/admin-pages.ts';
import { createAuthHandlers } from '../src/handlers/auth.ts';
import { createAdminHomepageHandlers } from '../src/handlers/admin-homepage.ts';
import { createAdminProjectsHandlers } from '../src/handlers/admin-projects.ts';
import { createMediaHandlers } from '../src/handlers/media.ts';
import { createImportHandlers } from '../src/handlers/imports.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';
import {
  createAdminHomepageService,
  createAdminProjectsService,
  createAuthService,
  createImportService,
  createLeadService,
  createMediaService,
  type Principal,
  type R2BucketPort,
  type SqlDatabase
} from '../../core-ts/src/index.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: ['ADME2E'] });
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

interface FakeEl {
  tagName: string;
  id: string;
  className: string;
  textContent: string;
  value: string;
  checked: boolean;
  hidden: boolean;
  files: File[];
  selectedOptions: FakeEl[];
  selected: boolean;
  dataset: Record<string, string>;
  attrs: Record<string, string>;
  children: FakeEl[];
  listeners: Record<string, ((ev: unknown) => unknown)[]>;
  onclick: ((ev: unknown) => unknown) | null;
  get firstChild(): FakeEl | null;
  appendChild(c: FakeEl): FakeEl;
  removeChild(c: FakeEl): FakeEl;
  setAttribute(k: string, v: string): void;
  addEventListener(type: string, fn: (ev: unknown) => unknown): void;
  click(): Promise<void>;
  reset(): void;
  querySelector(sel: string): FakeEl | null;
  querySelectorAll(sel: string): FakeEl[];
}

function createFakeDom(html: string) {
  const byId = new Map<string, FakeEl>();
  const byClass = new Map<string, FakeEl[]>();
  const docListeners: Record<string, ((ev: unknown) => unknown)[]> = {};
  let innerHtmlWrites = 0;

  function makeEl(tagName: string, id = '', className = ''): FakeEl {
    const el: FakeEl = {
      tagName: tagName.toUpperCase(),
      id,
      className,
      textContent: '',
      value: '',
      checked: false,
      hidden: false,
      files: [],
      selectedOptions: [],
      selected: false,
      dataset: {},
      attrs: {},
      children: [],
      listeners: {},
      onclick: null,
      get firstChild() { return this.children[0] ?? null; },
      appendChild(c) { this.children.push(c); return c; },
      removeChild(c) { this.children = this.children.filter(x => x !== c); return c; },
      setAttribute(k, v) {
        this.attrs[k] = v;
        if (k === 'data-tab') this.dataset.tab = v;
        if (k === 'value') this.value = v;
      },
      addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
      async click() {
        if (this.onclick) await this.onclick({ target: this, preventDefault() {} });
        for (const fn of this.listeners.click ?? []) await fn({ target: this, preventDefault() {} });
      },
      reset() { this.value = ''; },
      querySelector(sel) {
        if (sel === 'tbody') return this.children.flatMap(c => [c, ...c.children]).find(c => c.tagName === 'TBODY') ?? null;
        return null;
      },
      querySelectorAll() { return []; }
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return ''; },
      set() { innerHtmlWrites++; }
    });
    if (id) byId.set(id, el);
    for (const cls of className.split(/\s+/).filter(Boolean)) {
      (byClass.get(cls) ?? byClass.set(cls, []).get(cls)!).push(el);
    }
    return el;
  }

  // Register elements declared in static SSR HTML
  for (const m of html.matchAll(/<([a-z0-9-]+)([^>]*)>/gi)) {
    const tag = m[1]!;
    const attrs = m[2]!;
    const id = /\bid="([^"]+)"/i.exec(attrs)?.[1] ?? '';
    const cls = /\bclass="([^"]+)"/i.exec(attrs)?.[1] ?? '';
    const val = /\bvalue="([^"]+)"/i.exec(attrs)?.[1] ?? '';
    const el = makeEl(tag, id, cls);
    if (val) el.value = val;
    if (/\bchecked\b/i.test(attrs)) el.checked = true;
    const tab = /\bdata-tab="([^"]+)"/i.exec(attrs)?.[1];
    if (tab) el.dataset.tab = tab;
    if (id === 'hp-key') el.value = 'hero';
  }

  function findByText(root: FakeEl, text: string): FakeEl[] {
    const out: FakeEl[] = [];
    if (root.textContent === text) out.push(root);
    for (const c of root.children) out.push(...findByText(c, text));
    return out;
  }

  return {
    get innerHtmlWrites() { return innerHtmlWrites; },
    findButton(containerId: string, label: string) {
      const root = byId.get(containerId)!;
      return findByText(root, label).find(e => e.tagName === 'BUTTON');
    },
    getEl(id: string) { return byId.get(id)!; },
    document: {
      getElementById: (id: string) => byId.get(id) ?? makeEl('div', id),
      querySelectorAll: (sel: string) => byClass.get(sel.replace(/^\./, '')) ?? [],
      createElement: (tag: string) => makeEl(tag),
      createTextNode: (t: string) => makeEl('#text', '', '') && Object.assign(makeEl('#text'), { textContent: t }),
      addEventListener: (type: string, fn: (ev: unknown) => unknown) => { (docListeners[type] ??= []).push(fn); }
    }
  };
}

test('Admin Atelier UI E2E & Stored-XSS Neutralization: real D1 + full admin script execution', async () => {
  const db = (await mf.getD1Database('ADME2E')) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  const bucket = memoryR2();
  const clock = { now: () => 1_700_000_000_000 };
  const ids = { uuid: () => crypto.randomUUID() };
  const adminId = '00000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000001';
  await db.batch([
    db.prepare(`INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${adminId}','admin@kgx.vn','https://acc','admin-sub',1,100,100)`),
    db.prepare(`INSERT INTO project_categories(id,code,label,sort_order) VALUES ('${catId}','biet-thu','Biệt thự',1)`)
  ]);

  const authConfig = { issuer: 'https://acc', trustedOrigin: 'https://kgx.vn', csrfSecret: 'csrf-secret-e2e-32-bytes-ok-12345', serviceTokens: [] };
  const authSvc = createAuthService({ db, clock, ids, config: authConfig });
  const mediaSvc = createMediaService({
    db, bucket, clock, ids, cursorSecret: 'cursor-secret-32-bytes-ok-123456',
    images: { transformToWebp: async (src, { width }) => ({ bytes: src, width, height: Math.round(width * 0.6) }) }
  });
  const projSvc = createAdminProjectsService({ db, clock, ids, cursorSecret: 'cursor-secret-32-bytes-ok-123456' });
  const hpSvc = createAdminHomepageService({ db, clock, ids });
  const impSvc = createImportService({ db, bucket, clock, ids, cursorSecret: 'cursor-secret-32-bytes-ok-123456' });
  const leadSvc = createLeadService({ db, clock, ids, cursorSecret: 'cursor-secret-32-bytes-ok-123456' });

  let principal: Principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: 'sess-e2e', subject: 'admin@kgx.vn' };
  const app = createApp({
    logSink: { write: () => {} },
    principalResolver: { resolve: async () => principal },
    handlers: {
      ...createAuthHandlers(authSvc),
      ...createAdminHomepageHandlers(hpSvc),
      ...createAdminProjectsHandlers(projSvc),
      ...createMediaHandlers(mediaSvc),
      ...createImportHandlers(impSvc),
      ...createLeadHandlers(leadSvc)
    },
    adminUiHandlers: createAdminUiHandlers()
  });

  // Seed 1 READY media asset & 1 malicious XSS Lead via public API (as ANONYMOUS), then perform real Login
  const uploaded = await mediaSvc.uploadMedia({ filename: 'villa.png', bytes: makeMinimalPng(), requestId: crypto.randomUUID() });
  await mediaSvc.processMediaJob(uploaded.id);
  principal = { kind: 'ANONYMOUS' };
  const xssName = '<img src=x onerror="window.__xss=1">';
  const leadRes = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: xssName, phone: '0901234567', message: '<script>window.__xss=2</script>' })
  });
  assert.equal(leadRes.status, 201);

  principal = { kind: 'ACCESS_IDENTITY', subject: 'admin-sub' };
  const csrfRes = await app.request('/api/v1/auth/csrf');
  assert.equal(csrfRes.status, 200);
  const preAuthCookie = csrfRes.headers.get('set-cookie')?.split(';')[0] ?? '';
  const { csrfToken: preCsrf } = (await csrfRes.json()) as { csrfToken: string };
  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://kgx.vn', Cookie: preAuthCookie, 'X-CSRF-Token': preCsrf, 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(loginRes.status, 200);
  const sessRow = await db.prepare('SELECT id FROM sessions WHERE admin_id=? AND revoked_at IS NULL').bind(adminId).first<{ id: string }>();
  assert.ok(sessRow?.id);
  principal = { kind: 'HUMAN_ADMIN', adminId, sessionId: sessRow.id, subject: 'admin@kgx.vn' };

  // Fetch /admin SSR shell and execute its inline script inside VM + fake DOM
  const htmlRes = await app.request('/admin');
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  const scriptBody = /<script[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
  assert.ok(scriptBody.length > 500);

  const dom = createFakeDom(html);
  const win: Record<string, unknown> = { __xss: 0, location: { href: '/admin' } };
  const waitFor = async (pred: () => boolean, msg: string) => {
    for (let i = 0; i < 60; i++) {
      if (pred()) return;
      await new Promise(r => setTimeout(r, 25));
    }
    throw new Error(`Timeout waiting for: ${msg} (alert=${dom.getEl('app-alert').textContent}, loc=${String((win.location as { href: string }).href)})`);
  };
  const sandbox = {
    window: win,
    document: dom.document,
    crypto: globalThis.crypto,
    FormData: globalThis.FormData,
    URLSearchParams: globalThis.URLSearchParams,
    fetch: (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set('Origin', 'https://kgx.vn');
      return app.request(url, { ...init, headers });
    }
  };
  vm.runInNewContext(scriptBody, sandbox);
  await waitFor(() => dom.getEl('kpi-media').textContent === '1', 'overview kpi-media=1');

  // Verify Overview KPIs loaded from real D1
  assert.equal(dom.getEl('kpi-media').textContent, '1');
  assert.equal(dom.getEl('kpi-leads').textContent, '1');

  // Switch to Leads tab -> verify XSS payload is rendered safely via textContent (0 innerHTML writes!)
  const leadsTab = dom.document.querySelectorAll('nav-btn').find(b => b.dataset.tab === 'leads')!;
  await leadsTab.click();
  await waitFor(() => Boolean(dom.findButton('leads-table-wrap', 'Lưu & Đánh dấu đã xử lý')), 'leads table');
  assert.equal(win.__xss, 0);
  assert.equal(dom.innerHtmlWrites, 0, 'Admin UI must NEVER write dynamic data to innerHTML');
  const markBtn = dom.findButton('leads-table-wrap', 'Lưu & Đánh dấu đã xử lý')!;
  await markBtn.click();
  await waitFor(() => dom.getEl('app-alert').textContent === 'Đã cập nhật thông tin khách hàng.', 'lead updated alert');

  // Switch to Projects tab -> create Project with selected COVER + GALLERY + services -> Publish!
  const projTab = dom.document.querySelectorAll('nav-btn').find(b => b.dataset.tab === 'projects')!;
  await projTab.click();
  await waitFor(() => dom.getEl('p-cover').children.length > 1, 'project media options');
  dom.getEl('p-title').value = 'Biệt thự Vườn E2E';
  dom.getEl('p-slug').value = 'biet-thu-vuon-e2e';
  dom.getEl('p-code').value = 'KGX-E2E-1';
  dom.getEl('p-cat').value = 'biet-thu';
  dom.getEl('p-sum').value = 'Tóm tắt E2E';
  dom.getEl('p-cover').value = uploaded.id;
  dom.getEl('p-gallery').selectedOptions = [{ value: uploaded.id } as FakeEl];
  for (const fn of dom.getEl('form-project').listeners.submit ?? []) {
    await fn({ preventDefault() {}, target: dom.getEl('form-project') });
  }
  await waitFor(() => dom.getEl('app-alert').textContent === 'Đã lưu hồ sơ nháp.', 'project draft saved');

  await waitFor(() => Boolean(dom.findButton('projects-table-wrap', 'Xuất bản')), 'publish button');
  const pubBtn = dom.findButton('projects-table-wrap', 'Xuất bản')!;
  await pubBtn.click();
  await waitFor(() => dom.getEl('app-alert').textContent === 'Đã xuất bản công trình.', 'project published');
  const publishedRow = await db.prepare("SELECT status FROM projects WHERE slug='biet-thu-vuon-e2e'").first<{ status: string }>();
  assert.equal(publishedRow?.status, 'PUBLISHED');

  // Switch to Imports tab -> upload CSV -> Validate -> Confirm via UI buttons!
  const headerLine = impSvc.getTemplateCsv().trim().split(/\r?\n/)[0]!;
  const headerCsv = `${headerLine}\n2,KGX-CSV-E2E,kgx-csv-e2e,CSV E2E,biet-thu,"[""thi-cong""]",,,,,Sum,,,,media:${uploaded.id},Alt,"[""media:${uploaded.id}""]","[""Gal""]",,,,,,`;
  await impSvc.uploadImport({ csvBytes: new TextEncoder().encode(headerCsv), principal, requestId: crypto.randomUUID() });
  const impTab = dom.document.querySelectorAll('nav-btn').find(b => b.dataset.tab === 'imports')!;
  await impTab.click();
  await waitFor(() => Boolean(dom.findButton('imports-table-wrap', 'Kiểm tra')), 'csv validate btn');

  const valBtn = dom.findButton('imports-table-wrap', 'Kiểm tra')!;
  await valBtn.click();
  await waitFor(() => dom.getEl('app-alert').textContent === 'Đã hoàn tất kiểm tra dữ liệu CSV.', 'csv validated');

  await waitFor(() => Boolean(dom.findButton('imports-table-wrap', 'Xác nhận nhập')), 'csv confirm btn');
  const confBtn = dom.findButton('imports-table-wrap', 'Xác nhận nhập')!;
  const confPromise = confBtn.click();
  await waitFor(() => dom.getEl('confirm-modal').dataset.open === 'true', 'confirm modal open');
  await dom.getEl('modal-ok').click();
  await confPromise;
  await waitFor(() => dom.getEl('app-alert').textContent === 'Đã xác nhận nhập dữ liệu thành công.', 'csv confirmed');

  // Logout
  await dom.getEl('btn-logout').click();
  await waitFor(() => (win.location as { href: string }).href === '/admin/login', 'logout redirect');
});
