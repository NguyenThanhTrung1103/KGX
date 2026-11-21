// Phase 1 Admin Atelier UI (/admin, /admin/login) — strictly follows DESIGN.md §1–7:
// - Single font: 'Be Vietnam Pro', 0px sharp geometry, Charcoal sidebar + Paper/Vellum workspace
// - Zero numeric prefixes, zero emojis, zero Khái toán (OD-01=C)
// - Plain Vietnamese UX copy (§7), focused 1-CTA confirmation modal, real API wiring with X-CSRF-Token.
import type { OperationHandler } from '../app.ts';

const ADMIN_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'";

const ADMIN_CSS = `
:root {
  --kgx-green: #236130;
  --kgx-green-deep: #15391D;
  --kgx-paper: #F4F1EA;
  --kgx-limestone: #EAE5DA;
  --kgx-vellum: #FAF8F3;
  --kgx-charcoal: #141815;
  --kgx-ink: #171715;
  --kgx-muted: #565249;
  --kgx-line: #D4CEC2;
  --kgx-line-strong: #171715;
  --kgx-dark-ink: #F4F1EA;
  --kgx-dark-muted: #B6B1A5;
  --kgx-dark-accent: #9CC0A4;
  --status-success: #236130;
  --status-success-bg: #E7F0E9;
  --status-warn: #875912;
  --status-warn-bg: #F6EFE0;
  --status-danger: #8E251F;
  --status-danger-bg: #F9E9E8;
  --font-sans: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --radius-admin: 0px;
}
*, *::before, *::after { box-sizing: border-box; border-radius: var(--radius-admin); }
body { margin: 0; background: var(--kgx-paper); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 14.5px; line-height: 1.6; }
:focus-visible { outline: 2px solid var(--kgx-green); outline-offset: 2px; }
.admin-shell { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; }
.sidebar { background: var(--kgx-charcoal); color: var(--kgx-dark-ink); padding: 28px 20px; display: flex; flex-direction: column; gap: 8px; }
.sidebar-brand { font-size: 13px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: var(--kgx-dark-accent); padding-bottom: 18px; border-bottom: 1px solid rgba(244,241,234,0.14); margin-bottom: 12px; }
.nav-btn { background: transparent; border: 1px solid transparent; color: var(--kgx-dark-muted); text-align: left; padding: 10px 12px; font-family: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 10px; }
.nav-btn[aria-selected="true"], .nav-btn:hover { background: rgba(35,97,48,0.22); color: var(--kgx-dark-ink); border-color: rgba(156,192,164,0.35); }
.main-area { padding: 32px 40px; max-width: 1240px; }
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 1px solid var(--kgx-line); padding-bottom: 16px; margin-bottom: 24px; flex-wrap: wrap; }
.page-title { font-size: 26px; font-weight: 500; margin: 0; }
.kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 28px; }
.kpi-card { background: var(--kgx-vellum); border: 1px solid var(--kgx-line); padding: 18px 20px; }
.kpi-label { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--kgx-muted); }
.kpi-val { font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 6px; }
.panel { background: var(--kgx-vellum); border: 1px solid var(--kgx-line); padding: 24px; margin-bottom: 24px; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 8px 18px; font-family: inherit; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer; border: 1px solid var(--kgx-line-strong); background: transparent; color: var(--kgx-ink); }
.btn-primary { background: var(--kgx-green); border-color: var(--kgx-green); color: #FFFFFF; }
.btn-primary:hover { background: var(--kgx-green-deep); }
.btn-danger { border-color: var(--status-danger); color: var(--status-danger); }
.form-row { display: grid; gap: 12px; margin-bottom: 14px; }
label { font-size: 12.5px; font-weight: 600; color: var(--kgx-ink); }
input, select, textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--kgx-line); background: #FFFFFF; font-family: inherit; font-size: 14px; color: var(--kgx-ink); }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { text-align: left; padding: 12px 10px; border-bottom: 1px solid var(--kgx-line); vertical-align: top; }
th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--kgx-muted); }
.badge { display: inline-block; padding: 3px 8px; font-size: 11px; font-weight: 600; text-transform: uppercase; }
.badge-ok { background: var(--status-success-bg); color: var(--status-success); }
.badge-warn { background: var(--status-warn-bg); color: var(--status-warn); }
.badge-err { background: var(--status-danger-bg); color: var(--status-danger); }
.status-banner { padding: 12px 16px; border: 1px solid var(--kgx-line); margin-bottom: 16px; display: none; }
.status-banner[data-visible="true"] { display: block; }
.modal-backdrop { position: fixed; inset: 0; background: rgba(20,24,21,0.72); display: none; align-items: center; justify-content: center; z-index: 100; padding: 20px; }
.modal-backdrop[data-open="true"] { display: flex; }
.modal-box { background: var(--kgx-vellum); border: 1px solid var(--kgx-line-strong); max-width: 460px; width: 100%; padding: 24px; }
@media (max-width: 860px) { .admin-shell { grid-template-columns: 1fr; } .main-area { padding: 20px 16px; } }
`;

