/**
 * KHÔNG GIAN XANH (KGX) — STUDIO ATELIER ADMIN APPLICATION (/admin)
 * Architectural Monograph & Studio Atelier v3.0
 * Real Server-Side Session + CSRF + RBAC + SQLite Persistence. Zero localStorage Auth.
 */
(function () {
  const CATEGORY_LABELS = {
    'biet-thu': 'Biệt thự',
    'nha-pho': 'Nhà phố',
    'can-ho': 'Căn hộ',
    penthouse: 'Penthouse',
    'thuong-mai': 'Công trình thương mại',
  };

  const ROLE_LABELS = {
    SUPER_ADMIN: 'QUẢN TRỊ TỐI CAO',
    CONTENT_EDITOR: 'BIÊN TẬP NỘI DUNG',
    SALES_CONSULTANT: 'CHUYÊN VIÊN TƯ VẤN',
    VIEWER: 'KIỂM SOÁT VIÊN',
  };

  const LEAD_STATUS_LABELS = {
    New: 'Mới tiếp nhận',
    Contacted: 'Đã liên hệ',
    Qualified: 'Đủ điều kiện khảo sát',
    'Quotation Sent': 'Đã gửi dự toán BOQ',
    Negotiating: 'Đang thương thảo HĐ',
    Won: 'Đã ký hợp đồng',
    Lost: 'Tạm dừng / Huỷ',
  };

  const PROJECT_STATUS_LABELS = {
    PUBLISHED: 'Đang xuất bản',
    DRAFT: 'Bản nháp nội bộ',
    ARCHIVED: 'Lưu trữ hồ sơ',
  };

  const APPT_STATUS_LABELS = {
    Pending: 'Chờ xác nhận',
    Confirmed: 'Đã xác nhận lịch',
    Completed: 'Đã tiếp đón',
    Cancelled: 'Đã huỷ hẹn',
  };

  const MEDIA_CATEGORY_LABELS = {
    'cong-trinh': 'Thực tế công trình',
    'truoc-sau': 'Đối chiếu Trước / Sau',
    'xuong-moc': 'Xưởng mộc 2.500m²',
    'mat-bang': 'Bản vẽ / Mặt bằng',
  };

  const VIEW_TITLES = {
    dashboard: 'TỔNG QUAN VẬN HÀNH',
    projects: 'HỒ SƠ CÔNG TRÌNH',
    media: 'THƯ VIỆN HÌNH ẢNH',
    services: 'DỊCH VỤ CHUYÊN MÔN',
    leads: 'KHÁCH HÀNG & SỔ CÁI CRM',
    appointments: 'LỊCH HẸN VĂN PHÒNG & XƯỞNG',
    estimator: 'ĐỊNH MỨC ĐƠN GIÁ BOQ',
    content: 'NỘI DUNG WEBSITE & SEO',
    users: 'NHÂN SỰ & PHÂN QUYỀN RBAC',
    audit: 'NHẬT KÝ KIỂM TOÁN',
  };

  // Tonal Mineral Architectural Ramp (Zero Rainbow AI Dashboard Colors)
  const TONAL_FOREST_RAMP = ['var(--mineral-forest)', 'var(--mineral-pine)', 'var(--mineral-slate)', 'var(--mineral-walnut)', 'var(--mineral-ochre)', 'var(--mineral-terracotta)', 'var(--mineral-oxide)'];
  const TONAL_SLATE_RAMP = ['var(--mineral-forest)', 'var(--mineral-slate)', 'var(--mineral-pine)', 'var(--mineral-ochre)', 'var(--mineral-walnut)', 'var(--mineral-terracotta)'];

  const state = {
    user: null,
    csrfToken: '',
    currentView: 'dashboard',
    overview: null,
    projects: [],
    projectStatusFilter: 'ALL',
    projectQuery: '',
    media: [],
    services: [],
    leads: [],
    leadStatusFilter: 'ALL',
    leadQuery: '',
    leadSort: 'newest',
    appointments: [],
    estimatorData: null,
    cmsData: null,
    staffUsers: [],
    roles: [],
    auditLogs: [],
  };

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatVnd(n) {
    return Number(n || 0).toLocaleString('vi-VN') + ' đ';
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('vi-VN');
    } catch {
      return String(iso);
    }
  }

  function canEditContent() {
    return (
      state.user &&
      ['SUPER_ADMIN', 'CONTENT_EDITOR'].includes(state.user.roleCode)
    );
  }

  function canManageLeads() {
    return (
      state.user &&
      ['SUPER_ADMIN', 'SALES_CONSULTANT'].includes(state.user.roleCode)
    );
  }

  function isSuperAdmin() {
    return state.user && state.user.roleCode === 'SUPER_ADMIN';
  }

  function showToast(msg, isError = false) {
    const t = document.getElementById('admToast');
    t.textContent = msg;
    t.className = isError ? 'adm-toast error visible' : 'adm-toast visible';
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      t.classList.remove('visible');
    }, 3600);
  }

  async function apiRequest(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && state.csrfToken) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }

    const res = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
    });
    const json = await res.json().catch(() => ({ ok: false }));
    if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/me') {
      showLoginGate();
      throw new Error('Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.');
    }
    if (!res.ok || !json.ok) {
      throw new Error(json.error?.message || `Lỗi thao tác (${res.status})`);
    }
    return json.data;
  }

  // Modal Helpers
  function openModal(title, bodyHtml) {
    document.getElementById('admModalTitle').textContent = title;
    document.getElementById('admModalBody').innerHTML = bodyHtml;
    document.getElementById('admModalBackdrop').classList.add('open');
  }

  function closeModal() {
    document.getElementById('admModalBackdrop').classList.remove('open');
    document.getElementById('admModalBody').innerHTML = '';
  }

  function confirmAction(title, warningText, confirmLabel, onConfirm) {
    openModal(
      title,
      `
      <p style="margin: 0 0 22px; font-size: 14.5px; line-height: 1.7; color: var(--kgx-ink-soft);">${esc(warningText)}</p>
      <div style="display: flex; justify-content: flex-end; gap: 10px; padding-top: 14px; border-top: 1px solid var(--kgx-line);">
        <button type="button" class="adm-btn" id="confirmCancelBtn">Hủy thao tác</button>
        <button type="button" class="adm-btn adm-btn-danger" id="confirmProceedBtn">${esc(confirmLabel)}</button>
      </div>
    `
    );
    document.getElementById('confirmCancelBtn').onclick = closeModal;
    document.getElementById('confirmProceedBtn').onclick = async () => {
      closeModal();
      await onConfirm();
    };
  }

  // =========================================================================
  // 1. AUTHENTICATION & NAVIGATION SHELL
  // =========================================================================
  function showLoginGate() {
    state.user = null;
    state.csrfToken = '';
    document.getElementById('loginScreen').style.display = 'block';
    document.getElementById('adminShell').classList.remove('authenticated');
  }

  async function enterAuthenticatedShell(user, csrfToken) {
    state.user = user;
    state.csrfToken = csrfToken;
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('adminShell').classList.add('authenticated');
    document.getElementById('currentUserName').textContent = user.fullName;
    document.getElementById('currentUserRoleBadge').textContent =
      ROLE_LABELS[user.roleCode] || user.roleName || user.roleCode;

    await loadOverviewData();
    await switchView(state.currentView);
  }

  async function loadOverviewData() {
    try {
      const data = await apiRequest('/api/admin/overview');
      state.overview = data;
      document.getElementById('navCountProjects').textContent = String(
        data.kpis.totalProjects
      );
      document.getElementById('navCountNewLeads').textContent = String(
        data.kpis.newLeads
      );
      document.getElementById('topNewLeadCount').textContent = String(
        data.kpis.newLeads
      );
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function switchView(viewName) {
    state.currentView = viewName;
    document.getElementById('topbarBreadcrumb').textContent =
      VIEW_TITLES[viewName] || viewName.toUpperCase();
    document.getElementById('adminSidebar').classList.remove('mobile-open');

    document.querySelectorAll('.side-nav-btn[data-view]').forEach((btn) => {
      if (btn.getAttribute('data-view') === viewName) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const ws = document.getElementById('adminWorkspace');
    ws.innerHTML = `<div class="panel-card"><span style="font-size:12px; color:var(--kgx-muted);">ĐANG ĐỒNG BỘ DỮ LIỆU PHÂN HỆ TỪ SQLITE...</span></div>`;

    try {
      if (viewName === 'dashboard') {
        await loadOverviewData();
        renderDashboardView();
      } else if (viewName === 'projects') {
        await renderProjectsView();
      } else if (viewName === 'media') {
        await renderMediaView();
      } else if (viewName === 'services') {
        await renderServicesView();
      } else if (viewName === 'leads') {
        await renderLeadsView();
      } else if (viewName === 'appointments') {
        await renderAppointmentsView();
      } else if (viewName === 'estimator') {
        await renderEstimatorView();
      } else if (viewName === 'content') {
        await renderContentView();
      } else if (viewName === 'users') {
        await renderUsersView();
      } else if (viewName === 'audit') {
        await renderAuditView();
      }
    } catch (err) {
      ws.innerHTML = `
        <div class="panel-card" style="border-left: 3px solid var(--status-danger);">
          <h3 style="margin: 0 0 8px; font-size: 22px; color: var(--status-danger);">Giới hạn phân quyền truy cập</h3>
          <p style="margin: 0; color: var(--kgx-muted);">${esc(err.message)}</p>
        </div>
      `;
    }
  }

  // =========================================================================
  // 2. VIEW 01: DASHBOARD OVERVIEW + TONAL ARCHITECTURAL SVG DATAVIZ
  // =========================================================================
  function renderDashboardView() {
    const ws = document.getElementById('adminWorkspace');
    const ov = state.overview;
    if (!ov) return;
    const k = ov.kpis;

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 01 — BẢNG ĐIỀU HÀNH TRUNG TÂM</span>
          <h1 class="atelier-module-title">Tổng quan Hồ sơ Công trình &amp; Chuyển đổi Gia chủ</h1>
          <span class="atelier-module-sub">Xin chào ${esc(state.user.fullName)} • Phân quyền hiện hành: ${esc(ROLE_LABELS[state.user.roleCode] || state.user.roleName)}</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          ${canEditContent() ? `<button type="button" class="adm-btn adm-btn-primary" id="qaAddProjectBtn">+ Thêm công trình mới</button>` : ''}
          ${canEditContent() ? `<button type="button" class="adm-btn" id="qaEditCmsBtn">Biên tập trang chủ</button>` : ''}
          ${canManageLeads() ? `<button type="button" class="adm-btn" id="qaViewLeadsBtn">Hồ sơ mới (${k.newLeads})</button>` : ''}
          ${isSuperAdmin() ? `<button type="button" class="adm-btn" id="qaUpdatePricingBtn">Đơn giá (${esc(k.activePriceVersion)})</button>` : ''}
        </div>
      </header>

      <!-- Shared-Hairline 4x2 Architectural KPI Ledger -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Tổng số công trình</span>
          <span class="kpi-value">${k.totalProjects}</span>
          <span class="kpi-sub">${k.publishedProjects} Xuất bản • ${k.draftProjects} Bản nháp</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Đang hiển thị Public</span>
          <span class="kpi-value" style="color: var(--kgx-green);">${k.publishedProjects}</span>
          <span class="kpi-sub">Đồng bộ trực tiếp lên danh mục dự án</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Hồ sơ Bản nháp</span>
          <span class="kpi-value" style="color: var(--status-warn);">${k.draftProjects}</span>
          <span class="kpi-sub">Đang biên tập / Chờ nghiệm thu ảnh</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Tổng hồ sơ Khách hàng</span>
          <span class="kpi-value">${k.totalLeads}</span>
          <span class="kpi-sub">${k.wonLeads} Hợp đồng thiết kế &amp; thi công đã ký</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Khách hàng mới chờ xử lý</span>
          <span class="kpi-value" style="color: var(--status-info);">${k.newLeads}</span>
          <span class="kpi-sub">Cần kiến trúc sư liên hệ trong ngày</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Yêu cầu từ Khái toán BOQ</span>
          <span class="kpi-value">${k.estimatorLeads}</span>
          <span class="kpi-sub">Đính kèm thông số diện tích &amp; vật liệu</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Lịch hẹn Tư vấn sắp tới</span>
          <span class="kpi-value">${k.upcomingAppointments}</span>
          <span class="kpi-sub">Tại Văn phòng &amp; Nhà xưởng 2.500m²</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Phiên bản Đơn giá BOQ</span>
          <span class="kpi-value kpi-code">${esc(k.activePriceVersion)}</span>
          <span class="kpi-sub">Áp dụng tự động trên Cost Estimator</span>
        </div>
      </div>

      <!-- Tonal Architectural SVG Charts Row -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 24px; margin-bottom: 24px;">
        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Phễu chuyển đổi Hồ sơ Khách hàng</h2>
              <span style="font-size:11px; color:var(--kgx-muted);">NGUỒN: SQLITE LEADS • TỶ TRỌNG THEO TRẠNG THÁI</span>
            </div>
          </div>
          <div id="leadsFunnelSvgWrap"></div>
        </div>

        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Cơ cấu Hồ sơ theo Loại hình Kiến trúc</h2>
              <span style="font-size:11px; color:var(--kgx-muted);">NGUỒN: SQLITE PROJECTS • TOÀN BỘ DANH MỤC</span>
            </div>
          </div>
          <div id="projectsCategorySvgWrap"></div>
        </div>
      </div>

      <!-- Recent Activities & Audit Trail -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 24px;">
        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-header">
            <h2 class="panel-title">Nhật ký Chăm sóc Gia chủ gần đây</h2>
          </div>
          <div class="table-scroll">
            <table class="adm-table">
              <thead><tr><th>Mã hồ sơ</th><th>Phụ trách</th><th>Nội dung cập nhật</th><th>Thời gian</th></tr></thead>
              <tbody>
                ${(ov.recentLeadActivities || [])
                  .map(
                    (a) => `
                  <tr>
                    <td><strong>${esc(a.lead_code)}</strong><br><span style="font-family:var(--font-sans); font-size:12px; color:var(--kgx-muted);">${esc(a.customer_name)}</span></td>
                    <td>${esc(a.actor_name)}</td>
                    <td>${esc(a.note || a.action_type)}</td>
                    <td class="tabular-nums" style="font-size:11.5px; color:var(--kgx-muted);">${esc(formatDateTime(a.created_at))}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-header">
            <h2 class="panel-title">Nhật ký Kiểm toán Hệ thống (Audit Trail)</h2>
          </div>
          <div class="table-scroll">
            <table class="adm-table">
              <thead><tr><th>Thao tác</th><th>Thực thể</th><th>Tài khoản</th><th>Thời gian</th></tr></thead>
              <tbody>
                ${(ov.recentAuditLogs || [])
                  .map(
                    (l) => `
                  <tr>
                    <td><span class="badge badge-info">${esc(l.action)}</span></td>
                    <td style="font-size:12px;">${esc(l.entity_type)}#${esc(l.entity_id)}</td>
                    <td style="font-size:12px;">${esc(l.user_email)}</td>
                    <td class="tabular-nums" style="font-size:11.5px; color:var(--kgx-muted);">${esc(formatDateTime(l.created_at))}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    renderHorizontalBarSvg(
      document.getElementById('leadsFunnelSvgWrap'),
      (ov.charts.leadsByStatus || []).map((r, i) => ({
        label: LEAD_STATUS_LABELS[r.status] || r.status,
        value: Number(r.count),
        color: TONAL_FOREST_RAMP[i % TONAL_FOREST_RAMP.length],
      }))
    );

    renderHorizontalBarSvg(
      document.getElementById('projectsCategorySvgWrap'),
      (ov.charts.projectsByCategory || []).map((r, i) => ({
        label: CATEGORY_LABELS[r.category] || r.category,
        value: Number(r.count),
        color: TONAL_SLATE_RAMP[i % TONAL_SLATE_RAMP.length],
      }))
    );

    const addBtn = document.getElementById('qaAddProjectBtn');
    if (addBtn) {
      addBtn.onclick = async () => {
        await switchView('projects');
        openProjectEditorModal(null);
      };
    }
    const cmsBtn = document.getElementById('qaEditCmsBtn');
    if (cmsBtn) cmsBtn.onclick = () => switchView('content');
    const leadsBtn = document.getElementById('qaViewLeadsBtn');
    if (leadsBtn) leadsBtn.onclick = () => switchView('leads');
    const prcBtn = document.getElementById('qaUpdatePricingBtn');
    if (prcBtn) prcBtn.onclick = () => switchView('estimator');
  }

  function renderHorizontalBarSvg(container, series) {
    if (!container) return;
    if (!series || series.length === 0) {
      container.innerHTML = `<p style="color:var(--kgx-muted); margin:0;">Chưa có dữ liệu thống kê.</p>`;
      return;
    }
    const totalVal = Math.max(
      1,
      series.reduce((acc, s) => acc + s.value, 0)
    );
    const maxVal = Math.max(1, ...series.map((s) => s.value));
    const rowH = 40;
    const svgH = series.length * rowH + 12;
    const svgW = 540;

    container.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; height:auto; display:block;" role="img" aria-label="Biểu đồ thanh ngang thống kê tỷ trọng">
        ${series
          .map((item, idx) => {
            const y = idx * rowH + 8;
            const trackX = 186;
            const barMaxW = 256;
            const w = Math.max(6, Math.round((item.value / maxVal) * barMaxW));
            const pct = Math.round((item.value / totalVal) * 100);
            return `
              <g class="svg-bar-row" data-label="${esc(item.label)}" data-val="${item.value}" data-pct="${pct}" style="cursor:pointer;">
                <text x="0" y="${y + 16}" fill="var(--kgx-charcoal)" font-family="Be Vietnam Pro, sans-serif" font-size="12.5" font-weight="500">${esc(item.label)}</text>
                <rect x="${trackX}" y="${y + 3}" width="${barMaxW}" height="18" rx="0" fill="var(--kgx-limestone)"></rect>
                <rect x="${trackX}" y="${y + 3}" width="${w}" height="18" rx="0" fill="${item.color}"></rect>
                <text x="${trackX + barMaxW + 12}" y="${y + 16}" fill="var(--kgx-charcoal)" font-family="'Be Vietnam Pro', sans-serif" font-size="12" font-weight="600">${item.value} <tspan fill="var(--kgx-muted)" font-weight="400">(${pct}%)</tspan></text>
              </g>
            `;
          })
          .join('')}
      </svg>
    `;

    if (window.UDCharts) {
      const tip = window.UDCharts.createTooltip();
      container.querySelectorAll('.svg-bar-row').forEach((g) => {
        g.addEventListener('mousemove', (e) => {
          tip.show(
            `<strong>${esc(g.getAttribute('data-label'))}</strong>: ${esc(g.getAttribute('data-val'))} hồ sơ (${esc(g.getAttribute('data-pct'))}%)`,
            e.clientX,
            e.clientY
          );
        });
        g.addEventListener('mouseleave', () => tip.hide());
      });
    }
  }

  // =========================================================================
  // 3. VIEW 02: PROJECT MANAGEMENT (Draft -> Preview -> Publish -> Archive)
  // =========================================================================
  async function renderProjectsView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest(
      `/api/admin/projects?status=${encodeURIComponent(state.projectStatusFilter)}&q=${encodeURIComponent(state.projectQuery)}`
    );
    state.projects = data.projects || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 02 — QUẢN LÝ DANH MỤC CÔNG TRÌNH</span>
          <h1 class="atelier-module-title">Hồ sơ Kiến trúc &amp; Nội thất Thực tế</h1>
          <span class="atelier-module-sub">Vòng đời xuất bản chuẩn: Lưu nháp nội bộ → Xem trước chuyên khảo → Xuất bản công khai → Lưu trữ hồ sơ.</span>
        </div>
        ${canEditContent() ? `<button type="button" class="adm-btn adm-btn-primary" id="btnNewProject">+ Thêm hồ sơ công trình</button>` : ''}
      </header>

      <div class="panel-card">
        <div class="toolbar-row">
          <input type="search" id="projSearchInput" class="adm-input" style="min-width: 280px;" placeholder="Tìm tên công trình, mã hồ sơ #KGX, địa điểm..." value="${esc(state.projectQuery)}">
          <select id="projStatusSelect" class="adm-select">
            <option value="ALL" ${state.projectStatusFilter === 'ALL' ? 'selected' : ''}>Tất cả trạng thái hồ sơ</option>
            <option value="PUBLISHED" ${state.projectStatusFilter === 'PUBLISHED' ? 'selected' : ''}>Đang xuất bản (Public)</option>
            <option value="DRAFT" ${state.projectStatusFilter === 'DRAFT' ? 'selected' : ''}>Bản nháp nội bộ (Draft)</option>
            <option value="ARCHIVED" ${state.projectStatusFilter === 'ARCHIVED' ? 'selected' : ''}>Đã lưu trữ (Archived)</option>
          </select>
          <button type="button" class="adm-btn" id="btnFilterProjects">Lọc danh mục</button>
        </div>

        <div class="table-scroll">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Ảnh đại diện</th>
                <th>Mã &amp; Tên hồ sơ công trình</th>
                <th>Loại hình</th>
                <th>Địa điểm</th>
                <th class="num-col">Diện tích</th>
                <th>Trạng thái</th>
                <th>Thao tác biên tập</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.projects.length === 0
                  ? `<tr><td colspan="7" style="text-align:center; padding:32px; color:var(--kgx-muted);">Không tìm thấy hồ sơ công trình phù hợp với bộ lọc.</td></tr>`
                  : state.projects
                      .map((p) => {
                        const badgeCls =
                          p.status === 'PUBLISHED'
                            ? 'badge-published'
                            : p.status === 'DRAFT'
                              ? 'badge-draft'
                              : 'badge-archived';
                        return `
                        <tr>
                          <td>
                            <img src="${esc(p.thumbnailUrl)}" alt="${esc(p.name)}" style="width:76px; height:50px; object-fit:cover; border:1px solid var(--kgx-line);">
                          </td>
                          <td>
                            <span style="font-size:11px; color:var(--kgx-green);">${esc(p.projectCode)}</span>
                            <strong style="display:block; margin-top:2px;">${esc(p.name)}</strong>
                            <span style="font-size:11px; color:var(--kgx-muted);">/du-an/${esc(p.slug)}</span>
                          </td>
                          <td>${esc(CATEGORY_LABELS[p.category] || p.category)}</td>
                          <td>${esc(p.location)}</td>
                          <td class="num-col">${esc(p.areaM2)} m²</td>
                          <td><span class="badge ${badgeCls}">${esc(PROJECT_STATUS_LABELS[p.status] || p.status)}</span></td>
                          <td>
                            <div style="display:flex; flex-wrap:wrap; gap:6px;">
                              <a href="/?previewProject=${encodeURIComponent(p.slug)}" target="_blank" class="adm-btn adm-btn-sm" title="Mở trang chuyên khảo công trình">Xem trang ↗</a>
                              ${
                                canEditContent()
                                  ? `
                                <button type="button" class="adm-btn adm-btn-sm" data-edit-proj="${p.id}">Sửa</button>
                                ${
                                  p.status !== 'PUBLISHED'
                                    ? `<button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-pub-proj="${p.id}">Xuất bản</button>`
                                    : `<button type="button" class="adm-btn adm-btn-sm" data-unpub-proj="${p.id}">Gỡ bài</button>`
                                }
                                ${
                                  p.status !== 'ARCHIVED'
                                    ? `<button type="button" class="adm-btn adm-btn-sm" data-arch-proj="${p.id}">Lưu trữ</button>`
                                    : ''
                                }
                                <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-del-proj="${p.id}">Xóa</button>
                              `
                                  : ''
                              }
                            </div>
                          </td>
                        </tr>
                      `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('btnFilterProjects').onclick = () => {
      state.projectQuery = document.getElementById('projSearchInput').value.trim();
      state.projectStatusFilter = document.getElementById('projStatusSelect').value;
      renderProjectsView();
    };

    const newBtn = document.getElementById('btnNewProject');
    if (newBtn) newBtn.onclick = () => openProjectEditorModal(null);

    ws.querySelectorAll('[data-edit-proj]').forEach((btn) => {
      btn.onclick = () => {
        const p = state.projects.find(
          (x) => x.id === Number(btn.getAttribute('data-edit-proj'))
        );
        if (p) openProjectEditorModal(p);
      };
    });

    ws.querySelectorAll('[data-pub-proj]').forEach((btn) => {
      btn.onclick = async () => {
        const id = Number(btn.getAttribute('data-pub-proj'));
        await apiRequest(`/api/admin/projects/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'PUBLISHED' }),
        });
        showToast('Đã xuất bản hồ sơ công trình lên Giao diện Khách hàng.');
        await loadOverviewData();
        await renderProjectsView();
      };
    });

    ws.querySelectorAll('[data-unpub-proj]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute('data-unpub-proj'));
        confirmAction(
          'Xác nhận Gỡ xuất bản Công trình',
          'Công trình sẽ chuyển về trạng thái Bản nháp nội bộ và tạm ẩn khỏi danh mục công khai trên website.',
          'Gỡ xuất bản',
          async () => {
            await apiRequest(`/api/admin/projects/${id}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'DRAFT' }),
            });
            showToast('Đã chuyển công trình về Bản nháp nội bộ.');
            await loadOverviewData();
            await renderProjectsView();
          }
        );
      };
    });

    ws.querySelectorAll('[data-arch-proj]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute('data-arch-proj'));
        confirmAction(
          'Xác nhận Lưu trữ Hồ sơ',
          'Hồ sơ công trình sẽ chuyển vào kho lưu trữ và ẩn khỏi danh sách hiển thị công khai.',
          'Lưu trữ hồ sơ',
          async () => {
            await apiRequest(`/api/admin/projects/${id}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'ARCHIVED' }),
            });
            showToast('Đã chuyển công trình vào kho lưu trữ.');
            await loadOverviewData();
            await renderProjectsView();
          }
        );
      };
    });

    ws.querySelectorAll('[data-del-proj]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute('data-del-proj'));
        confirmAction(
          'Xác nhận Xóa vĩnh viễn Hồ sơ Công trình',
          'Hành động này sẽ xóa hoàn toàn công trình và danh sách hình ảnh đính kèm khỏi cơ sở dữ liệu SQLite. Bạn có chắc chắn muốn tiếp tục?',
          'Xóa vĩnh viễn',
          async () => {
            await apiRequest(`/api/admin/projects/${id}`, { method: 'DELETE' });
            showToast('Đã xóa hồ sơ công trình.');
            await loadOverviewData();
            await renderProjectsView();
          }
        );
      };
    });
  }

  function openProjectEditorModal(proj) {
    const isEdit = Boolean(proj);
    openModal(
      isEdit ? `Biên tập Hồ sơ Công trình: ${proj.projectCode}` : 'Khởi tạo Hồ sơ Công trình Mới',
      `
      <form id="projectEditorForm" style="display:grid; gap:14px;">
        <div style="display:grid; grid-template-columns: 2fr 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">Tên công trình *</label>
            <input type="text" id="peName" class="adm-input" style="width:100%;" required value="${esc(proj?.name || '')}">
          </div>
          <div>
            <label class="adm-label">Mã hồ sơ</label>
            <input type="text" id="peCode" class="adm-input" style="width:100%;" placeholder="Tự động cấp mã" value="${esc(proj?.projectCode || '')}">
          </div>
          <div>
            <label class="adm-label">Trạng thái xuất bản</label>
            <select id="peStatus" class="adm-select" style="width:100%;">
              <option value="DRAFT" ${proj?.status === 'DRAFT' || !isEdit ? 'selected' : ''}>Bản nháp nội bộ (Draft)</option>
              <option value="PUBLISHED" ${proj?.status === 'PUBLISHED' ? 'selected' : ''}>Đang xuất bản (Public)</option>
              <option value="ARCHIVED" ${proj?.status === 'ARCHIVED' ? 'selected' : ''}>Lưu trữ hồ sơ (Archived)</option>
            </select>
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">Loại hình kiến trúc *</label>
            <select id="peCategory" class="adm-select" style="width:100%;">
              ${Object.entries(CATEGORY_LABELS)
                .map(
                  ([k, label]) =>
                    `<option value="${k}" ${proj?.category === k ? 'selected' : ''}>${esc(label)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label class="adm-label">Địa điểm *</label>
            <input type="text" id="peLocation" class="adm-input" style="width:100%;" required value="${esc(proj?.location || 'TP. Hồ Chí Minh')}">
          </div>
          <div>
            <label class="adm-label">Diện tích sàn (m²) *</label>
            <input type="number" id="peArea" class="adm-input" style="width:100%;" required value="${esc(proj?.areaM2 || 240)}">
          </div>
          <div>
            <label class="adm-label">Năm bàn giao</label>
            <input type="number" id="peYear" class="adm-input" style="width:100%;" value="${esc(proj?.completionYear || 2026)}">
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">Đường dẫn Ảnh đại diện (Thumbnail URL) *</label>
            <input type="text" id="peThumb" class="adm-input" style="width:100%;" required value="${esc(proj?.thumbnailUrl || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80')}">
          </div>
          <div>
            <label class="adm-label">Hiện trạng thi công</label>
            <input type="text" id="peCompStatus" class="adm-input" style="width:100%;" value="${esc(proj?.completionStatus || 'Đã bàn giao')}">
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">URL Ảnh Hiện trạng Trước (Khác biệt hoàn toàn ảnh Sau)</label>
            <input type="text" id="peBefore" class="adm-input" style="width:100%;" value="${esc(proj?.beforeImageUrl || '')}">
          </div>
          <div>
            <label class="adm-label">URL Ảnh Thực tế Bàn giao Sau</label>
            <input type="text" id="peAfter" class="adm-input" style="width:100%;" value="${esc(proj?.afterImageUrl || '')}">
          </div>
        </div>

        <div>
          <label class="adm-label">Tóm tắt biên tập (Hiển thị tại thẻ dự án)</label>
          <input type="text" id="peSummary" class="adm-input" style="width:100%;" value="${esc(proj?.summary || '')}">
        </div>

        <div>
          <label class="adm-label">Thuyết minh tổng quan công trình</label>
          <textarea id="peDesc" class="adm-textarea">${esc(proj?.description || '')}</textarea>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">Ý tưởng không gian &amp; Vi khí hậu</label>
            <textarea id="peConcept" class="adm-textarea">${esc(proj?.designConcept || '')}</textarea>
          </div>
          <div>
            <label class="adm-label">Bảng vật liệu &amp; Chế tác mộc</label>
            <textarea id="peMaterials" class="adm-textarea">${esc(proj?.materials || '')}</textarea>
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
          <div>
            <label class="adm-label">Tiêu đề SEO (Meta Title)</label>
            <input type="text" id="peMetaTitle" class="adm-input" style="width:100%;" value="${esc(proj?.metaTitle || '')}">
          </div>
          <div style="display:flex; align-items:center; gap:18px; padding-top:20px;">
            <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:13px;">
              <input type="checkbox" id="peFloorPublic" ${proj?.floorPlanPublic !== false ? 'checked' : ''}>
              <span>Cho phép công bố Mặt bằng</span>
            </label>
            <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:13px;">
              <input type="checkbox" id="peFeatured" ${proj?.featured ? 'checked' : ''}>
              <span>Đưa lên Hero tiêu biểu</span>
            </label>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:14px; border-top:1px solid var(--kgx-line);">
          <button type="button" class="adm-btn" id="peCancelBtn">Hủy</button>
          <button type="submit" class="adm-btn adm-btn-primary">${isEdit ? 'Lưu cập nhật hồ sơ' : 'Khởi tạo công trình'}</button>
        </div>
      </form>
    `
    );

    document.getElementById('peCancelBtn').onclick = closeModal;
    document.getElementById('projectEditorForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const payload = {
          name: document.getElementById('peName').value.trim(),
          projectCode: document.getElementById('peCode').value.trim(),
          status: document.getElementById('peStatus').value,
          category: document.getElementById('peCategory').value,
          location: document.getElementById('peLocation').value.trim(),
          areaM2: Number(document.getElementById('peArea').value),
          completionYear: Number(document.getElementById('peYear').value),
          thumbnailUrl: document.getElementById('peThumb').value.trim(),
          completionStatus: document.getElementById('peCompStatus').value.trim(),
          beforeImageUrl: document.getElementById('peBefore').value.trim(),
          afterImageUrl: document.getElementById('peAfter').value.trim(),
          summary: document.getElementById('peSummary').value.trim(),
          description: document.getElementById('peDesc').value.trim(),
          designConcept: document.getElementById('peConcept').value.trim(),
          materials: document.getElementById('peMaterials').value.trim(),
          metaTitle: document.getElementById('peMetaTitle').value.trim(),
          floorPlanPublic: document.getElementById('peFloorPublic').checked,
          featured: document.getElementById('peFeatured').checked,
        };

        if (isEdit) {
          await apiRequest(`/api/admin/projects/${proj.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          showToast('Đã lưu cập nhật hồ sơ công trình.');
        } else {
          await apiRequest('/api/admin/projects', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          showToast('Đã khởi tạo hồ sơ công trình mới.');
        }
        closeModal();
        await loadOverviewData();
        await renderProjectsView();
      } catch (err) {
        showToast(err.message, true);
      }
    };
  }

  // =========================================================================
  // 4. VIEW 03: MEDIA LIBRARY (Multi-upload, WebP Optimization, Safe Check)
  // =========================================================================
  async function renderMediaView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/media');
    state.media = data.media || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 03 — LƯU TRỮ TƯ LIỆU HÌNH ẢNH</span>
          <h1 class="atelier-module-title">Thư viện Nhiếp ảnh Kiến trúc &amp; Hiện trường</h1>
          <span class="atelier-module-sub">Tự động chuyển đổi định dạng nén WebP và kiểm tra chữ ký nhị phân (Magic-Byte) ngăn chặn tệp độc hại.</span>
        </div>
      </header>

      ${
        canEditContent()
          ? `
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">Tải tư liệu hình ảnh mới</h2>
        </div>
        <form id="mediaUploadForm" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:12px; align-items:end;">
          <div>
            <label class="adm-label">Chọn tệp ảnh (JPG / PNG / WebP / AVIF) *</label>
            <input type="file" id="mediaFilesInput" class="adm-input" style="width:100%;" accept="image/jpeg,image/png,image/webp,image/avif" multiple required>
          </div>
          <div>
            <label class="adm-label">Mô tả ảnh (Alt Text chuẩn SEO &amp; trợ năng) *</label>
            <input type="text" id="mediaAltInput" class="adm-input" style="width:100%;" placeholder="VD: Phòng khách biệt thự gỗ Óc Chó Thảo Điền" required>
          </div>
          <div>
            <label class="adm-label">Nhóm tư liệu</label>
            <select id="mediaCatInput" class="adm-select" style="width:100%;">
              <option value="cong-trinh">Thực tế công trình</option>
              <option value="truoc-sau">Đối chiếu Trước / Sau</option>
              <option value="xuong-moc">Xưởng mộc 2.500m²</option>
              <option value="mat-bang">Bản vẽ / Mặt bằng</option>
            </select>
          </div>
          <button type="submit" class="adm-btn adm-btn-primary">Tải lên &amp; Nén WebP</button>
        </form>
      </div>`
          : ''
      }

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">Danh mục Tư liệu Đã lưu trữ (${state.media.length} tệp)</h2>
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px;">
          ${state.media
            .map(
              (m) => `
            <div style="border:1px solid var(--kgx-line); background:var(--kgx-paper); display:flex; flex-direction:column; justify-content:space-between;">
              <div>
                <div style="aspect-ratio:16/10; background:var(--kgx-limestone); overflow:hidden; border-bottom:1px solid var(--kgx-line);">
                  <img src="${esc(m.url)}" alt="${esc(m.alt_text)}" style="width:100%; height:100%; object-fit:cover;">
                </div>
                <div style="padding:14px;">
                  <span class="badge badge-info" style="margin-bottom:8px;">${esc(MEDIA_CATEGORY_LABELS[m.category] || m.category)}</span>
                  <strong style="display:block; font-size:13px; word-break:break-all;">${esc(m.filename)}</strong>
                  <span class="tabular-nums" style="font-size:11px; color:var(--kgx-muted); display:block; margin-top:4px;">
                    ${esc(m.width)}×${esc(m.height)}px • ${Math.round(Number(m.file_size || 0) / 1024)} KB
                  </span>
                  <p style="font-size:12px; color:var(--kgx-muted); margin:6px 0 0;">Alt: ${esc(m.alt_text)}</p>
                </div>
              </div>
              <div style="padding:10px 14px; border-top:1px solid var(--kgx-line-subtle); display:flex; gap:6px; justify-content:space-between;">
                <button type="button" class="adm-btn adm-btn-sm" data-copy-url="${esc(m.url)}">Sao chép URL</button>
                ${
                  canEditContent()
                    ? `<button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-del-media="${m.id}">Xóa tệp</button>`
                    : ''
                }
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    const upForm = document.getElementById('mediaUploadForm');
    if (upForm) {
      upForm.onsubmit = async (e) => {
        e.preventDefault();
        const files = Array.from(document.getElementById('mediaFilesInput').files || []);
        const altBase = document.getElementById('mediaAltInput').value.trim();
        const cat = document.getElementById('mediaCatInput').value;
        if (!files.length) return;

        try {
          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const info = await compressImageToWebpOrBase64(f);
            await apiRequest('/api/admin/media', {
              method: 'POST',
              body: JSON.stringify({
                filename: info.filename,
                dataBase64: info.dataUrl,
                width: info.width,
                height: info.height,
                altText: files.length > 1 ? `${altBase} (${i + 1})` : altBase,
                category: cat,
              }),
            });
          }
          showToast(`Đã tải lên và tối ưu thành công ${files.length} ảnh.`);
          await renderMediaView();
        } catch (err) {
          showToast(err.message, true);
        }
      };
    }

    ws.querySelectorAll('[data-copy-url]').forEach((btn) => {
      btn.onclick = async () => {
        const url = btn.getAttribute('data-copy-url');
        try {
          await navigator.clipboard.writeText(url);
          showToast('Đã sao chép đường dẫn ảnh vào bộ nhớ tạm.');
        } catch {
          showToast(url);
        }
      };
    });

    ws.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.getAttribute('data-del-media'));
        confirmAction(
          'Xác nhận Xóa Tư liệu Hình ảnh',
          'Bạn có chắc chắn muốn xóa tệp hình ảnh này khỏi Thư viện Media?',
          'Xóa tệp ảnh',
          async () => {
            await apiRequest(`/api/admin/media/${id}`, { method: 'DELETE' });
            showToast('Đã xóa ảnh khỏi thư viện.');
            await renderMediaView();
          }
        );
      };
    });
  }

  function compressImageToWebpOrBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không thể đọc tệp từ máy tính.'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result);
        const img = new Image();
        img.onerror = () => {
          resolve({
            filename: file.name,
            dataUrl: rawDataUrl,
            width: 0,
            height: 0,
          });
        };
        img.onload = () => {
          const maxDim = 1600;
          let w = img.naturalWidth;
          let h = img.naturalHeight;
          if (w > maxDim) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const webpUrl = canvas.toDataURL('image/webp', 0.84);
          const useWebp = webpUrl.startsWith('data:image/webp');
          resolve({
            filename: useWebp
              ? file.name.replace(/\.[^.]+$/, '') + '.webp'
              : file.name,
            dataUrl: useWebp ? webpUrl : rawDataUrl,
            width: w,
            height: h,
          });
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // 5. VIEW 04: SERVICES MANAGEMENT
  // =========================================================================
  async function renderServicesView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/services');
    state.services = data.services || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 04 — NĂNG LỰC THỰC HÀNH CHUYÊN MÔN</span>
          <h1 class="atelier-module-title">Quản trị 06 Nhóm Dịch vụ Kiến trúc &amp; Nội thất</h1>
          <span class="atelier-module-sub">Đồng bộ nội dung trang chuyên khảo dịch vụ (/dich-vu/:slug), quy trình triển khai và danh mục hồ sơ bàn giao.</span>
        </div>
      </header>

      <div class="panel-card">
        <div class="table-scroll">
          <table class="adm-table">
            <thead>
              <tr><th>Mã thứ tự</th><th>Tên dịch vụ &amp; Đường dẫn</th><th>Tóm tắt chuyên môn</th><th>Trạng thái</th><th>Thao tác</th></tr>
            </thead>
            <tbody>
              ${state.services
                .map(
                  (s) => `
                <tr>
                  <td>${esc(s.numeralCode)} (#${s.displayOrder})</td>
                  <td><strong>${esc(s.title)}</strong><br><span style="font-size:11px; color:var(--kgx-muted);">/dich-vu/${esc(s.slug)}</span></td>
                  <td style="max-width:440px;">${esc(s.shortSummary)}</td>
                  <td><span class="badge ${s.status === 'PUBLISHED' ? 'badge-published' : 'badge-draft'}">${esc(PROJECT_STATUS_LABELS[s.status] || s.status)}</span></td>
                  <td>
                    <div style="display:flex; gap:6px;">
                      <a href="/dich-vu/${encodeURIComponent(s.slug)}" target="_blank" class="adm-btn adm-btn-sm">Xem trang ↗</a>
                      ${canEditContent() ? `<button type="button" class="adm-btn adm-btn-sm" data-edit-svc="${s.id}">Biên tập</button>` : ''}
                    </div>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    ws.querySelectorAll('[data-edit-svc]').forEach((btn) => {
      btn.onclick = () => {
        const s = state.services.find(
          (x) => x.id === Number(btn.getAttribute('data-edit-svc'))
        );
        if (!s) return;
        openModal(
          `Biên tập Dịch vụ: ${s.title}`,
          `
          <form id="svcEditForm" style="display:grid; gap:14px;">
            <div style="display:grid; grid-template-columns: 2fr 1fr 1fr; gap:12px;">
              <div><label class="adm-label">Tiêu đề dịch vụ</label><input id="svTitle" class="adm-input" style="width:100%;" value="${esc(s.title)}" required></div>
              <div><label class="adm-label">Thứ tự hiển thị</label><input type="number" id="svOrder" class="adm-input" style="width:100%;" value="${s.displayOrder}"></div>
              <div>
                <label class="adm-label">Trạng thái</label>
                <select id="svStatus" class="adm-select" style="width:100%;">
                  <option value="PUBLISHED" ${s.status === 'PUBLISHED' ? 'selected' : ''}>Đang xuất bản</option>
                  <option value="DRAFT" ${s.status === 'DRAFT' ? 'selected' : ''}>Bản nháp</option>
                </select>
              </div>
            </div>
            <div><label class="adm-label">Tóm tắt ngắn</label><input id="svShort" class="adm-input" style="width:100%;" value="${esc(s.shortSummary)}"></div>
            <div><label class="adm-label">Thuyết minh chi tiết</label><textarea id="svDesc" class="adm-textarea">${esc(s.description)}</textarea></div>
            <div><label class="adm-label">Quy trình triển khai (Mỗi bước 1 dòng)</label><textarea id="svProcess" class="adm-textarea">${esc((s.processSteps || []).join('\n'))}</textarea></div>
            <div><label class="adm-label">Hồ sơ &amp; Sản phẩm bàn giao (Mỗi mục 1 dòng)</label><textarea id="svDeliv" class="adm-textarea">${esc((s.deliverables || []).join('\n'))}</textarea></div>
            <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:12px; border-top:1px solid var(--kgx-line);">
              <button type="button" class="adm-btn" id="svCancel">Hủy</button>
              <button type="submit" class="adm-btn adm-btn-primary">Lưu cập nhật dịch vụ</button>
            </div>
          </form>
        `
        );
        document.getElementById('svCancel').onclick = closeModal;
        document.getElementById('svcEditForm').onsubmit = async (ev) => {
          ev.preventDefault();
          await apiRequest(`/api/admin/services/${s.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              title: document.getElementById('svTitle').value.trim(),
              displayOrder: Number(document.getElementById('svOrder').value),
              status: document.getElementById('svStatus').value,
              shortSummary: document.getElementById('svShort').value.trim(),
              description: document.getElementById('svDesc').value.trim(),
              processSteps: document
                .getElementById('svProcess')
                .value.split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
              deliverables: document
                .getElementById('svDeliv')
                .value.split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
            }),
          });
          closeModal();
          showToast('Đã cập nhật hồ sơ dịch vụ chuyên môn.');
          await renderServicesView();
        };
      };
    });
  }

  // =========================================================================
  // 6. VIEW 05: LEADS / CRM MANAGEMENT & CSV EXPORT
  // =========================================================================
  async function renderLeadsView() {
    const ws = document.getElementById('adminWorkspace');
    const [leadData, userData] = await Promise.all([
      apiRequest(
        `/api/admin/leads?status=${encodeURIComponent(state.leadStatusFilter)}&q=${encodeURIComponent(state.leadQuery)}&sort=${encodeURIComponent(state.leadSort)}`
      ),
      apiRequest('/api/admin/users'),
    ]);
    state.leads = leadData.leads || [];
    state.staffUsers = userData.users || [];

    const statuses = [
      'New',
      'Contacted',
      'Qualified',
      'Quotation Sent',
      'Negotiating',
      'Won',
      'Lost',
    ];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 05 — SỔ CÁI KHÁCH HÀNG TIỀM NĂNG (CRM)</span>
          <h1 class="atelier-module-title">Quản lý Yêu cầu Tư vấn &amp; Snapshot Dự toán</h1>
          <span class="atelier-module-sub">Lưu vết bất biến lịch sử trao đổi và bảo toàn phiên bản đơn giá Khái toán BOQ tại thời điểm Gia chủ gửi yêu cầu.</span>
        </div>
        ${
          canManageLeads()
            ? `<a href="/api/admin/leads/export.csv" class="adm-btn adm-btn-primary">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <path d="M8 2v8.5M4.5 7.5L8 11l3.5-3.5M2.5 13.5h11"/>
                </svg>
                <span>Xuất báo cáo CSV</span>
              </a>`
            : ''
        }
      </header>

      <div class="panel-card">
        <div class="toolbar-row">
          <input type="search" id="leadSearchInput" class="adm-input" style="min-width: 260px;" placeholder="Tìm họ tên Gia chủ, số điện thoại, mã LEAD..." value="${esc(state.leadQuery)}">
          <select id="leadStatusSelect" class="adm-select">
            <option value="ALL">Tất cả giai đoạn tư vấn</option>
            ${statuses
              .map(
                (st) =>
                  `<option value="${st}" ${state.leadStatusFilter === st ? 'selected' : ''}>${esc(LEAD_STATUS_LABELS[st] || st)}</option>`
              )
              .join('')}
          </select>
          <select id="leadSortSelect" class="adm-select">
            <option value="newest" ${state.leadSort === 'newest' ? 'selected' : ''}>Mới tiếp nhận trước</option>
            <option value="budget_desc" ${state.leadSort === 'budget_desc' ? 'selected' : ''}>Ngân sách dự kiến cao → thấp</option>
            <option value="oldest" ${state.leadSort === 'oldest' ? 'selected' : ''}>Cũ nhất trước</option>
          </select>
          <button type="button" class="adm-btn" id="btnFilterLeads">Lọc sổ cái</button>
        </div>

        <div class="table-scroll">
          <table class="adm-table">
            <thead>
              <tr>
                <th>Mã hồ sơ</th>
                <th>Gia chủ &amp; Liên hệ</th>
                <th>Khu vực &amp; Phạm vi</th>
                <th class="num-col">Ngân sách dự kiến</th>
                <th>Phụ trách</th>
                <th>Giai đoạn</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.leads.length === 0
                  ? `<tr><td colspan="7" style="text-align:center; padding:32px; color:var(--kgx-muted);">Không có hồ sơ khách hàng khớp bộ lọc.</td></tr>`
                  : state.leads
                      .map((l) => {
                        const bCls =
                          l.status === 'New'
                            ? 'badge-new'
                            : l.status === 'Won'
                              ? 'badge-won'
                              : l.status === 'Lost'
                                ? 'badge-lost'
                                : 'badge-warn';
                        return `
                        <tr>
                          <td>
                            <strong>${esc(l.lead_code)}</strong><br>
                            <span style="font-size:11px; color:var(--kgx-muted);">${esc(formatDateTime(l.created_at))}</span>
                          </td>
                          <td>
                            <strong>${esc(l.customer_name)}</strong><br>
                            <span class="tabular-nums" style="font-size:12px;">${esc(l.phone)}</span>
                            ${l.email ? `<br><span style="font-size:11.5px; color:var(--kgx-muted);">${esc(l.email)}</span>` : ''}
                          </td>
                          <td>
                            <strong>${esc(l.project_type)}</strong> — ${esc(l.project_location)}<br>
                            <span style="font-size:12px; color:var(--kgx-muted);">${esc(l.service_interest)}</span>
                          </td>
                          <td class="num-col">
                            ${l.estimated_budget_vnd > 0 ? formatVnd(l.estimated_budget_vnd) : '—'}
                            ${l.price_version_code ? `<br><span style="font-size:11px; color:var(--kgx-green);">${esc(l.price_version_code)}</span>` : ''}
                          </td>
                          <td>${esc(l.assigned_name || 'Chưa phân công')}</td>
                          <td><span class="badge ${bCls}">${esc(LEAD_STATUS_LABELS[l.status] || l.status)}</span></td>
                          <td>
                            <button type="button" class="adm-btn adm-btn-sm" data-open-lead="${l.id}">Xem hồ sơ</button>
                          </td>
                        </tr>
                      `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('btnFilterLeads').onclick = () => {
      state.leadQuery = document.getElementById('leadSearchInput').value.trim();
      state.leadStatusFilter = document.getElementById('leadStatusSelect').value;
      state.leadSort = document.getElementById('leadSortSelect').value;
      renderLeadsView();
    };

    ws.querySelectorAll('[data-open-lead]').forEach((btn) => {
      btn.onclick = () => openLeadDetailModal(Number(btn.getAttribute('data-open-lead')));
    });
  }

  async function openLeadDetailModal(leadId) {
    const data = await apiRequest(`/api/admin/leads/${leadId}`);
    const l = data.lead;
    const snap = l.estimatorSnapshot;
    const statuses = [
      'New',
      'Contacted',
      'Qualified',
      'Quotation Sent',
      'Negotiating',
      'Won',
      'Lost',
    ];

    openModal(
      `Hồ sơ Gia chủ ${l.lead_code} — ${l.customer_name}`,
      `
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 22px;">
        <div>
          <div style="padding:16px; background:var(--kgx-paper); border:1px solid var(--kgx-line); margin-bottom:16px; font-size:13.5px; display:grid; gap:7px;">
            <div><strong>Gia chủ:</strong> ${esc(l.customer_name)}</div>
            <div><strong>Điện thoại:</strong> <span class="tabular-nums">${esc(l.phone)}</span></div>
            <div><strong>Email:</strong> ${esc(l.email || 'Không cung cấp')}</div>
            <div><strong>Khu vực &amp; Loại hình:</strong> ${esc(l.project_location)} • ${esc(l.project_type)}</div>
            <div><strong>Phạm vi quan tâm:</strong> ${esc(l.service_interest)}</div>
            <div><strong>Đề bài ban đầu:</strong> ${esc(l.message || '—')}</div>
          </div>

          ${
            snap
              ? `
            <div style="padding:16px; background:var(--status-success-bg); border:1px solid var(--kgx-green-border-soft); margin-bottom:16px; font-size:13px;">
              <strong style="color:var(--kgx-green); display:block; margin-bottom:6px; font-size:11.5px; letter-spacing:0.06em;">
                SNAPSHOT KHÁI TOÁN BOQ (${esc(snap.versionCode || l.price_version_code)})
              </strong>
              <div>Cấu hình: ${esc(snap.inputs?.projectTypeLabel || snap.projectType)} • <strong>${esc(snap.inputs?.areaM2 || snap.areaM2)} m²</strong></div>
              <div>Phong cách &amp; Vật liệu: ${esc(snap.inputs?.styleLabel || snap.style)} • ${esc(snap.inputs?.materialGradeLabel || snap.materialGrade)}</div>
              <div class="tabular-nums" style="margin-top:8px;">Tổng dự kiến lúc gửi: <strong>${formatVnd(l.estimated_budget_vnd)}</strong></div>
            </div>
          `
              : ''
          }

          ${
            canManageLeads()
              ? `
            <form id="leadUpdateForm" style="display:grid; gap:12px; padding-top:12px; border-top:1px solid var(--kgx-line);">
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
                <div>
                  <label class="adm-label">Giai đoạn tư vấn</label>
                  <select id="luStatus" class="adm-select" style="width:100%;">
                    ${statuses.map((st) => `<option value="${st}" ${l.status === st ? 'selected' : ''}>${esc(LEAD_STATUS_LABELS[st] || st)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="adm-label">Chuyên viên phụ trách</label>
                  <select id="luAssignee" class="adm-select" style="width:100%;">
                    <option value="">-- Chưa phân công --</option>
                    ${state.staffUsers
                      .map(
                        (u) =>
                          `<option value="${u.id}" ${Number(l.assigned_to) === Number(u.id) ? 'selected' : ''}>${esc(u.full_name)}</option>`
                      )
                      .join('')}
                  </select>
                </div>
              </div>
              <div>
                <label class="adm-label">Ghi thêm Nhật ký trao đổi mới (Bất biến)</label>
                <textarea id="luActivityNote" class="adm-textarea" placeholder="VD: Đã liên hệ tư vấn mặt bằng sơ bộ, hẹn Thứ Bảy tham quan xưởng mộc..."></textarea>
              </div>
              <button type="submit" class="adm-btn adm-btn-primary">Cập nhật &amp; Lưu nhật ký</button>
            </form>
          `
              : `<p style="font-size:12.5px; color:var(--kgx-muted);">Tài khoản của bạn ở chế độ Chỉ xem.</p>`
          }
        </div>

        <div>
          <span class="adm-label" style="margin-bottom:10px;">Lịch sử Chăm sóc Bất biến (${(l.activities || []).length} bản ghi)</span>
          <div style="display:grid; gap:10px; max-height:440px; overflow-y:auto;">
            ${(l.activities || [])
              .map(
                (a) => `
              <div style="padding:12px 14px; border:1px solid var(--kgx-line); border-left:2.5px solid var(--kgx-green); background:var(--kgx-paper); font-size:13px;">
                <div style="display:flex; justify-content:space-between; font-family:var(--font-sans); font-size:11px; color:var(--kgx-muted);">
                  <span>${esc(a.actor_name)} • ${esc(a.action_type)}</span>
                  <span class="tabular-nums">${esc(formatDateTime(a.created_at))}</span>
                </div>
                <div style="margin-top:6px; line-height:1.6;">${esc(a.note)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `
    );

    const form = document.getElementById('leadUpdateForm');
    if (form) {
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        await apiRequest(`/api/admin/leads/${leadId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: document.getElementById('luStatus').value,
            assignedTo: document.getElementById('luAssignee').value || null,
            activityNote: document.getElementById('luActivityNote').value.trim(),
          }),
        });
        showToast('Đã cập nhật giai đoạn tư vấn và ghi nhận lịch sử.');
        await loadOverviewData();
        await openLeadDetailModal(leadId);
        await renderLeadsView();
      };
    }
  }

  // =========================================================================
  // 7. VIEW 06: APPOINTMENTS MANAGEMENT
  // =========================================================================
  async function renderAppointmentsView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/appointments');
    state.appointments = data.appointments || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 06 — ĐIỀU PHỐI LỊCH TIẾP ĐÓN GIA CHỦ</span>
          <h1 class="atelier-module-title">Lịch hẹn Tư vấn Văn phòng &amp; Xưởng 2.500m²</h1>
          <span class="atelier-module-sub">Quản lý lịch làm việc trực tiếp cùng Kiến trúc sư chủ trì tại TP.HCM, Vũng Tàu và Đà Nẵng.</span>
        </div>
      </header>

      <div class="panel-card">
        <div class="table-scroll">
          <table class="adm-table">
            <thead><tr><th>Gia chủ</th><th>Điện thoại</th><th>Địa điểm tiếp đón</th><th>Ngày &amp; Khung giờ</th><th>Trạng thái</th><th>Cập nhật</th></tr></thead>
            <tbody>
              ${state.appointments
                .map(
                  (a) => `
                <tr>
                  <td><strong>${esc(a.customer_name)}</strong><br><span style="font-size:12px; color:var(--kgx-muted);">${esc(a.notes || '')}</span></td>
                  <td class="tabular-nums">${esc(a.phone)}</td>
                  <td>${esc(a.office_location)}</td>
                  <td class="tabular-nums">${esc(a.preferred_date)} (${esc(a.preferred_slot)})</td>
                  <td><span class="badge ${a.status === 'Confirmed' || a.status === 'Completed' ? 'badge-published' : a.status === 'Cancelled' ? 'badge-lost' : 'badge-warn'}">${esc(APPT_STATUS_LABELS[a.status] || a.status)}</span></td>
                  <td>
                    ${
                      canManageLeads()
                        ? `
                      <select class="adm-select" data-appt-status="${a.id}" style="min-height:34px; padding:4px 10px; font-size:12.5px;">
                        ${['Pending', 'Confirmed', 'Completed', 'Cancelled']
                          .map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${esc(APPT_STATUS_LABELS[st] || st)}</option>`)
                          .join('')}
                      </select>
                    `
                        : 'Chỉ xem'
                    }
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    ws.querySelectorAll('[data-appt-status]').forEach((sel) => {
      sel.onchange = async () => {
        const id = Number(sel.getAttribute('data-appt-status'));
        await apiRequest(`/api/admin/appointments/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: sel.value }),
        });
        showToast('Đã cập nhật trạng thái lịch hẹn tư vấn.');
        await loadOverviewData();
        await renderAppointmentsView();
      };
    });
  }

  // =========================================================================
  // 8. VIEW 07: COST ESTIMATOR MANAGEMENT & PRICE VERSIONING
  // =========================================================================
  async function renderEstimatorView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/estimator');
    state.estimatorData = data;
    const v = data.activeVersion;

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 07 — QUẢN TRỊ ĐỊNH MỨC ĐƠN GIÁ BOQ</span>
          <h1 class="atelier-module-title">Bảng Đơn giá Khái toán — Phiên bản <span style="font-size:0.78em; color:var(--kgx-green);">${esc(v.versionCode)}</span></h1>
          <span class="atelier-module-sub">Khi phát hành phiên bản đơn giá mới, hệ thống tự động cấp mã phiên bản kế tiếp kèm Audit Log; các hồ sơ Lead cũ giữ nguyên Snapshot cũ.</span>
        </div>
      </header>

      <div class="panel-card">
        <form id="estimatorVersionForm" style="display:grid; gap:20px;">
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap:12px;">
            <div>
              <label class="adm-label">Phí cơ sở cố định (VNĐ)</label>
              <input type="number" id="evBaseFee" class="adm-input tabular-nums" style="width:100%;" value="${v.baseFeeVnd}" ${!isSuperAdmin() ? 'disabled' : ''}>
            </div>
            <div>
              <label class="adm-label">Đơn giá Thiết kế chuẩn / m²</label>
              <input type="number" id="evDesignRate" class="adm-input tabular-nums" style="width:100%;" value="${v.baseDesignPerM2}" ${!isSuperAdmin() ? 'disabled' : ''}>
            </div>
            <div>
              <label class="adm-label">Đơn giá Thi công chuẩn / m²</label>
              <input type="number" id="evBuildRate" class="adm-input tabular-nums" style="width:100%;" value="${v.baseBuildPerM2}" ${!isSuperAdmin() ? 'disabled' : ''}>
            </div>
            <div>
              <label class="adm-label">Khấu trừ phí TK Trọn gói (%)</label>
              <input type="number" id="evDiscountPct" class="adm-input tabular-nums" style="width:100%;" min="0" max="100" value="${v.turnkeyDiscountPct}" ${!isSuperAdmin() ? 'disabled' : ''}>
            </div>
            <div>
              <label class="adm-label">Ngày hiệu lực</label>
              <input type="date" id="evEffDate" class="adm-input tabular-nums" style="width:100%;" value="${esc(v.effectiveDate)}" ${!isSuperAdmin() ? 'disabled' : ''}>
            </div>
          </div>

          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap:18px;">
            <div style="padding:18px; background:var(--kgx-paper); border:1px solid var(--kgx-line);">
              <span class="adm-label" style="margin-bottom:12px; color:var(--kgx-green);">Hệ số nhân theo Loại hình Kiến trúc</span>
              ${v.typeMultipliers
                .map(
                  (tm, idx) => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid var(--kgx-line-subtle);">
                  <span style="font-size:13.5px;">${esc(tm.label)}</span>
                  <input type="number" step="0.01" class="adm-input tabular-nums" style="width:96px; min-height:34px;" data-tm-idx="${idx}" value="${tm.multiplier}" ${!isSuperAdmin() ? 'disabled' : ''}>
                </div>
              `
                )
                .join('')}
            </div>

            <div style="padding:18px; background:var(--kgx-paper); border:1px solid var(--kgx-line);">
              <span class="adm-label" style="margin-bottom:12px; color:var(--kgx-green);">Đơn giá theo Cấp độ Vật liệu (Thiết kế / Thi công m²)</span>
              ${v.materialGrades
                .map(
                  (mg, idx) => `
                <div style="margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid var(--kgx-line-subtle);">
                  <div style="font-weight:600; font-size:13px; margin-bottom:6px;">${esc(mg.label)}</div>
                  <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
                    <input type="number" step="10000" class="adm-input tabular-nums" data-mg-d="${idx}" value="${mg.designRatePerM2}" ${!isSuperAdmin() ? 'disabled' : ''}>
                    <input type="number" step="100000" class="adm-input tabular-nums" data-mg-b="${idx}" value="${mg.buildRatePerM2}" ${!isSuperAdmin() ? 'disabled' : ''}>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          ${
            isSuperAdmin()
              ? `
            <div style="display:grid; grid-template-columns: 1fr auto; gap:12px; align-items:end; padding-top:8px; border-top:1px solid var(--kgx-line);">
              <div>
                <label class="adm-label">Lý do ban hành phiên bản đơn giá mới (Lưu vào Audit Log) *</label>
                <input type="text" id="evNotes" class="adm-input" style="width:100%;" required placeholder="VD: Cập nhật định mức gỗ Óc Chó Bắc Mỹ nhập khẩu Quý IV/2026">
              </div>
              <button type="submit" class="adm-btn adm-btn-primary">Ban hành Phiên bản Đơn giá Mới</button>
            </div>
          `
              : `<p style="margin:0; color:var(--kgx-muted); font-size:13px;">Chỉ Quản trị tối cao (Super Admin) mới có quyền ban hành phiên bản đơn giá mới.</p>`
          }
        </form>
      </div>

      <div class="panel-card">
        <div class="panel-header"><h2 class="panel-title">Lịch sử Phiên bản Đơn giá Đã ban hành</h2></div>
        <div class="table-scroll">
          <table class="adm-table">
            <thead><tr><th>Mã Phiên bản</th><th class="num-col">Đơn giá TK</th><th class="num-col">Đơn giá Thi công</th><th class="num-col">Khấu trừ TK</th><th>Ngày hiệu lực</th><th>Người ban hành</th><th>Ghi chú điều chỉnh</th></tr></thead>
            <tbody>
              ${(data.history || [])
                .map(
                  (h) => `
                <tr>
                  <td><strong>${esc(h.versionCode)}</strong></td>
                  <td class="num-col">${formatVnd(h.baseDesignPerM2)}</td>
                  <td class="num-col">${formatVnd(h.baseBuildPerM2)}</td>
                  <td class="num-col">${h.turnkeyDiscountPct}%</td>
                  <td class="tabular-nums">${esc(h.effectiveDate)}</td>
                  <td>${esc(h.creatorName)}</td>
                  <td>${esc(h.notes)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const form = document.getElementById('estimatorVersionForm');
    if (form && isSuperAdmin()) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const nextTypes = v.typeMultipliers.map((tm, idx) => ({
          ...tm,
          multiplier: Number(
            ws.querySelector(`[data-tm-idx="${idx}"]`).value || tm.multiplier
          ),
        }));
        const nextGrades = v.materialGrades.map((mg, idx) => ({
          ...mg,
          designRatePerM2: Number(
            ws.querySelector(`[data-mg-d="${idx}"]`).value || mg.designRatePerM2
          ),
          buildRatePerM2: Number(
            ws.querySelector(`[data-mg-b="${idx}"]`).value || mg.buildRatePerM2
          ),
        }));

        await apiRequest('/api/admin/estimator/versions', {
          method: 'POST',
          body: JSON.stringify({
            baseFeeVnd: Number(document.getElementById('evBaseFee').value),
            baseDesignPerM2: Number(document.getElementById('evDesignRate').value),
            baseBuildPerM2: Number(document.getElementById('evBuildRate').value),
            turnkeyDiscountPct: Number(document.getElementById('evDiscountPct').value),
            effectiveDate: document.getElementById('evEffDate').value,
            notes: document.getElementById('evNotes').value.trim(),
            typeMultipliers: nextTypes,
            materialGrades: nextGrades,
          }),
        });
        showToast('Đã ban hành phiên bản đơn giá mới và đồng bộ lên Public Website.');
        await loadOverviewData();
        await renderEstimatorView();
      };
    }
  }

  // =========================================================================
  // 9. VIEW 08: CONTENT MANAGEMENT (CMS Pages & SEO)
  // =========================================================================
  async function renderContentView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/content');
    state.cmsData = data;

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 08 — BIÊN TẬP NỘI DUNG &amp; CẤU HÌNH SEO</span>
          <h1 class="atelier-module-title">Quản trị Khối Nội dung Trang chủ, Về KGX &amp; Văn phòng</h1>
          <span class="atelier-module-sub">Các phân đoạn đang lưu Bản nháp sẽ được giữ nội bộ và không xuất hiện trên giao diện công khai.</span>
        </div>
      </header>

      <div class="panel-card">
        <div class="table-scroll">
          <table class="adm-table">
            <thead><tr><th>Mã định danh khối</th><th>Tiêu đề phân đoạn</th><th>Tiêu đề SEO (Meta Title)</th><th>Trạng thái</th><th>Cập nhật cuối</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${(data.pages || [])
                .map(
                  (p) => `
                <tr>
                  <td><strong>${esc(p.pageKey)}</strong></td>
                  <td>${esc(p.title)}</td>
                  <td>${esc(p.metaTitle)}</td>
                  <td><span class="badge ${p.status === 'PUBLISHED' ? 'badge-published' : 'badge-draft'}">${esc(PROJECT_STATUS_LABELS[p.status] || p.status)}</span></td>
                  <td class="tabular-nums" style="font-size:11.5px; color:var(--kgx-muted);">${esc(formatDateTime(p.updatedAt))}</td>
                  <td>${canEditContent() ? `<button type="button" class="adm-btn adm-btn-sm" data-edit-page="${esc(p.pageKey)}">Biên tập</button>` : 'Chỉ xem'}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    ws.querySelectorAll('[data-edit-page]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.getAttribute('data-edit-page');
        const p = (state.cmsData.pages || []).find((x) => x.pageKey === key);
        if (!p) return;
        openModal(
          `Biên tập Phân đoạn CMS: ${p.title}`,
          `
          <form id="cmsPageForm" style="display:grid; gap:14px;">
            <div style="display:grid; grid-template-columns: 2fr 1fr; gap:12px;">
              <div><label class="adm-label">Tiêu đề phân đoạn</label><input id="cpTitle" class="adm-input" style="width:100%;" value="${esc(p.title)}"></div>
              <div>
                <label class="adm-label">Trạng thái xuất bản</label>
                <select id="cpStatus" class="adm-select" style="width:100%;">
                  <option value="PUBLISHED" ${p.status === 'PUBLISHED' ? 'selected' : ''}>Đang xuất bản</option>
                  <option value="DRAFT" ${p.status === 'DRAFT' ? 'selected' : ''}>Bản nháp nội bộ</option>
                </select>
              </div>
            </div>
            <div><label class="adm-label">SEO Meta Title</label><input id="cpMetaTitle" class="adm-input" style="width:100%;" value="${esc(p.metaTitle)}"></div>
            <div><label class="adm-label">SEO Meta Description</label><input id="cpMetaDesc" class="adm-input" style="width:100%;" value="${esc(p.metaDescription)}"></div>
            <div>
              <label class="adm-label">Cấu trúc Dữ liệu Nội dung (JSON chuẩn)</label>
              <textarea id="cpJson" class="adm-textarea" style="min-height:220px; font-size:12px;">${esc(JSON.stringify(p.content, null, 2))}</textarea>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:12px; border-top:1px solid var(--kgx-line);">
              <button type="button" class="adm-btn" id="cpCancel">Hủy</button>
              <button type="submit" class="adm-btn adm-btn-primary">Lưu cập nhật CMS</button>
            </div>
          </form>
        `
        );
        document.getElementById('cpCancel').onclick = closeModal;
        document.getElementById('cmsPageForm').onsubmit = async (ev) => {
          ev.preventDefault();
          try {
            const parsedContent = JSON.parse(
              document.getElementById('cpJson').value
            );
            await apiRequest(`/api/admin/content/${encodeURIComponent(key)}`, {
              method: 'PUT',
              body: JSON.stringify({
                title: document.getElementById('cpTitle').value.trim(),
                status: document.getElementById('cpStatus').value,
                metaTitle: document.getElementById('cpMetaTitle').value.trim(),
                metaDescription: document.getElementById('cpMetaDesc').value.trim(),
                content: parsedContent,
              }),
            });
            closeModal();
            showToast('Đã lưu cập nhật nội dung CMS.');
            await renderContentView();
          } catch (err) {
            showToast('Lỗi định dạng JSON hoặc lưu thất bại: ' + err.message, true);
          }
        };
      };
    });
  }

  // =========================================================================
  // 10. VIEW 09 & 10: USERS RBAC & AUDIT LOGS
  // =========================================================================
  async function renderUsersView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/users');
    state.staffUsers = data.users || [];
    state.roles = data.roles || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 09 — QUẢN TRỊ ĐỊNH DANH &amp; PHÂN QUYỀN (RBAC)</span>
          <h1 class="atelier-module-title">Danh sách Nhân sự &amp; Cấp độ Truy cập</h1>
          <span class="atelier-module-sub">Mật khẩu băm một chiều chuẩn Scrypt (Salt ngẫu nhiên), quản lý phiên HttpOnly và thu hồi quyền tức thì khi khóa tài khoản.</span>
        </div>
      </header>

      ${
        isSuperAdmin()
          ? `
      <div class="panel-card">
        <div class="panel-header"><h2 class="panel-title">Cấp Tài khoản Nhân sự Mới</h2></div>
        <form id="createUserForm" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:12px; align-items:end;">
          <div><label class="adm-label">Họ và tên *</label><input id="nuName" class="adm-input" style="width:100%;" required></div>
          <div><label class="adm-label">Email công vụ *</label><input type="email" id="nuEmail" class="adm-input" style="width:100%;" required></div>
          <div><label class="adm-label">Mật khẩu (&ge;8 ký tự) *</label><input type="password" id="nuPass" class="adm-input" style="width:100%;" minlength="8" required></div>
          <div>
            <label class="adm-label">Vai trò RBAC</label>
            <select id="nuRole" class="adm-select" style="width:100%;">
              ${state.roles.map((r) => `<option value="${r.code}">${esc(r.name)}</option>`).join('')}
            </select>
          </div>
          <button type="submit" class="adm-btn adm-btn-primary">+ Cấp tài khoản</button>
        </form>
      </div>`
          : ''
      }

      <div class="panel-card">
        <div class="table-scroll">
          <table class="adm-table">
            <thead><tr><th>Mã</th><th>Họ và tên</th><th>Email công vụ</th><th>Vai trò RBAC</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${state.staffUsers
                .map(
                  (u) => `
                <tr>
                  <td>#${u.id}</td>
                  <td><strong>${esc(u.full_name)}</strong></td>
                  <td>${esc(u.email)}</td>
                  <td><span class="badge badge-info">${esc(ROLE_LABELS[u.role_code] || u.role_code)}</span></td>
                  <td><span class="badge ${u.is_active ? 'badge-published' : 'badge-lost'}">${u.is_active ? 'Đang hoạt động' : 'Đã khóa'}</span></td>
                  <td class="tabular-nums" style="font-size:11.5px; color:var(--kgx-muted);">${esc(formatDateTime(u.last_login_at))}</td>
                  <td>
                    ${
                      isSuperAdmin() && u.id !== state.user.id
                        ? `<button type="button" class="adm-btn adm-btn-sm" data-toggle-user="${u.id}" data-cur-active="${u.is_active}">
                             ${u.is_active ? 'Khóa tài khoản' : 'Mở khóa'}
                           </button>`
                        : '—'
                    }
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const cForm = document.getElementById('createUserForm');
    if (cForm) {
      cForm.onsubmit = async (ev) => {
        ev.preventDefault();
        try {
          await apiRequest('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({
              fullName: document.getElementById('nuName').value.trim(),
              email: document.getElementById('nuEmail').value.trim(),
              password: document.getElementById('nuPass').value,
              roleCode: document.getElementById('nuRole').value,
            }),
          });
          showToast('Đã cấp tài khoản nhân sự mới.');
          await renderUsersView();
        } catch (err) {
          showToast(err.message, true);
        }
      };
    }

    ws.querySelectorAll('[data-toggle-user]').forEach((btn) => {
      btn.onclick = async () => {
        const uid = Number(btn.getAttribute('data-toggle-user'));
        const cur = Number(btn.getAttribute('data-cur-active')) === 1;
        await apiRequest(`/api/admin/users/${uid}`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !cur }),
        });
        showToast(cur ? 'Đã khóa tài khoản và thu hồi phiên đăng nhập.' : 'Đã mở khóa tài khoản.');
        await renderUsersView();
      };
    });
  }

  async function renderAuditView() {
    const ws = document.getElementById('adminWorkspace');
    const data = await apiRequest('/api/admin/audit-logs');
    state.auditLogs = data.auditLogs || [];

    ws.innerHTML = `
      <header class="atelier-module-banner">
        <div>
          <span class="atelier-module-eyebrow">PHÂN HỆ 10 — GIÁM SÁT AN TOÀN THÔNG TIN</span>
          <h1 class="atelier-module-title">Nhật ký Kiểm toán Bảo mật &amp; Dữ liệu</h1>
          <span class="atelier-module-sub">Tự động ghi nhận phía máy chủ đối với mọi sự kiện xác thực, xuất bản công trình, ban hành đơn giá và thay đổi quyền hạn.</span>
        </div>
      </header>

      <div class="panel-card">
        <div class="table-scroll">
          <table class="adm-table">
            <thead><tr><th>ID</th><th>Thời điểm</th><th>Tài khoản thực hiện</th><th>Sự kiện</th><th>Thực thể</th><th>Dữ liệu ghi nhận (Snapshot JSON)</th></tr></thead>
            <tbody>
              ${state.auditLogs
                .map(
                  (a) => `
                <tr>
                  <td>#${a.id}</td>
                  <td class="tabular-nums" style="font-size:11.5px; color:var(--kgx-muted);">${esc(formatDateTime(a.created_at))}</td>
                  <td style="font-size:12px;">${esc(a.user_email)}</td>
                  <td><span class="badge badge-info">${esc(a.action)}</span></td>
                  <td style="font-size:12px;">${esc(a.entity_type)}:${esc(a.entity_id)}</td>
                  <td style="font-size:11.5px; max-width:390px; word-break:break-all; color:var(--kgx-ink-soft);">${esc(a.after_json || '—')}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 11. INITIALIZATION
  // =========================================================================
  async function initAdminApp() {
    // Password visibility toggle on Atelier Login Gate
    const pwToggleBtn = document.getElementById('togglePwBtn');
    const pwInput = document.getElementById('loginPassword');
    if (pwToggleBtn && pwInput) {
      pwToggleBtn.addEventListener('click', () => {
        const isHidden = pwInput.type === 'password';
        pwInput.type = isHidden ? 'text' : 'password';
        pwToggleBtn.textContent = isHidden ? 'ẨN' : 'HIỆN';
      });
    }

    // RBAC quick-select buttons on Login Gate
    document.querySelectorAll('[data-demo-email]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('loginEmail').value =
          btn.getAttribute('data-demo-email');
        document.getElementById('loginPassword').value =
          btn.getAttribute('data-demo-pw');
      });
    });

    document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('loginErrorMsg');
      errBox.textContent = '';
      try {
        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: document.getElementById('loginEmail').value.trim(),
            password: document.getElementById('loginPassword').value,
          }),
        });
        await enterAuthenticatedShell(data.user, data.csrfToken);
      } catch (err) {
        errBox.textContent = err.message;
      }
    });

    document.getElementById('logoutBtn').addEventListener('click', async () => {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      } catch {
        // Ignore if session already expired
      }
      showLoginGate();
    });

    document.querySelectorAll('.side-nav-btn[data-view]').forEach((btn) => {
      btn.addEventListener('click', () =>
        switchView(btn.getAttribute('data-view'))
      );
    });

    document.getElementById('topNewLeadAlertBtn').addEventListener('click', () => {
      state.leadStatusFilter = 'New';
      switchView('leads');
    });

    document.getElementById('mobileSideToggle').addEventListener('click', () => {
      document.getElementById('adminSidebar').classList.toggle('mobile-open');
    });

    document.getElementById('admModalCloseBtn').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    // Check existing HttpOnly server session on page load
    try {
      const me = await apiRequest('/api/auth/me');
      await enterAuthenticatedShell(me.user, me.csrfToken);
    } catch {
      showLoginGate();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdminApp);
  } else {
    initAdminApp();
  }
})();
