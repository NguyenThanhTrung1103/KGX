// Admin Atelier UI (/admin, /admin/login) — DESIGN.md §1–7 compliant:
// - Single font: 'Be Vietnam Pro', 0px sharp geometry, Charcoal sidebar + Paper/Vellum workspace
// - Zero numeric prefixes, zero emojis, zero Khai toan (OD-01=C)
// - Safe DOM construction via createElement + textContent (zero untrusted innerHTML -> P0 XSS safe)
// - Full MVP journeys: Projects CRUD/media/services/publish/unpublish, CSV Upload/Validate/Preview/Confirm/Retry,
//   Media Upload/Library/Preview/Alt/Retry, Leads Inbox/Status/Note/RetryEmail, Homepage Sections, Pagination, try/catch.
import type { OperationHandler } from '../app.ts';

function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function buildAdminCsp(nonce: string): string {
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'`;
}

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
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 7px 14px; font-family: inherit; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer; border: 1px solid var(--kgx-line-strong); background: transparent; color: var(--kgx-ink); text-decoration: none; }
.btn-primary { background: var(--kgx-green); border-color: var(--kgx-green); color: #FFFFFF; }
.btn-primary:hover { background: var(--kgx-green-deep); }
.btn-danger { border-color: var(--status-danger); color: var(--status-danger); }
.btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.form-row { display: grid; gap: 8px; margin-bottom: 14px; }
.form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.check-group { display: flex; gap: 16px; flex-wrap: wrap; }
.check-item { display: inline-flex; align-items: center; gap: 6px; font-weight: 500; font-size: 13.5px; }
.check-item input { width: auto; }
label { font-size: 12.5px; font-weight: 600; color: var(--kgx-ink); }
input, select, textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--kgx-line); background: #FFFFFF; font-family: inherit; font-size: 14px; color: var(--kgx-ink); }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { text-align: left; padding: 12px 10px; border-bottom: 1px solid var(--kgx-line); vertical-align: top; }
th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--kgx-muted); }
.thumb { width: 72px; height: 48px; object-fit: cover; border: 1px solid var(--kgx-line); background: var(--kgx-limestone); display: block; }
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

function renderLoginHtml(nonce: string): string {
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
  <script nonce="${nonce}">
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
        msg.textContent = e && e.message ? e.message : 'Đăng nhập thất bại.';
        msg.className = 'status-banner badge-err';
        msg.dataset.visible = 'true';
      }
    });
  </script>