function renderLoginHtml(): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Đăng nhập Quản trị — Không Gian Xanh</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" />
  <style>${ADMIN_CSS}</style>
</head>
<body>
  <main style="max-width:460px;margin:80px auto;padding:0 18px;">
    <div class="panel">
      <p style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.14em;color:var(--kgx-green);margin:0 0 8px;">Studio Atelier</p>
      <h1 class="page-title" style="margin-bottom:12px;">Cổng Quản trị Không Gian Xanh</h1>
      <p style="color:var(--kgx-muted);margin-bottom:20px;">Xác thực qua Cloudflare Access để mở phiên làm việc an toàn.</p>
      <div id="login-msg" class="status-banner" role="alert"></div>
      <button id="btn-login" class="btn btn-primary" type="button" style="width:100%;">Tiếp tục vào Quản trị</button>
    </div>
  </main>
  <script>
    const msg = document.getElementById('login-msg');
    document.getElementById('btn-login').addEventListener('click', async () => {
      msg.dataset.visible = 'false';
      try {
        const cRes = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' });
        if (!cRes.ok) throw new Error('Chưa có chứng thực Cloudflare Access hợp lệ.');
        const { csrfToken } = await cRes.json();
        const lRes = await fetch('/api/v1/auth/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
          body: '{}'
        });
        if (!lRes.ok) throw new Error('Không thể khởi tạo phiên quản trị.');
        window.location.href = '/admin';
      } catch (e) {
        msg.textContent = e.message || 'Đăng nhập thất bại.';
        msg.className = 'status-banner badge-err';
        msg.dataset.visible = 'true';
      }
    });
  </script>
</body>
</html>`;
}

function renderAdminShellHtml(adminEmail: string): string {
  const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Admin Atelier — Không Gian Xanh</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" />
  <style>${ADMIN_CSS}</style>
</head>
<body>
  <div class="admin-shell">
    <aside class="sidebar" aria-label="Menu quản trị">
      <div class="sidebar-brand">Không Gian Xanh · Atelier</div>
      <button class="nav-btn" data-tab="overview" aria-selected="true" type="button">Tổng quan</button>
      <button class="nav-btn" data-tab="projects" aria-selected="false" type="button">Công trình</button>
      <button class="nav-btn" data-tab="homepage" aria-selected="false" type="button">Trang chủ</button>
      <button class="nav-btn" data-tab="media" aria-selected="false" type="button">Thư viện ảnh</button>
      <button class="nav-btn" data-tab="imports" aria-selected="false" type="button">Nhập dữ liệu</button>
      <button class="nav-btn" data-tab="leads" aria-selected="false" type="button">Khách hàng</button>
      <div style="margin-top:auto;padding-top:16px;border-top:1px solid rgba(244,241,234,0.14);font-size:12px;color:var(--kgx-dark-muted);">
        <div>${esc(adminEmail)}</div>
        <button id="btn-logout" class="btn" type="button" style="margin-top:10px;width:100%;color:var(--kgx-dark-ink);border-color:rgba(244,241,234,0.35);">Đăng xuất</button>
      </div>
    </aside>
    <main class="main-area">
      <div class="topbar">
        <h1 id="view-heading" class="page-title">Tổng quan</h1>
        <a class="btn" href="/" target="_blank" rel="noopener noreferrer">Xem trang công khai</a>
      </div>
      <div id="app-alert" class="status-banner" role="status" aria-live="polite"></div>

      <section id="tab-overview" class="tab-panel">
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Công trình</div><div id="kpi-projects" class="kpi-val">—</div></div>
          <div class="kpi-card"><div class="kpi-label">Thư viện ảnh</div><div id="kpi-media" class="kpi-val">—</div></div>
          <div class="kpi-card"><div class="kpi-label">Đợt nhập liệu</div><div id="kpi-imports" class="kpi-val">—</div></div>
          <div class="kpi-card"><div class="kpi-label">Yêu cầu tư vấn</div><div id="kpi-leads" class="kpi-val">—</div></div>
        </div>
      </section>

      <section id="tab-projects" class="tab-panel" hidden>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Tạo hồ sơ công trình nháp</h2>
          <form id="form-create-project">
            <div class="form-row"><label for="p-title">Tên công trình</label><input id="p-title" required /></div>
            <div class="form-row"><label for="p-slug">Đường dẫn tĩnh</label><input id="p-slug" required pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$" /></div>
            <div class="form-row"><label for="p-code">Mã hồ sơ</label><input id="p-code" required /></div>
            <div class="form-row"><label for="p-cat">Danh mục</label>
              <select id="p-cat"><option value="biet-thu">Biệt thự</option><option value="nha-pho">Nhà phố</option><option value="can-ho">Căn hộ</option><option value="penthouse">Penthouse</option><option value="thuong-mai">Thương mại</option></select>
            </div>
            <div class="form-row"><label for="p-sum">Tóm tắt</label><textarea id="p-sum" required rows="2"></textarea></div>
            <button class="btn btn-primary" type="submit">Lưu nháp</button>
          </form>
        </div>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Danh sách công trình</h2>
          <div id="projects-table-wrap">Đang tải...</div>
        </div>
      </section>

      <section id="tab-homepage" class="tab-panel" hidden>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Chỉnh sửa phần Trang chủ</h2>
          <div class="form-row">
            <label for="hp-key">Phân khu</label>
            <select id="hp-key"><option value="hero">Đầu trang (Hero)</option><option value="services">Dịch vụ</option><option value="about">Giới thiệu</option><option value="factory">Xưởng sản xuất</option><option value="contact">Liên hệ</option></select>
          </div>
          <div class="form-row"><label for="hp-title">Tiêu đề chính</label><input id="hp-title" /></div>
          <div class="form-row"><label for="hp-desc">Mô tả</label><textarea id="hp-desc" rows="3"></textarea></div>
          <button id="btn-save-hp" class="btn btn-primary" type="button">Cập nhật nội dung</button>
        </div>
      </section>

      <section id="tab-media" class="tab-panel" hidden>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Tải ảnh lên (tối đa 20 MB)</h2>
          <form id="form-upload-media">
            <div class="form-row"><label for="m-file">Chọn tệp JPEG / PNG / WebP</label><input id="m-file" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
            <button class="btn btn-primary" type="submit">Tải ảnh lên</button>
          </form>
        </div>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Danh sách ảnh</h2>
          <div id="media-table-wrap">Đang tải...</div>
        </div>
      </section>

      <section id="tab-imports" class="tab-panel" hidden>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Nhập danh sách công trình từ tệp CSV</h2>
          <p><a class="btn" href="/api/v1/admin/imports/template">Tải tệp mẫu chuẩn</a></p>
          <form id="form-upload-csv">
            <div class="form-row"><label for="imp-file">Chọn tệp CSV</label><input id="imp-file" type="file" accept=".csv,text/csv" required /></div>
            <button class="btn btn-primary" type="submit">Tải tệp lên</button>
          </form>
        </div>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Lịch sử nhập liệu</h2>
          <div id="imports-table-wrap">Đang tải...</div>
        </div>
      </section>

      <section id="tab-leads" class="tab-panel" hidden>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Hộp thư yêu cầu tư vấn</h2>
          <div id="leads-table-wrap">Đang tải...</div>
        </div>
      </section>
    </main>
  </div>

  <div id="confirm-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-open="false">
    <div class="modal-box">
      <h2 id="modal-title" style="margin-top:0;font-size:18px;">Xác nhận thao tác</h2>
      <p id="modal-desc" style="color:var(--kgx-muted);"></p>
      <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px;">
        <button id="modal-cancel" class="btn" type="button">Hủy bỏ</button>
        <button id="modal-ok" class="btn btn-primary" type="button">Xác nhận</button>
      </div>
    </div>
  </div>

  <script>
    let csrfToken = '';
    const alertBox = document.getElementById('app-alert');
    function showAlert(text, ok = true) {
      alertBox.textContent = text;
      alertBox.className = 'status-banner ' + (ok ? 'badge-ok' : 'badge-err');
      alertBox.dataset.visible = 'true';
    }
    async function api(url, opts = {}) {
      const headers = { ...(opts.headers || {}) };
      if (opts.method && opts.method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;
      const res = await fetch(url, { ...opts, headers, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || 'Thao tác chưa thành công.');
      return data;
    }
    function confirmModal(message) {
      return new Promise(resolve => {
        const modal = document.getElementById('confirm-modal');
        document.getElementById('modal-desc').textContent = message;
        modal.dataset.open = 'true';
        const cleanup = val => { modal.dataset.open = 'false'; resolve(val); };
        document.getElementById('modal-cancel').onclick = () => cleanup(false);
        document.getElementById('modal-ok').onclick = () => cleanup(true);
      });
    }

    const tabs = document.querySelectorAll('.nav-btn');
    const panels = document.querySelectorAll('.tab-panel');
    const heading = document.getElementById('view-heading');
    tabs.forEach(btn => btn.addEventListener('click', () => {
      const name = btn.dataset.tab;
      tabs.forEach(b => b.setAttribute('aria-selected', String(b === btn)));
      panels.forEach(p => { p.hidden = p.id !== 'tab-' + name; });
      heading.textContent = btn.textContent;
      loadTab(name);
    }));

    async function loadOverview() {
      const [p, m, i, l] = await Promise.all([
        api('/api/v1/admin/projects?limit=100'),
        api('/api/v1/admin/media?limit=100'),
        api('/api/v1/admin/imports?limit=100'),
        api('/api/v1/admin/leads?limit=100')
      ]);
      document.getElementById('kpi-projects').textContent = String(p.items.length);
      document.getElementById('kpi-media').textContent = String(m.items.length);
      document.getElementById('kpi-imports').textContent = String(i.items.length);
      document.getElementById('kpi-leads').textContent = String(l.items.length);
    }

    async function loadProjects() {
      const data = await api('/api/v1/admin/projects?limit=50');
      const wrap = document.getElementById('projects-table-wrap');
      if (!data.items.length) { wrap.textContent = 'Chưa có hồ sơ công trình nào.'; return; }
      wrap.innerHTML = '<table><thead><tr><th>Mã</th><th>Tên công trình</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
        data.items.map(p => '<tr><td>' + p.content.projectCode + '</td><td>' + p.content.title + '</td><td><span class="badge ' + (p.status === 'PUBLISHED' ? 'badge-ok' : 'badge-warn') + '">' + (p.status === 'PUBLISHED' ? 'Đã xuất bản' : 'Bản nháp') + '</span></td><td><a class="btn" href="/admin/projects/' + p.id + '/preview" target="_blank">Xem trước</a></td></tr>').join('') +
        '</tbody></table>';
    }

    async function loadMedia() {
      const data = await api('/api/v1/admin/media?limit=50');
      const wrap = document.getElementById('media-table-wrap');
      if (!data.items.length) { wrap.textContent = 'Chưa có ảnh nào trong thư viện.'; return; }
      wrap.innerHTML = '<table><thead><tr><th>Tệp</th><th>Trạng thái</th><th>Mô tả ảnh</th></tr></thead><tbody>' +
        data.items.map(m => '<tr><td>' + m.originalFilename + '</td><td>' + m.status + '</td><td>' + m.defaultAlt + '</td></tr>').join('') +
        '</tbody></table>';
    }

    async function loadImports() {
      const data = await api('/api/v1/admin/imports?limit=50');
      const wrap = document.getElementById('imports-table-wrap');
      if (!data.items.length) { wrap.textContent = 'Chưa có đợt nhập liệu nào.'; return; }
      wrap.innerHTML = '<table><thead><tr><th>Số dòng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
        data.items.map(b => '<tr><td>' + b.totalRows + '</td><td>' + b.status + '</td><td>' + (b.status === 'VALIDATED' ? '<button class="btn btn-primary btn-confirm-imp" data-id="' + b.id + '" data-rev="' + b.revision + '" type="button">Xác nhận nhập</button>' : '') + '</td></tr>').join('') +
        '</tbody></table>';
      wrap.querySelectorAll('.btn-confirm-imp').forEach(btn => btn.addEventListener('click', async () => {
        if (!(await confirmModal('Xác nhận nhập toàn bộ các dòng hợp lệ thành hồ sơ nháp?'))) return;
        await api('/api/v1/admin/imports/' + btn.dataset.id + '/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedRevision: Number(btn.dataset.rev) })
        });
        showAlert('Đã xác nhận nhập dữ liệu thành công.');
        loadImports();
      }));
    }

    async function loadLeads() {
      const data = await api('/api/v1/admin/leads?limit=50');
      const wrap = document.getElementById('leads-table-wrap');
      if (!data.items.length) { wrap.textContent = 'Chưa có yêu cầu tư vấn nào.'; return; }
      wrap.innerHTML = '<table><thead><tr><th>Khách hàng</th><th>Điện thoại</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
        data.items.map(l => '<tr><td>' + l.name + '</td><td>' + l.phone + '</td><td>' + (l.status === 'PROCESSED' ? 'Đã xử lý' : 'Mới') + '</td><td>' + (l.status === 'NEW' ? '<button class="btn btn-proc-lead" data-id="' + l.id + '" data-rev="' + l.revision + '" type="button">Đánh dấu đã xử lý</button>' : '') + '</td></tr>').join('') +
        '</tbody></table>';
      wrap.querySelectorAll('.btn-proc-lead').forEach(btn => btn.addEventListener('click', async () => {
        await api('/api/v1/admin/leads/' + btn.dataset.id + '/status', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedRevision: Number(btn.dataset.rev), status: 'PROCESSED' })
        });
        showAlert('Đã cập nhật trạng thái khách hàng.');
        loadLeads();
      }));
    }

    let currentHp = null;
    async function loadHomepage() {
      const key = document.getElementById('hp-key').value;
      try {
        currentHp = await api('/api/v1/admin/homepage/' + key);
        document.getElementById('hp-title').value = currentHp.content.title || '';
        document.getElementById('hp-desc').value = currentHp.content.description || '';
      } catch (e) { showAlert(e.message, false); }
    }
    document.getElementById('hp-key').addEventListener('change', loadHomepage);
    document.getElementById('btn-save-hp').addEventListener('click', async () => {
      if (!currentHp) return;
      const key = document.getElementById('hp-key').value;
      const nextContent = { ...currentHp.content, title: document.getElementById('hp-title').value, description: document.getElementById('hp-desc').value };
      currentHp = await api('/api/v1/admin/homepage/' + key, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedRevision: currentHp.revision, content: nextContent })
      });
      showAlert('Đã lưu nội dung trang chủ.');
    });

    document.getElementById('form-create-project').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/v1/admin/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            title: document.getElementById('p-title').value,
            slug: document.getElementById('p-slug').value,
            projectCode: document.getElementById('p-code').value,
            category: document.getElementById('p-cat').value,
            summary: document.getElementById('p-sum').value,
            media: [],
            services: ['thiet-ke-kien-truc']
          })
        });
        showAlert('Đã lưu hồ sơ nháp.');
        e.target.reset();
        loadProjects();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('form-upload-media').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData();
      fd.append('file', document.getElementById('m-file').files[0]);
      try {
        await api('/api/v1/admin/media', { method: 'POST', body: fd });
        showAlert('Đã tải ảnh lên hàng đợi xử lý.');
        loadMedia();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('form-upload-csv').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData();
      fd.append('file', document.getElementById('imp-file').files[0]);
      try {
        await api('/api/v1/admin/imports', { method: 'POST', body: fd });
        showAlert('Đã tải tệp CSV lên.');
        loadImports();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
      await api('/api/v1/auth/logout', { method: 'POST' });
      window.location.href = '/admin/login';
    });

    function loadTab(name) {
      if (name === 'overview') loadOverview();
      if (name === 'projects') loadProjects();
      if (name === 'homepage') loadHomepage();
      if (name === 'media') loadMedia();
      if (name === 'imports') loadImports();
      if (name === 'leads') loadLeads();
    }

    (async () => {
      try {
        const me = await api('/api/v1/auth/me');
        csrfToken = me.csrfToken || '';
        loadOverview();
      } catch {
        window.location.href = '/admin/login';
      }
    })();
  </script>
</body>
</html>`;
}

export function createAdminUiHandlers(): { adminRoot: OperationHandler; adminLogin: OperationHandler } {
  const headers = (c: Parameters<OperationHandler>[0]) => {
    c.header('X-Robots-Tag', 'noindex, nofollow');
    c.header('Content-Security-Policy', ADMIN_CSP);
  };
  return {
    adminLogin: async c => {
      headers(c);
      return c.html(renderLoginHtml(), 200);
    },
    adminRoot: async c => {
      headers(c);
      const principal = c.get('principal');
      if (principal.kind !== 'HUMAN_ADMIN') {
        return c.html(renderLoginHtml(), 200);
      }
      return c.html(renderAdminShellHtml(principal.subject ?? 'Quản trị viên'), 200);
    }
  };
}