</body>
</html>`;
}

function renderAdminShellHtml(adminEmail: string, nonce: string): string {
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
      <button class="nav-btn" data-tab="menus" aria-selected="false" type="button">Menu &amp; Bài viết</button>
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
          <h2 id="p-form-heading" style="margin-top:0;font-size:18px;">Tạo hồ sơ công trình nháp</h2>
          <form id="form-project">
            <input id="p-edit-id" type="hidden" />
            <input id="p-edit-rev" type="hidden" />
            <div class="form-grid">
              <div class="form-row"><label for="p-title">Tên công trình</label><input id="p-title" required /></div>
              <div class="form-row"><label for="p-slug">Đường dẫn tĩnh</label><input id="p-slug" required pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$" /></div>
              <div class="form-row"><label for="p-code">Mã hồ sơ</label><input id="p-code" required /></div>
              <div class="form-row"><label for="p-cat">Danh mục</label>
                <select id="p-cat"><option value="biet-thu">Biệt thự</option><option value="nha-pho">Nhà phố</option><option value="can-ho">Căn hộ</option><option value="penthouse">Penthouse</option><option value="thuong-mai">Thương mại</option></select>
              </div>
            </div>
            <div class="form-row"><label for="p-sum">Tóm tắt</label><textarea id="p-sum" required rows="2"></textarea></div>
            <div class="form-row">
              <label>Dịch vụ áp dụng</label>
              <div class="check-group">
                <label class="check-item"><input type="checkbox" class="p-svc" value="thiet-ke-kien-truc" checked /> Thiết kế kiến trúc</label>
                <label class="check-item"><input type="checkbox" class="p-svc" value="thiet-ke-noi-that" /> Thiết kế nội thất</label>
                <label class="check-item"><input type="checkbox" class="p-svc" value="thi-cong" /> Thi công</label>
              </div>
            </div>
            <div class="form-grid">
              <div class="form-row">
                <label for="p-cover">Ảnh đại diện (COVER)</label>
                <select id="p-cover"><option value="">— Chưa chọn ảnh đại diện —</option></select>
              </div>
              <div class="form-row">
                <label for="p-gallery">Thư viện ảnh (GALLERY, giữ Ctrl để chọn nhiều)</label>
                <select id="p-gallery" multiple size="3"></select>
              </div>
            </div>
            <div class="form-row" id="p-ack-row" hidden>
              <label class="check-item"><input id="p-ack-url" type="checkbox" /> Xác nhận thay đổi đường dẫn công khai (URL đã xuất bản)</label>
            </div>
            <div class="btn-row">
              <button class="btn btn-primary" type="submit" id="p-submit-btn">Lưu nháp</button>
              <button class="btn" type="button" id="p-cancel-edit" hidden>Hủy chỉnh sửa</button>
            </div>
          </form>
        </div>
        <div class="panel">
          <div class="topbar" style="margin-bottom:16px;">
            <h2 style="margin:0;font-size:18px;">Danh sách công trình</h2>
            <div class="btn-row">
              <input id="p-search" placeholder="Tìm theo tên hoặc mã..." style="width:200px;" />
              <select id="p-filter-status" style="width:150px;"><option value="">Tất cả</option><option value="DRAFT">Bản nháp</option><option value="PUBLISHED">Đã xuất bản</option></select>
              <button id="p-filter-btn" class="btn" type="button">Lọc</button>
            </div>
          </div>
          <div id="projects-table-wrap">Đang tải...</div>
          <div id="projects-pager" style="margin-top:12px;"></div>
        </div>
      </section>

      <section id="tab-menus" class="tab-panel" hidden>
        <div class="panel">
          <div class="topbar" style="margin-bottom:16px;">
            <h2 id="mn-form-heading" style="margin:0;font-size:18px;">Tạo mục menu &amp; bài viết</h2>
            <a id="mn-preview-link" class="btn" href="/" target="_blank" rel="noopener noreferrer" hidden>Xem bài viết thực tế</a>
          </div>
          <form id="form-menu">
            <input id="mn-edit-id" type="hidden" />
            <div class="form-grid">
              <div class="form-row">
                <label for="mn-parent">Thuộc nhóm menu</label>
                <select id="mn-parent"><option value="">— Nhóm menu cấp 1 —</option></select>
              </div>
              <div class="form-row">
                <label for="mn-title">Tên hiển thị menu</label>
                <input id="mn-title" required placeholder="Ví dụ: Thiết Kế &amp; Thi Công Kiến Trúc" />
              </div>
              <div class="form-row">
                <label for="mn-slug">Đường dẫn (để trống để tự tạo)</label>
                <input id="mn-slug" placeholder="thiet-ke-thi-cong-kien-truc" />
              </div>
              <div class="form-row">
                <label for="mn-order">Thứ tự hiển thị</label>
                <input id="mn-order" type="number" min="0" max="999" value="1" />
              </div>
            </div>
            <div class="form-grid">
              <div class="form-row">
                <label for="mn-target">Liên kết trực tiếp (để trống để mở trang bài viết riêng)</label>
                <input id="mn-target" placeholder="Ví dụ: /?service=thiet-ke-kien-truc#cong-trinh" />
              </div>
              <div class="form-row" style="display:flex;align-items:flex-end;">
                <label class="check-item"><input id="mn-visible" type="checkbox" checked /> Hiển thị trên thanh điều hướng</label>
              </div>
            </div>
            <div class="form-row">
              <label for="mn-summary">Tóm tắt ngắn</label>
              <textarea id="mn-summary" rows="2" placeholder="Giới thiệu ngắn hiển thị ở đầu trang chuyên mục..."></textarea>
            </div>
            <div class="form-row">
              <label for="mn-body">Nội dung bài viết trong mục menu (dùng ## cho tiêu đề phụ, - cho gạch đầu dòng)</label>
              <textarea id="mn-body" rows="9" placeholder="## Giới thiệu chuyên mục&#10;Nhập nội dung bài viết chi tiết tại đây..."></textarea>
            </div>
            <div class="btn-row">
              <button class="btn btn-primary" type="submit" id="mn-submit-btn">Lưu menu &amp; bài viết</button>
              <button class="btn" type="button" id="mn-reset-btn">Tạo mục mới</button>
            </div>
          </form>
        </div>
        <div class="panel">
          <h2 style="margin-top:0;font-size:18px;">Cây Menu &amp; Danh sách bài viết hiện tại</h2>
          <div id="menus-tree-wrap">Đang tải...</div>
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
          <div class="form-row"><label for="hp-extra">Cấu trúc bổ sung (JSON nội dung/ảnh/dự án)</label><textarea id="hp-extra" rows="5"></textarea></div>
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
          <div class="topbar" style="margin-bottom:16px;">
            <h2 style="margin:0;font-size:18px;">Danh sách ảnh</h2>
            <select id="m-filter-status" style="width:160px;"><option value="">Tất cả trạng thái</option><option value="READY">Sẵn sàng</option><option value="PENDING">Đang xử lý</option><option value="FAILED">Lỗi xử lý</option></select>
          </div>
          <div id="media-table-wrap">Đang tải...</div>
          <div id="media-pager" style="margin-top:12px;"></div>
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
          <div id="imports-pager" style="margin-top:12px;"></div>
          <div id="import-rows-wrap" style="margin-top:18px;"></div>
        </div>
      </section>

      <section id="tab-leads" class="tab-panel" hidden>
        <div class="panel">
          <div class="topbar" style="margin-bottom:16px;">
            <h2 style="margin:0;font-size:18px;">Hộp thư yêu cầu tư vấn</h2>
            <select id="l-filter-status" style="width:160px;"><option value="">Tất cả</option><option value="NEW">Mới</option><option value="PROCESSED">Đã xử lý</option></select>
          </div>
          <div id="leads-table-wrap">Đang tải...</div>
          <div id="leads-pager" style="margin-top:12px;"></div>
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

  <script nonce="${nonce}">
    let csrfToken = '';
    let projectCreateIdemKey = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
    const alertBox = document.getElementById('app-alert');
    function showAlert(text, ok = true) {
      alertBox.textContent = String(text || '');
      alertBox.className = 'status-banner ' + (ok ? 'badge-ok' : 'badge-err');
      alertBox.dataset.visible = 'true';
    }
    function el(tag, attrs, children) {
      const node = document.createElement(tag);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (v === null || v === undefined || v === false) continue;
          if (k === 'className') node.className = v;
          else if (k === 'textContent') node.textContent = String(v);
          else if (k === 'value') node.value = String(v);
          else if (k === 'selected') node.selected = Boolean(v);
          else if (k === 'onclick') node.addEventListener('click', v);
          else node.setAttribute(k, String(v));
        }
      }
      if (children) {
        for (const ch of Array.isArray(children) ? children : [children]) {
          if (ch === null || ch === undefined) continue;
          node.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
        }
      }
      return node;
    }
    function clearNode(node) {
      while (node.firstChild) node.removeChild(node.firstChild);
    }
    async function api(url, opts = {}) {
      const headers = { ...(opts.headers || {}) };
      if (opts.method && opts.method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;
      const res = await fetch(url, { ...opts, headers, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data && data.error && data.error.message) || 'Thao tác chưa thành công.');
      return data;
    }
    function confirmModal(message) {
      return new Promise(resolve => {
        const modal = document.getElementById('confirm-modal');
        document.getElementById('modal-desc').textContent = String(message || '');
        modal.dataset.open = 'true';
        const cleanup = val => { modal.dataset.open = 'false'; resolve(val); };
        document.getElementById('modal-cancel').onclick = () => cleanup(false);
        document.getElementById('modal-ok').onclick = () => cleanup(true);
      });
    }
    document.addEventListener('keydown', e => {
      const modal = document.getElementById('confirm-modal');
      if (e.key === 'Escape' && modal.dataset.open === 'true') document.getElementById('modal-cancel').click();
    });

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
      try {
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
      } catch (err) { showAlert(err.message, false); }
    }

    async function refreshProjectMediaOptions(selectedCover, selectedGallery) {
      try {
        const data = await api('/api/v1/admin/media?status=READY&limit=100');
        const coverSel = document.getElementById('p-cover');
        const galSel = document.getElementById('p-gallery');
        clearNode(coverSel);
        clearNode(galSel);
        coverSel.appendChild(el('option', { value: '', textContent: '— Chưa chọn ảnh đại diện —' }));
        const galSet = new Set(selectedGallery || []);
        for (const m of data.items) {
          coverSel.appendChild(el('option', { value: m.id, textContent: m.originalFilename + ' (' + m.id.slice(0, 8) + ')', selected: m.id === selectedCover }));
          galSel.appendChild(el('option', { value: m.id, textContent: m.originalFilename + ' (' + m.id.slice(0, 8) + ')', selected: galSet.has(m.id) }));
        }
      } catch (err) { showAlert(err.message, false); }
    }

    let editingOriginalContent = null;
    function resetProjectForm() {
      editingOriginalContent = null;
      document.getElementById('form-project').reset();
      document.getElementById('p-edit-id').value = '';
      document.getElementById('p-edit-rev').value = '';
      document.getElementById('p-form-heading').textContent = 'Tạo hồ sơ công trình nháp';
      document.getElementById('p-submit-btn').textContent = 'Lưu nháp';
      document.getElementById('p-cancel-edit').hidden = true;
      document.getElementById('p-ack-row').hidden = true;
      document.getElementById('p-ack-url').checked = false;
    }
    document.getElementById('p-cancel-edit').addEventListener('click', resetProjectForm);

    function startEditProject(p) {
      editingOriginalContent = p.content || null;
      document.getElementById('p-edit-id').value = p.id;
      document.getElementById('p-edit-rev').value = String(p.revision);
      document.getElementById('p-title').value = p.content.title || '';
      document.getElementById('p-slug').value = p.content.slug || '';
      document.getElementById('p-code').value = p.content.projectCode || '';
      document.getElementById('p-cat').value = p.content.category || 'biet-thu';
      document.getElementById('p-sum').value = p.content.summary || '';
      const svcSet = new Set(p.content.services || []);
      document.querySelectorAll('.p-svc').forEach(cb => { cb.checked = svcSet.has(cb.value); });
      const cover = (p.content.media || []).find(m => m.usage === 'COVER');
      const gallery = (p.content.media || []).filter(m => m.usage === 'GALLERY').map(m => m.mediaId);
      refreshProjectMediaOptions(cover ? cover.mediaId : '', gallery);
      document.getElementById('p-form-heading').textContent = 'Chỉnh sửa công trình: ' + p.content.projectCode;
      document.getElementById('p-submit-btn').textContent = 'Lưu thay đổi';
      document.getElementById('p-cancel-edit').hidden = false;
      document.getElementById('p-ack-row').hidden = p.status !== 'PUBLISHED';
    }

    async function loadProjects(cursor, append) {
      try {
        const q = document.getElementById('p-search').value.trim();
        const st = document.getElementById('p-filter-status').value;
        const params = new URLSearchParams({ limit: '50' });
        if (q) params.set('q', q);
        if (st) params.set('status', st);
        if (cursor) params.set('cursor', cursor);
        const data = await api('/api/v1/admin/projects?' + params.toString());
        const wrap = document.getElementById('projects-table-wrap');
        const pager = document.getElementById('projects-pager');
        if (!append) clearNode(wrap);
        clearNode(pager);
        if (!append && !data.items.length) {
          wrap.appendChild(el('p', { textContent: 'Chưa có hồ sơ công trình nào.' }));
          return;
        }
        let tbody = wrap.querySelector('tbody');
        if (!tbody) {
          tbody = el('tbody');
          wrap.appendChild(el('table', null, [
            el('thead', null, el('tr', null, [
              el('th', { textContent: 'Mã' }),
              el('th', { textContent: 'Tên công trình' }),
              el('th', { textContent: 'Trạng thái' }),
              el('th', { textContent: 'Thao tác' })
            ])),
            tbody
          ]));
        }
        for (const p of data.items) {
          const actions = el('div', { className: 'btn-row' }, [
            el('button', { className: 'btn', type: 'button', textContent: 'Sửa', onclick: () => startEditProject(p) }),
            el('a', { className: 'btn', href: '/admin/projects/' + encodeURIComponent(p.id) + '/preview', target: '_blank', rel: 'noopener noreferrer', textContent: 'Xem trước' }),
            p.status === 'DRAFT'
              ? el('button', {
                  className: 'btn btn-primary',
                  type: 'button',
                  textContent: 'Xuất bản',
                  onclick: async () => {
                    try {
                      await api('/api/v1/admin/projects/' + encodeURIComponent(p.id) + '/publish', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: p.revision })
                      });
                      showAlert('Đã xuất bản công trình.');
                      loadProjects();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
              : el('button', {
                  className: 'btn btn-danger',
                  type: 'button',
                  textContent: 'Gỡ xuất bản',
                  onclick: async () => {
                    try {
                      if (!(await confirmModal('Gỡ xuất bản công trình này khỏi trang công khai?'))) return;
                      await api('/api/v1/admin/projects/' + encodeURIComponent(p.id) + '/unpublish', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: p.revision })
                      });
                      showAlert('Đã gỡ xuất bản công trình.');
                      loadProjects();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
          ]);
          tbody.appendChild(el('tr', null, [
            el('td', { textContent: p.content.projectCode }),
            el('td', { textContent: p.content.title }),
            el('td', null, el('span', { className: 'badge ' + (p.status === 'PUBLISHED' ? 'badge-ok' : 'badge-warn'), textContent: p.status === 'PUBLISHED' ? 'Đã xuất bản' : 'Bản nháp' })),
            el('td', null, actions)
          ]));
        }
        if (data.nextCursor) {
          pager.appendChild(el('button', { className: 'btn', type: 'button', textContent: 'Tải thêm công trình', onclick: () => loadProjects(data.nextCursor, true) }));
        }
      } catch (err) { showAlert(err.message, false); }
    }
    document.getElementById('p-filter-btn').addEventListener('click', () => loadProjects());

    async function loadMedia(cursor, append) {
      try {
        const st = document.getElementById('m-filter-status').value;
        const params = new URLSearchParams({ limit: '50' });
        if (st) params.set('status', st);
        if (cursor) params.set('cursor', cursor);
        const data = await api('/api/v1/admin/media?' + params.toString());
        const wrap = document.getElementById('media-table-wrap');
        const pager = document.getElementById('media-pager');
        if (!append) clearNode(wrap);
        clearNode(pager);
        if (!append && !data.items.length) {
          wrap.appendChild(el('p', { textContent: 'Chưa có ảnh nào trong thư viện.' }));
          return;
        }
        let tbody = wrap.querySelector('tbody');
        if (!tbody) {
          tbody = el('tbody');
          wrap.appendChild(el('table', null, [
            el('thead', null, el('tr', null, [
              el('th', { textContent: 'Xem trước' }),
              el('th', { textContent: 'Tệp' }),
              el('th', { textContent: 'Trạng thái' }),
              el('th', { textContent: 'Mô tả ảnh (Alt)' }),
              el('th', { textContent: 'Thao tác' })
            ])),
            tbody
          ]));
        }
        for (const m of data.items) {
          const altInput = el('input', { value: m.defaultAlt || '', 'aria-label': 'Mô tả ảnh' });
          const actionRow = el('div', { className: 'btn-row' }, [
            el('button', {
              className: 'btn',
              type: 'button',
              textContent: 'Lưu Alt',
              onclick: async () => {
                try {
                  await api('/api/v1/admin/media/' + encodeURIComponent(m.id), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expectedRevision: m.revision, defaultAlt: altInput.value })
                  });
                  showAlert('Đã cập nhật mô tả ảnh.');
                  loadMedia();
                } catch (err) { showAlert(err.message, false); }
              }
            }),
            m.status === 'FAILED'
              ? el('button', {
                  className: 'btn btn-primary',
                  type: 'button',
                  textContent: 'Thử lại',
                  onclick: async () => {
                    try {
                      await api('/api/v1/admin/media/' + encodeURIComponent(m.id) + '/retry', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: m.revision })
                      });
                      showAlert('Đã đưa ảnh vào hàng đợi xử lý lại.');
                      loadMedia();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
              : null
          ]);
          tbody.appendChild(el('tr', null, [
            el('td', null, m.status === 'READY' ? el('img', { className: 'thumb', src: '/api/v1/admin/media/' + encodeURIComponent(m.id) + '/w480', alt: m.defaultAlt || m.originalFilename }) : el('span', { textContent: '—' })),
            el('td', { textContent: m.originalFilename }),
            el('td', null, el('span', { className: 'badge ' + (m.status === 'READY' ? 'badge-ok' : m.status === 'FAILED' ? 'badge-err' : 'badge-warn'), textContent: m.status })),
            el('td', null, altInput),
            el('td', null, actionRow)
          ]));
        }
        if (data.nextCursor) {
          pager.appendChild(el('button', { className: 'btn', type: 'button', textContent: 'Tải thêm ảnh', onclick: () => loadMedia(data.nextCursor, true) }));
        }
      } catch (err) { showAlert(err.message, false); }
    }
    document.getElementById('m-filter-status').addEventListener('change', () => loadMedia());

    async function showImportRows(batch) {
      try {
        const rowsData = await api('/api/v1/admin/imports/' + encodeURIComponent(batch.id) + '/rows?limit=100');
        const box = document.getElementById('import-rows-wrap');
        clearNode(box);
        box.appendChild(el('h3', { textContent: 'Chi tiết dòng đợt nhập (' + batch.id.slice(0, 8) + ')' }));
        const tbody = el('tbody');
        const failedRows = [];
        for (const r of rowsData.items) {
          if (r.state === 'FAILED') failedRows.push(r.rowNumber);
          const errText = (r.validationErrors || []).map(e => (e.column ? e.column + ': ' : '') + e.message).join('; ');
          tbody.appendChild(el('tr', null, [
            el('td', { textContent: String(r.rowNumber) }),
            el('td', { textContent: r.projectCode || '—' }),
            el('td', { textContent: r.state }),
            el('td', { textContent: errText || 'Hợp lệ' })
          ]));
        }
        box.appendChild(el('table', null, [
          el('thead', null, el('tr', null, [
            el('th', { textContent: 'Dòng' }),
            el('th', { textContent: 'Mã hồ sơ' }),
            el('th', { textContent: 'Trạng thái' }),
            el('th', { textContent: 'Lỗi / Ghi chú' })
          ])),
          tbody
        ]));
        if (failedRows.length) {
          box.appendChild(el('button', {
            className: 'btn btn-primary',
            type: 'button',
            textContent: 'Thử lại các dòng lỗi',
            onclick: async () => {
              try {
                await api('/api/v1/admin/imports/' + encodeURIComponent(batch.id) + '/retry', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ expectedRevision: batch.revision, rowNumbers: failedRows })
                });
                showAlert('Đã gửi yêu cầu thử lại các dòng lỗi.');
                loadImports();
              } catch (err) { showAlert(err.message, false); }
            }
          }));
        }
      } catch (err) { showAlert(err.message, false); }
    }

    async function loadImports(cursor, append) {
      try {
        const params = new URLSearchParams({ limit: '50' });
        if (cursor) params.set('cursor', cursor);
        const data = await api('/api/v1/admin/imports?' + params.toString());
        const wrap = document.getElementById('imports-table-wrap');
        const pager = document.getElementById('imports-pager');
        if (!append) clearNode(wrap);
        clearNode(pager);
        if (!append && !data.items.length) {
          wrap.appendChild(el('p', { textContent: 'Chưa có đợt nhập liệu nào.' }));
          return;
        }
        let tbody = wrap.querySelector('tbody');
        if (!tbody) {
          tbody = el('tbody');
          wrap.appendChild(el('table', null, [
            el('thead', null, el('tr', null, [
              el('th', { textContent: 'Tổng dòng' }),
              el('th', { textContent: 'Lỗi' }),
              el('th', { textContent: 'Trạng thái' }),
              el('th', { textContent: 'Thao tác' })
            ])),
            tbody
          ]));
        }
        for (const b of data.items) {
          const actions = el('div', { className: 'btn-row' }, [
            el('button', { className: 'btn', type: 'button', textContent: 'Xem dòng', onclick: () => showImportRows(b) }),
            b.status === 'UPLOADED'
              ? el('button', {
                  className: 'btn btn-primary',
                  type: 'button',
                  textContent: 'Kiểm tra',
                  onclick: async () => {
                    try {
                      await api('/api/v1/admin/imports/' + encodeURIComponent(b.id) + '/validate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: b.revision })
                      });
                      showAlert('Đã hoàn tất kiểm tra dữ liệu CSV.');
                      loadImports();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
              : null,
            b.status === 'VALIDATED'
              ? el('button', {
                  className: 'btn btn-primary',
                  type: 'button',
                  textContent: 'Xác nhận nhập',
                  onclick: async () => {
                    try {
                      if (!(await confirmModal('Xác nhận nhập toàn bộ các dòng hợp lệ thành hồ sơ nháp?'))) return;
                      await api('/api/v1/admin/imports/' + encodeURIComponent(b.id) + '/confirm', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: b.revision })
                      });
                      showAlert('Đã xác nhận nhập dữ liệu thành công.');
                      loadImports();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
              : null
          ]);
          tbody.appendChild(el('tr', null, [
            el('td', { textContent: String(b.totalRows) }),
            el('td', { textContent: String(b.errorCount || 0) }),
            el('td', { textContent: b.status }),
            el('td', null, actions)
          ]));
        }
        if (data.nextCursor) {
          pager.appendChild(el('button', { className: 'btn', type: 'button', textContent: 'Tải thêm đợt nhập', onclick: () => loadImports(data.nextCursor, true) }));
        }
      } catch (err) { showAlert(err.message, false); }
    }

    async function loadLeads(cursor, append) {
      try {
        const st = document.getElementById('l-filter-status').value;
        const params = new URLSearchParams({ limit: '50' });
        if (st) params.set('status', st);
        if (cursor) params.set('cursor', cursor);
        const data = await api('/api/v1/admin/leads?' + params.toString());
        const wrap = document.getElementById('leads-table-wrap');
        const pager = document.getElementById('leads-pager');
        if (!append) clearNode(wrap);
        clearNode(pager);
        if (!append && !data.items.length) {
          wrap.appendChild(el('p', { textContent: 'Chưa có yêu cầu tư vấn nào.' }));
          return;
        }
        let tbody = wrap.querySelector('tbody');
        if (!tbody) {
          tbody = el('tbody');
          wrap.appendChild(el('table', null, [
            el('thead', null, el('tr', null, [
              el('th', { textContent: 'Khách hàng' }),
              el('th', { textContent: 'Điện thoại / Dịch vụ' }),
              el('th', { textContent: 'Trạng thái / Email' }),
              el('th', { textContent: 'Ghi chú nội bộ' }),
              el('th', { textContent: 'Thao tác' })
            ])),
            tbody
          ]));
        }
        for (const l of data.items) {
          const noteInput = el('input', { value: l.adminNote || '', maxlength: '500', placeholder: 'Ghi chú tư vấn...' });
          const nextStatus = l.status === 'NEW' ? 'PROCESSED' : 'NEW';
          const actions = el('div', { className: 'btn-row' }, [
            el('button', {
              className: 'btn btn-primary',
              type: 'button',
              textContent: l.status === 'NEW' ? 'Lưu & Đánh dấu đã xử lý' : 'Lưu ghi chú',
              onclick: async () => {
                try {
                  await api('/api/v1/admin/leads/' + encodeURIComponent(l.id) + '/status', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expectedRevision: l.revision, status: l.status === 'NEW' ? nextStatus : l.status, adminNote: noteInput.value })
                  });
                  showAlert('Đã cập nhật thông tin khách hàng.');
                  loadLeads();
                } catch (err) { showAlert(err.message, false); }
              }
            }),
            l.notificationStatus === 'FAILED'
              ? el('button', {
                  className: 'btn',
                  type: 'button',
                  textContent: 'Gửi lại email',
                  onclick: async () => {
                    try {
                      await api('/api/v1/admin/leads/' + encodeURIComponent(l.id) + '/retry-notification', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ expectedRevision: l.revision })
                      });
                      showAlert('Đã đưa thông báo email vào hàng đợi.');
                      loadLeads();
                    } catch (err) { showAlert(err.message, false); }
                  }
                })
              : null
          ]);
          tbody.appendChild(el('tr', null, [
            el('td', { textContent: l.name }),
            el('td', { textContent: l.phone + (l.interestedService ? ' · ' + l.interestedService : '') }),
            el('td', { textContent: (l.status === 'PROCESSED' ? 'Đã xử lý' : 'Mới') + ' · ' + (l.notificationStatus || 'PENDING') }),
            el('td', null, noteInput),
            el('td', null, actions)
          ]));
        }
        if (data.nextCursor) {
          pager.appendChild(el('button', { className: 'btn', type: 'button', textContent: 'Tải thêm khách hàng', onclick: () => loadLeads(data.nextCursor, true) }));
        }
      } catch (err) { showAlert(err.message, false); }
    }
    document.getElementById('l-filter-status').addEventListener('change', () => loadLeads());

    let currentHp = null;
    async function loadHomepage() {
      const key = document.getElementById('hp-key').value;
      try {
        currentHp = await api('/api/v1/admin/homepage/' + encodeURIComponent(key));
        const { title, description, ...rest } = currentHp.content || {};
        document.getElementById('hp-title').value = title || '';
        document.getElementById('hp-desc').value = description || '';
        document.getElementById('hp-extra').value = JSON.stringify(rest, null, 2);
      } catch (e) { showAlert(e.message, false); }
    }
    document.getElementById('hp-key').addEventListener('change', loadHomepage);
    document.getElementById('btn-save-hp').addEventListener('click', async () => {
      if (!currentHp) return;
      try {
        const key = document.getElementById('hp-key').value;
        const extraRaw = document.getElementById('hp-extra').value.trim();
        const extra = extraRaw ? JSON.parse(extraRaw) : {};
        const nextContent = {
          ...extra,
          title: document.getElementById('hp-title').value,
          description: document.getElementById('hp-desc').value
        };
        currentHp = await api('/api/v1/admin/homepage/' + encodeURIComponent(key), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedRevision: currentHp.revision, content: nextContent })
        });
        showAlert('Đã lưu nội dung trang chủ.');
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('form-project').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const editId = document.getElementById('p-edit-id').value;
        const services = Array.from(document.querySelectorAll('.p-svc')).filter(cb => cb.checked).map(cb => cb.value);
        if (!services.length) throw new Error('Vui lòng chọn ít nhất 1 dịch vụ.');
        const media = [];
        const altFallback = document.getElementById('p-title').value.trim() || 'Hình ảnh công trình';
        const coverId = document.getElementById('p-cover').value;
        if (coverId) media.push({ mediaId: coverId, usage: 'COVER', sortOrder: 0, alt: altFallback });
        const galOpts = Array.from(document.getElementById('p-gallery').selectedOptions || []);
        galOpts.forEach((opt, idx) => {
          media.push({ mediaId: opt.value, usage: 'GALLERY', sortOrder: idx + 1, alt: altFallback });
        });
        const preservedOtherMedia = (editingOriginalContent && Array.isArray(editingOriginalContent.media))
          ? editingOriginalContent.media.filter(m => m.usage !== 'COVER' && m.usage !== 'GALLERY')
          : [];
        const content = {
          ...(editingOriginalContent || {}),
          title: document.getElementById('p-title').value,
          slug: document.getElementById('p-slug').value,
          projectCode: document.getElementById('p-code').value,
          category: document.getElementById('p-cat').value,
          summary: document.getElementById('p-sum').value,
          body: (editingOriginalContent && editingOriginalContent.body) ? editingOriginalContent.body : { schemaVersion: 1, blocks: [] },
          media: [...media, ...preservedOtherMedia],
          services
        };
        if (editId) {
          await api('/api/v1/admin/projects/' + encodeURIComponent(editId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              expectedRevision: Number(document.getElementById('p-edit-rev').value),
              content,
              acknowledgeUrlChange: document.getElementById('p-ack-url').checked
            })
          });
          showAlert('Đã cập nhật hồ sơ công trình.');
        } else {
          await api('/api/v1/admin/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': projectCreateIdemKey },
            body: JSON.stringify(content)
          });
          projectCreateIdemKey = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
          showAlert('Đã lưu hồ sơ nháp.');
        }
        resetProjectForm();
        loadProjects();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('form-upload-media').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const fd = new FormData();
        fd.append('file', document.getElementById('m-file').files[0]);
        await api('/api/v1/admin/media', { method: 'POST', body: fd });
        showAlert('Đã tải ảnh lên hàng đợi xử lý.');
        e.target.reset();
        loadMedia();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('form-upload-csv').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const fd = new FormData();
        fd.append('file', document.getElementById('imp-file').files[0]);
        await api('/api/v1/admin/imports', { method: 'POST', body: fd });
        showAlert('Đã tải tệp CSV lên.');
        e.target.reset();
        loadImports();
      } catch (err) { showAlert(err.message, false); }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
      try {
        await api('/api/v1/auth/logout', { method: 'POST' });
        window.location.href = '/admin/login';
      } catch (err) { showAlert(err.message, false); }
    });

    let cachedMenuTree = [];
    function resetMenuForm(presetParentId) {
      document.getElementById('form-menu').reset();
      document.getElementById('mn-edit-id').value = '';
      document.getElementById('mn-order').value = '1';
      document.getElementById('mn-visible').checked = true;
      document.getElementById('mn-parent').value = presetParentId || '';
      document.getElementById('mn-form-heading').textContent = presetParentId ? 'Thêm menu con & bài viết' : 'Tạo mục menu & bài viết';
      document.getElementById('mn-submit-btn').textContent = 'Lưu menu & bài viết';
      document.getElementById('mn-preview-link').hidden = true;
    }
    document.getElementById('mn-reset-btn').addEventListener('click', () => resetMenuForm(''));

    function populateMenuParentSelect(selectedId) {
      const sel = document.getElementById('mn-parent');
      clearNode(sel);
      sel.appendChild(el('option', { value: '', textContent: '— Nhóm menu cấp 1 —' }));
      for (const g of cachedMenuTree) {
        sel.appendChild(el('option', { value: g.id, textContent: g.title, selected: g.id === selectedId }));
      }
    }

    function startEditMenu(item) {
      populateMenuParentSelect(item.parentId || '');
      document.getElementById('mn-edit-id').value = item.id;
      document.getElementById('mn-parent').value = item.parentId || '';
      document.getElementById('mn-title').value = item.title || '';
      document.getElementById('mn-slug').value = item.slug || '';
      document.getElementById('mn-order').value = String(item.sortOrder ?? 0);
      document.getElementById('mn-target').value = item.targetUrl || '';
      document.getElementById('mn-visible').checked = item.visible !== false;
      document.getElementById('mn-summary').value = item.summary || '';
      document.getElementById('mn-body').value = item.articleBody || '';
      document.getElementById('mn-form-heading').textContent = 'Chỉnh sửa: ' + item.title;
      document.getElementById('mn-submit-btn').textContent = 'Cập nhật menu & bài viết';
      const prev = document.getElementById('mn-preview-link');
      prev.href = item.targetUrl || ('/chuyen-muc/' + encodeURIComponent(item.slug));
      prev.hidden = false;
      document.getElementById('mn-title').focus();
    }

    async function loadMenus() {
      try {
        const data = await api('/api/v1/admin/menus');
        cachedMenuTree = data.items || [];
        populateMenuParentSelect(document.getElementById('mn-parent').value || '');
        const wrap = document.getElementById('menus-tree-wrap');
        clearNode(wrap);
        if (!cachedMenuTree.length) {
          wrap.appendChild(el('p', { textContent: 'Chưa có mục menu nào.' }));
          return;
        }
        const tbl = el('table');
        const thead = el('thead');
        const hr = el('tr');
        ['Tên menu', 'Đường dẫn', 'Thứ tự', 'Trạng thái', 'Thao tác'].forEach(h => hr.appendChild(el('th', { textContent: h })));
        thead.appendChild(hr);
        tbl.appendChild(thead);
        const tbody = el('tbody');

        const addRow = (item, isChild) => {
          const tr = el('tr');
          const nameCell = el('td', { textContent: (isChild ? '— ' : '') + item.title });
          if (!isChild) nameCell.style.fontWeight = '600';
          tr.appendChild(nameCell);
          tr.appendChild(el('td', { textContent: item.targetUrl || ('/chuyen-muc/' + item.slug) }));
          tr.appendChild(el('td', { textContent: String(item.sortOrder ?? 0) }));
          const stCell = el('td');
          stCell.appendChild(el('span', { className: 'badge ' + (item.visible ? 'badge-ok' : 'badge-warn'), textContent: item.visible ? 'Hiển thị' : 'Đang ẩn' }));
          tr.appendChild(stCell);
          const actCell = el('td');
          const rowBtns = el('div', { className: 'btn-row' });
          const editBtn = el('button', { className: 'btn', type: 'button', textContent: isChild ? 'Sửa bài viết' : 'Sửa nhóm' });
          editBtn.onclick = () => startEditMenu(item);
          rowBtns.appendChild(editBtn);
          if (!isChild) {
            const addSubBtn = el('button', { className: 'btn btn-primary', type: 'button', textContent: '+ Thêm menu con' });
            addSubBtn.onclick = () => { populateMenuParentSelect(item.id); resetMenuForm(item.id); document.getElementById('mn-title').focus(); };
            rowBtns.appendChild(addSubBtn);
          }
          const delBtn = el('button', { className: 'btn btn-danger', type: 'button', textContent: 'Xóa' });
          delBtn.onclick = async () => {
            if (!await askConfirm('Xóa mục menu?', 'Xóa "' + item.title + '" khỏi thanh điều hướng' + (!isChild ? ' cùng các menu con bên trong?' : '?'), 'Xóa mục này')) return;
            try {
              await api('/api/v1/admin/menus/' + encodeURIComponent(item.id), { method: 'DELETE' });
              showAlert('Đã xóa mục menu.');
              resetMenuForm('');
              loadMenus();
            } catch (err) { showAlert(err.message, false); }
          };
          rowBtns.appendChild(delBtn);
          actCell.appendChild(rowBtns);
          tr.appendChild(actCell);
          tbody.appendChild(tr);
        };

        for (const group of cachedMenuTree) {
          addRow(group, false);
          for (const child of (group.children || [])) addRow(child, true);
        }
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
      } catch (err) { showAlert(err.message, false); }
    }

    document.getElementById('form-menu').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const editId = document.getElementById('mn-edit-id').value;
        const payload = {
          parentId: document.getElementById('mn-parent').value || null,
          title: document.getElementById('mn-title').value,
          slug: document.getElementById('mn-slug').value,
          sortOrder: Number(document.getElementById('mn-order').value || 0),
          targetUrl: document.getElementById('mn-target').value || null,
          visible: document.getElementById('mn-visible').checked,
          summary: document.getElementById('mn-summary').value,
          articleBody: document.getElementById('mn-body').value
        };
        if (editId) {
          await api('/api/v1/admin/menus/' + encodeURIComponent(editId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showAlert('Đã cập nhật mục menu và bài viết.');
        } else {
          await api('/api/v1/admin/menus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showAlert('Đã tạo mục menu mới.');
        }
        resetMenuForm('');
        loadMenus();
      } catch (err) { showAlert(err.message, false); }
    });

    function loadTab(name) {
      if (name === 'overview') loadOverview();
      if (name === 'projects') { refreshProjectMediaOptions('', []); loadProjects(); }
      if (name === 'menus') loadMenus();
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
  const applyHeaders = (c: Parameters<OperationHandler>[0], nonce: string) => {
    c.header('X-Robots-Tag', 'noindex, nofollow');
    c.header('Content-Security-Policy', buildAdminCsp(nonce));
  };
  return {
    adminLogin: async c => {
      const nonce = generateCspNonce();
      applyHeaders(c, nonce);
      return c.html(renderLoginHtml(nonce), 200);
    },
    adminRoot: async c => {
      const nonce = generateCspNonce();
      applyHeaders(c, nonce);
      const principal = c.get('principal');
      if (principal.kind !== 'HUMAN_ADMIN') {
        return c.html(renderLoginHtml(nonce), 200);
      }
      return c.html(renderAdminShellHtml(principal.subject ?? 'Quản trị viên', nonce), 200);
    }
  };
}
