/**
 * KHÔNG GIAN XANH (KGX) — PUBLIC MONOGRAPH & SUB-PAGE CLIENT APPLICATION (v3.0)
 * Unified Architectural Editorial Experience across /, /du-an/:slug, and /dich-vu/:slug.
 * Connected to /api/public/* (SQLite Backend). Zero fake form resets, XSS-safe rendering.
 */
(function () {
  const CATEGORY_LABELS = {
    'biet-thu': 'Biệt thự',
    'nha-pho': 'Nhà phố',
    'can-ho': 'Căn hộ',
    penthouse: 'Penthouse',
    'thuong-mai': 'Công trình thương mại',
  };

  const ROMAN_NUMS = ['I.', 'II.', 'III.', 'IV.', 'V.', 'VI.'];

  const state = {
    pages: {},
    heroSlides: [],
    currentSlideIdx: 0,
    projects: [],
    activeCategory: 'all',
    services: [],
    activeServiceIdx: 0,
    testimonials: [],
    estimatorConfig: null,
    estInput: {
      projectType: 'can-ho',
      areaM2: 140,
      style: 'modern-tropical',
      materialGrade: 'standard-e0',
      scope: 'interior-turnkey',
    },
    latestCalculation: null,
    attachedEstimate: null,
    inSubpage: false,
    savedScrollY: 0,
  };

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatVnd(num) {
    return Number(num || 0).toLocaleString('vi-VN') + ' VNĐ';
  }

  function formatShortMillion(num) {
    const n = Number(num || 0);
    if (n >= 1_000_000_000) {
      return (n / 1_000_000_000).toFixed(2).replace('.', ',') + ' tỷ';
    }
    return Math.round(n / 1_000_000).toLocaleString('vi-VN') + ' triệu';
  }

  // =========================================================================
  // 1. UNIVERSAL BEFORE / AFTER COMPARATOR (Mouse + Touch + Keyboard + Resize)
  // =========================================================================
  function bindComparator(stageEl, beforeClipEl, beforeImgEl, handleEl) {
    if (!stageEl || !beforeClipEl || !beforeImgEl || !handleEl) return;
    let pct = 50;
    let dragging = false;

    function syncDimensions() {
      const w = stageEl.clientWidth;
      if (w > 0) {
        beforeImgEl.style.width = w + 'px';
      }
    }

    function applyPercent(nextPct) {
      pct = Math.max(5, Math.min(95, Math.round(nextPct)));
      beforeClipEl.style.width = pct + '%';
      handleEl.style.left = pct + '%';
      handleEl.setAttribute('aria-valuenow', String(pct));
    }

    function updateFromClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      if (!rect.width) return;
      applyPercent(((clientX - rect.left) / rect.width) * 100);
    }

    stageEl.addEventListener('pointerdown', (e) => {
      dragging = true;
      updateFromClientX(e.clientX);
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });
    window.addEventListener('pointermove', (e) => {
      if (dragging) updateFromClientX(e.clientX);
    });

    handleEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        applyPercent(pct - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        applyPercent(pct + 5);
      } else if (e.key === 'Home') {
        e.preventDefault();
        applyPercent(10);
      } else if (e.key === 'End') {
        e.preventDefault();
        applyPercent(90);
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncDimensions());
      ro.observe(stageEl);
    } else {
      window.addEventListener('resize', syncDimensions);
    }

    syncDimensions();
    applyPercent(50);
  }

  // =========================================================================
  // 2. UNIFIED ROUTING: HOME MONOGRAPH <-> FULL-PAGE SUB-PAGES
  // =========================================================================
  function enterSubpageMode(activeSection, pushUrl) {
    const homeEl = document.getElementById('homeMonographView');
    const subEl = document.getElementById('subpageMonographView');
    if (!state.inSubpage) {
      state.savedScrollY = window.scrollY;
    }
    state.inSubpage = true;
    homeEl.hidden = true;
    subEl.hidden = false;

    document.querySelectorAll('.nav-link[data-section]').forEach((lnk) => {
      if (lnk.getAttribute('data-section') === activeSection) {
        lnk.setAttribute('aria-current', 'true');
      } else {
        lnk.removeAttribute('aria-current');
      }
    });

    if (pushUrl && window.location.pathname !== pushUrl) {
      try {
        window.history.pushState({ subpage: true, url: pushUrl }, '', pushUrl);
      } catch {
        // Ignore if file:// context
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function returnToHomeSection(targetSectionId, pushHomeUrl = true) {
    const homeEl = document.getElementById('homeMonographView');
    const subEl = document.getElementById('subpageMonographView');
    const wasSubpage = state.inSubpage;
    state.inSubpage = false;
    subEl.hidden = true;
    homeEl.hidden = false;
    document.getElementById('draftPreviewBanner').classList.remove('visible');

    if (pushHomeUrl && window.location.pathname !== '/') {
      try {
        const nextHash = targetSectionId ? `#${targetSectionId}` : '';
        window.history.pushState({ subpage: false }, '', '/' + nextHash);
      } catch {
        // Ignore if file://
      }
    }

    requestAnimationFrame(() => {
      if (targetSectionId) {
        const sec = document.getElementById(targetSectionId);
        if (sec) {
          sec.scrollIntoView({ behavior: wasSubpage ? 'auto' : 'smooth' });
          return;
        }
      }
      window.scrollTo({ top: state.savedScrollY || 0, behavior: 'auto' });
    });
  }

  function setupNavigation() {
    const menuBtn = document.getElementById('mobileMenuBtn');
    const menuLabel = document.getElementById('mobileMenuLabel');
    const drawer = document.getElementById('mobileDrawer');

    function closeMobileMenu() {
      if (!drawer || !menuBtn) return;
      drawer.classList.remove('open');
      menuBtn.setAttribute('aria-expanded', 'false');
      if (menuLabel) menuLabel.textContent = 'Menu';
    }

    if (menuBtn && drawer) {
      menuBtn.addEventListener('click', () => {
        const isOpen = drawer.classList.toggle('open');
        menuBtn.setAttribute('aria-expanded', String(isOpen));
        if (menuLabel) menuLabel.textContent = isOpen ? 'Đóng' : 'Menu';
      });

      drawer.querySelectorAll('[data-mobile-link]').forEach((link) => {
        link.addEventListener('click', (e) => {
          closeMobileMenu();
          const href = link.getAttribute('href') || '';
          const secId = href.replace(/^.*#/, '');
          if (state.inSubpage && secId) {
            e.preventDefault();
            returnToHomeSection(secId, true);
          }
        });
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (drawer.classList.contains('open')) {
            closeMobileMenu();
            menuBtn.focus();
          } else if (state.inSubpage) {
            returnToHomeSection(null, true);
          }
        }
      });
    }

    // Intercept header, brand, CTA & footer section links when inside a sub-page
    document.querySelectorAll('.nav-link[data-section], [data-footer-nav]').forEach((lnk) => {
      lnk.addEventListener('click', (e) => {
        const secId =
          lnk.getAttribute('data-section') || lnk.getAttribute('data-footer-nav');
        if (state.inSubpage && secId) {
          e.preventDefault();
          returnToHomeSection(secId, true);
        }
      });
    });

    const brandHome = document.getElementById('brandHomeLink');
    if (brandHome) {
      brandHome.addEventListener('click', (e) => {
        if (state.inSubpage) {
          e.preventDefault();
          returnToHomeSection('trang-chu', true);
        }
      });
    }

    const headerCta = document.getElementById('headerConsultCta');
    if (headerCta) {
      headerCta.addEventListener('click', (e) => {
        if (state.inSubpage) {
          e.preventDefault();
          returnToHomeSection('lien-he', true);
        }
      });
    }

    const crumbHome = document.getElementById('subpageCrumbHome');
    if (crumbHome) {
      crumbHome.addEventListener('click', (e) => {
        e.preventDefault();
        returnToHomeSection('trang-chu', true);
      });
    }

    const backBtn = document.getElementById('subpageBackBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        returnToHomeSection(null, true);
      });
    }

    window.addEventListener('popstate', () => {
      resolveUrlRoute(false);
    });

    // Active Navigation Scrollspy on Home Monograph
    const sections = [
      'trang-chu',
      'du-an',
      'dich-vu',
      've-kgx',
      'xuong-san-xuat',
      'khai-toan',
      'lien-he',
    ];
    const navLinks = document.querySelectorAll('.nav-link[data-section]');

    window.addEventListener(
      'scroll',
      () => {
        if (state.inSubpage) return;
        const scrollPos = window.scrollY + 170;
        let current = 'trang-chu';
        for (const id of sections) {
          const el = document.getElementById(id);
          if (el && el.offsetTop <= scrollPos) {
            current = id;
          }
        }
        navLinks.forEach((lnk) => {
          if (lnk.getAttribute('data-section') === current) {
            lnk.setAttribute('aria-current', 'true');
          } else {
            lnk.removeAttribute('aria-current');
          }
        });
      },
      { passive: true }
    );
  }

  // =========================================================================
  // 3. HERO & CMS CONTENT HYDRATION
  // =========================================================================
  function renderHeroAndCms() {
    const heroPage = state.pages.home_hero?.content;
    if (heroPage) {
      if (heroPage.eyebrowLeft) {
        document.getElementById('heroEyebrowLeft').textContent = heroPage.eyebrowLeft;
      }
      if (heroPage.eyebrowRight) {
        document.getElementById('heroEyebrowRight').textContent = heroPage.eyebrowRight;
      }
      if (heroPage.leadParagraph) {
        document.getElementById('heroLead').textContent = heroPage.leadParagraph;
      }
      if (Array.isArray(heroPage.highlights) && heroPage.highlights.length > 0) {
        document.getElementById('heroHighlights').innerHTML = heroPage.highlights
          .map(
            (h) => `
            <div class="hero-pillar-item">
              <span class="pillar-label">${esc(h.label)}</span>
              <span class="pillar-val tabular-nums">${esc(h.value)}</span>
              <span class="pillar-sub">${esc(h.sub || '')}</span>
            </div>
          `
          )
          .join('');
      }
      if (Array.isArray(heroPage.slides) && heroPage.slides.length > 0) {
        state.heroSlides = heroPage.slides;
        const btnWrap = document.getElementById('heroSlideButtons');
        btnWrap.innerHTML = state.heroSlides
          .map(
            (_, idx) => `
            <button type="button" class="slide-idx-btn" data-slide="${idx}" aria-pressed="${idx === 0 ? 'true' : 'false'}" aria-label="Công trình tiêu biểu 0${idx + 1}">
              0${idx + 1}
            </button>
          `
          )
          .join('');
        btnWrap.querySelectorAll('[data-slide]').forEach((btn) => {
          btn.addEventListener('click', () =>
            setHeroSlide(Number(btn.getAttribute('data-slide')))
          );
        });
        setHeroSlide(0);
      }
    }

    const aboutPage = state.pages.about_kgx?.content;
    if (aboutPage) {
      if (aboutPage.sectionCode) {
        document.getElementById('aboutEyebrow').textContent = String(aboutPage.sectionCode).replace(/^\d+\s*\/\s*/, '');
      }
      if (aboutPage.heading) {
        document.getElementById('aboutHeading').textContent = aboutPage.heading;
      }
      if (aboutPage.story) {
        document.getElementById('aboutStory').textContent = aboutPage.story;
      }
      if (Array.isArray(aboutPage.pillars)) {
        document.getElementById('aboutPillars').innerHTML = aboutPage.pillars
          .map(
            (p, idx) => `
            <article class="philosophy-cell">
              <div class="philosophy-cell-head">
                <span class="philosophy-roman">${ROMAN_NUMS[idx] || 'I.'}</span>
                <span class="pillar-box-code">${esc(p.code)}</span>
              </div>
              <h3>${esc(p.title)}</h3>
              <p>${esc(p.desc)}</p>
            </article>
          `
          )
          .join('');
      }
    }

    const testiWrap = document.getElementById('testimonialsContainer');
    if (testiWrap && state.testimonials.length > 0) {
      testiWrap.innerHTML = state.testimonials
        .map(
          (t, idx) => `
          <blockquote class="voice-entry">
            <div>
              <span class="voice-quote-mark" aria-hidden="true">“</span>
              <p class="voice-quote-text">${esc(t.quote)}</p>
            </div>
            <footer class="voice-meta">
              <span>${esc(t.clientName)}</span>
              <span>0${idx + 1} / ${esc(t.projectLabel)}</span>
            </footer>
          </blockquote>
        `
        )
        .join('');
    }

    const factoryPage = state.pages.factory_section?.content;
    if (factoryPage) {
      if (factoryPage.beforeImageUrl) {
        document.getElementById('mainBeforeImg').src = factoryPage.beforeImageUrl;
      }
      if (factoryPage.afterImageUrl) {
        document.getElementById('mainAfterImg').src = factoryPage.afterImageUrl;
      }
      if (factoryPage.beforeLabel) {
        document.getElementById('mainBeforeLabel').textContent = factoryPage.beforeLabel;
      }
      if (factoryPage.afterLabel) {
        document.getElementById('mainAfterLabel').textContent = factoryPage.afterLabel;
      }
      if (Array.isArray(factoryPage.materialsStrip)) {
        document.getElementById('factoryMaterials').innerHTML = factoryPage.materialsStrip
          .map(
            (m) => `
            <div class="material-cell">
              <span  style="font-size: 11px; letter-spacing: 0.1em; color: var(--kgx-dark-accent); display: block; margin-bottom: 8px;">${esc(m.code)}</span>
              <h3 style="font-size: 23px; font-weight: 500; margin: 0 0 8px; color: var(--kgx-dark-ink);">${esc(m.title)}</h3>
              <p style="margin: 0; font-size: 13.5px; color: var(--kgx-dark-muted); line-height: 1.68;">${esc(m.desc)}</p>
            </div>
          `
          )
          .join('');
      }
    }

    const officePage = state.pages.office_contacts?.content;
    if (officePage) {
      if (Array.isArray(officePage.offices)) {
        document.getElementById('officesList').innerHTML = officePage.offices
          .map(
            (o, idx) => `
            <div class="office-item">
              <span class="office-region">0${idx + 1} — ${esc(o.region)}</span>
              <p class="office-addr">${esc(o.address)}</p>
            </div>
          `
          )
          .join('');
      }
      if (officePage.phoneLandline) {
        const el = document.getElementById('contactLandline');
        el.textContent = officePage.phoneLandline;
        el.href =
          'tel:' +
          String(officePage.phoneLandlineHref || officePage.phoneLandline).replace(/\s+/g, '');
      }
      if (officePage.hotline) {
        const el = document.getElementById('contactHotline');
        el.textContent = officePage.hotline;
        el.href =
          'tel:' + String(officePage.hotlineHref || officePage.hotline).replace(/\s+/g, '');
      }
      if (officePage.email) {
        const el = document.getElementById('contactEmail');
        el.textContent = officePage.email;
        el.href = 'mailto:' + officePage.email;
      }
      if (officePage.copyrightText) {
        document.getElementById('footerCopyright').textContent = officePage.copyrightText;
      }
    }
  }

  function setHeroSlide(idx) {
    const slide = state.heroSlides[idx];
    if (!slide) return;
    state.currentSlideIdx = idx;

    const imgEl = document.getElementById('heroMainImg');
    imgEl.style.opacity = '0.5';
    setTimeout(() => {
      imgEl.src = slide.imageUrl;
      imgEl.alt = slide.title;
      document.getElementById('heroSlideCode').textContent = slide.code;
      document.getElementById('heroSlideLoc').textContent = slide.location;
      const titleBtn = document.getElementById('heroSlideTitleBtn');
      titleBtn.textContent = slide.title;
      titleBtn.onclick = () => {
        if (slide.projectSlug) openProjectDetail(slide.projectSlug, false, true);
      };
      imgEl.style.opacity = '1';
    }, 110);

    document.querySelectorAll('#heroSlideButtons [data-slide]').forEach((btn, i) => {
      btn.setAttribute('aria-pressed', i === idx ? 'true' : 'false');
    });
  }

  // =========================================================================
  // 4. PORTFOLIO EXHIBITION GRID & FULL-PAGE PROJECT MONOGRAPH
  // =========================================================================
  function updateFilterCounts() {
    document.querySelectorAll('[data-count-for]').forEach((el) => {
      const cat = el.getAttribute('data-count-for');
      const count =
        cat === 'all'
          ? state.projects.length
          : state.projects.filter((p) => p.category === cat).length;
      el.textContent = String(count).padStart(2, '0');
    });
  }

  function renderPortfolio() {
    const grid = document.getElementById('projectsGrid');
    const filtered =
      state.activeCategory === 'all'
        ? state.projects
        : state.projects.filter((p) => p.category === state.activeCategory);

    const liveRegion = document.getElementById('portfolioLiveRegion');
    if (liveRegion) {
      liveRegion.textContent = `Đang hiển thị ${filtered.length} công trình.`;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: span 12; padding: 52px 24px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum); text-align: center;">
          <p style="font-size: 26px; margin: 0 0 8px;">Chưa có công trình xuất bản trong phân mục này</p>
          <p style="font-size: 14.5px; color: var(--kgx-muted); margin: 0 0 22px;">Mời Anh/Chị xem toàn bộ danh mục công trình hoặc liên hệ nhận Portfolio chuyên biệt theo loại hình.</p>
          <button type="button" class="btn-secondary" id="resetPortfolioFilterBtn">Xem tất cả dự án</button>
        </div>
      `;
      const resetBtn = document.getElementById('resetPortfolioFilterBtn');
      if (resetBtn) resetBtn.addEventListener('click', () => selectCategory('all'));
      return;
    }

    const spanPattern = ['span-7', 'span-5', 'span-5', 'span-7', '', ''];
    grid.innerHTML = filtered
      .map((p, idx) => {
        const spanClass =
          state.activeCategory === 'all' ? spanPattern[idx % spanPattern.length] : '';
        const catLabel = CATEGORY_LABELS[p.category] || p.category;
        return `
          <article class="project-card ${spanClass}">
            <div class="project-card-media" data-open-project="${esc(p.slug)}">
              <img src="${esc(p.thumbnailUrl)}"
                   alt="${esc(p.name)} — ${esc(p.location)}"
                   loading="lazy"
                   decoding="async">
              <span class="project-status-badge">${esc(p.completionStatus)} • ${esc(p.completionYear)}</span>
            </div>
            <div class="project-card-body">
              <div class="project-meta-line">
                <span>${esc(p.projectCode)} — ${esc(catLabel)} — ${esc(p.location)}</span>
                <span class="tabular-nums">${esc(p.areaM2)} m²</span>
              </div>
              <h3 class="project-card-title">
                <button type="button" data-open-project="${esc(p.slug)}">${esc(p.name)}</button>
              </h3>
              <p class="project-card-summary">${esc(p.summary)}</p>
              <div class="project-card-footer">
                <button type="button" class="project-detail-trigger" data-open-project="${esc(p.slug)}">
                  <span>Mở hồ sơ công trình</span>
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                    <path d="M3.5 10.5L10.5 3.5M5 3.5h5.5V9"/>
                  </svg>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-open-project]').forEach((el) => {
      el.addEventListener('click', () =>
        openProjectDetail(el.getAttribute('data-open-project'), false, true)
      );
    });
  }

  function selectCategory(cat) {
    state.activeCategory = cat;
    document.querySelectorAll('#portfolioFilters .filter-tab').forEach((btn) => {
      btn.setAttribute(
        'aria-selected',
        btn.getAttribute('data-cat') === cat ? 'true' : 'false'
      );
    });
    renderPortfolio();
  }

  async function openProjectDetail(slug, isPreview = false, shouldPush = true) {
    const body = document.getElementById('detailDialogBody');
    const meta = document.getElementById('detailDialogMeta');

    enterSubpageMode(
      'du-an',
      shouldPush && !isPreview ? `/du-an/${encodeURIComponent(slug)}` : null
    );
    meta.textContent = 'ĐANG TẢI HỒ SƠ CÔNG TRÌNH...';
    body.innerHTML = `<p  style="font-size: 13px; color: var(--kgx-muted);">Đang truy xuất hồ sơ kiến trúc từ hệ thống...</p>`;

    try {
      const query = isPreview ? '?preview=1' : '';
      const res = await fetch(`/api/public/projects/${encodeURIComponent(slug)}${query}`);
      const payload = await res.json();
      if (!res.ok || !payload.ok) {
        body.innerHTML = `<div class="status-banner error visible">${esc(payload.error?.message || 'Không thể tải hồ sơ công trình.')}</div>`;
        return;
      }

      const p = payload.data.project;
      if (p.isPreview) {
        document.getElementById('draftPreviewBanner').classList.add('visible');
      }

      const catLabel = CATEGORY_LABELS[p.category] || p.category;
      meta.textContent = `${p.projectCode} / ${catLabel.toUpperCase()} ${p.isPreview ? '(BẢN NHÁP NỘI BỘ)' : ''}`;

      const galleryList =
        Array.isArray(p.gallery) && p.gallery.length > 0
          ? p.gallery
          : [{ imageUrl: p.thumbnailUrl, caption: p.name }];

      const hasDistinctBeforeAfter =
        p.beforeImageUrl && p.afterImageUrl && p.beforeImageUrl !== p.afterImageUrl;

      body.innerHTML = `
        <header class="monograph-header">
          <div>
            <span class="section-eyebrow">HỒ SƠ CÔNG TRÌNH ${esc(p.projectCode)}</span>
            <h1 id="detailDialogTitle" class="monograph-title">${esc(p.name)}</h1>
          </div>
          <p class="monograph-summary-lead">${esc(p.summary || p.description)}</p>
        </header>

        <div class="monograph-spec-strip tabular-nums">
          <div class="monograph-spec-cell">
            <span class="monograph-spec-label">Loại hình kiến trúc</span>
            <span class="monograph-spec-val">${esc(catLabel)}</span>
          </div>
          <div class="monograph-spec-cell">
            <span class="monograph-spec-label">Địa điểm xây dựng</span>
            <span class="monograph-spec-val">${esc(p.location)}</span>
          </div>
          <div class="monograph-spec-cell">
            <span class="monograph-spec-label">Tổng diện tích sàn</span>
            <span class="monograph-spec-val">${esc(p.areaM2)} m²</span>
          </div>
          <div class="monograph-spec-cell">
            <span class="monograph-spec-label">Năm &amp; Hiện trạng</span>
            <span class="monograph-spec-val" style="color: var(--kgx-green);">${esc(p.completionYear)} • ${esc(p.completionStatus)}</span>
          </div>
          <div class="monograph-spec-cell">
            <span class="monograph-spec-label">Đơn vị thực hiện</span>
            <span class="monograph-spec-val">KGX Design &amp; Build</span>
          </div>
        </div>

        <section aria-label="Hình ảnh thực tế công trình">
          <div class="monograph-hero-plate">
            <img id="projDetailMainImg" src="${esc(galleryList[0].imageUrl)}" alt="${esc(p.name)}">
          </div>
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; margin-top:12px;">
            <p id="projDetailImgCaption"  style="font-size: 12px; color: var(--kgx-muted); margin: 0;">
              BẢN ẢNH 01 / ${String(galleryList.length).padStart(2, '0')} — ${esc(galleryList[0].caption || p.name)}
            </p>
          </div>
          ${
            galleryList.length > 1
              ? `<div class="detail-gallery-thumbs" id="projGalleryThumbs">
                  ${galleryList
                    .map(
                      (g, idx) => `
                      <button type="button" class="thumb-btn" data-g-idx="${idx}" aria-current="${idx === 0 ? 'true' : 'false'}" aria-label="Ảnh góc ${idx + 1}">
                        <img src="${esc(g.imageUrl)}" alt="${esc(g.caption || p.name)}">
                      </button>
                    `
                    )
                    .join('')}
                </div>`
              : ''
          }
        </section>

        <section class="monograph-essay-grid">
          <div>
            <span class="section-eyebrow">Thuyết minh Kiến trúc &amp; Ý tưởng Không gian</span>
            <h2 style="font-size: 30px; font-weight: 500; margin: 0 0 16px;">Giải pháp tổ chức mặt bằng &amp; vi khí hậu</h2>
            <p style="margin: 0 0 18px; font-size: 15.5px; line-height: 1.82; color: var(--kgx-ink);">${esc(p.description || p.summary)}</p>
            <p style="margin: 0; font-size: 15px; line-height: 1.8; color: var(--kgx-muted);">${esc(p.designConcept)}</p>
          </div>

          <div style="background: var(--kgx-vellum); border: 1px solid var(--kgx-line); padding: 30px;">
            <span  style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--kgx-green); display: block; margin-bottom: 10px;">02 / Hồ sơ Vật liệu Chế tác</span>
            <h3 style="font-size: 24px; font-weight: 500; margin: 0 0 12px;">Bảng vật liệu chủ đạo tại xưởng KGX</h3>
            <p style="margin: 0 0 26px; font-size: 14.5px; line-height: 1.74; color: var(--kgx-ink);">${esc(p.materials)}</p>

            <div style="display: grid; gap: 12px; padding-top: 20px; border-top: 1px solid var(--kgx-line);">
              <button type="button" class="btn-primary btn-full-between" id="inquireThisProjectBtn">
                <span>Đặt lịch tư vấn công trình tương tự</span>
                <span aria-hidden="true">→</span>
              </button>
              <button type="button" class="btn-secondary btn-full-between" id="estimateThisProjectBtn">
                <span>Đưa diện tích ${esc(p.areaM2)}m² vào Bảng Khái toán BOQ</span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
        </section>

        <section class="monograph-blueprint-grid">
          <div>
            <span class="section-eyebrow">Bản vẽ Sơ đồ Mặt bằng Công năng</span>
            ${
              p.floorPlanPublic && p.floorPlanUrl
                ? `<div style="border: 1px solid var(--kgx-line); background: var(--kgx-vellum); padding: 14px;">
                     <img src="${esc(p.floorPlanUrl)}" alt="Bản vẽ mặt bằng ${esc(p.name)}" style="width: 100%; height: auto; display: block;">
                   </div>`
                : `<div style="padding: 32px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum); font-size: 14px; color: var(--kgx-muted); line-height: 1.72;">
                     Hồ sơ mặt bằng chi tiết của công trình này được lưu trữ bảo mật theo thỏa thuận riêng tư cùng Gia chủ. Quý khách có thể tham khảo trực tiếp bộ bản vẽ kỹ thuật tương đương tại văn phòng Không Gian Xanh.
                   </div>`
            }
          </div>

          <div>
            <span class="section-eyebrow">Nhật ký Triển khai Thực tế</span>
            <ol class="timeline-ledger">
              ${(p.constructionProgress || [])
                .map(
                  (step, idx) => `
                  <li>
                    <span><strong  style="color:var(--kgx-muted); margin-right:10px;">0${idx + 1}</strong> ${esc(step.phase)}</span>
                    <span  style="font-size: 12px; color: var(--kgx-green); white-space: nowrap;">${esc(step.date)}</span>
                  </li>
                `
                )
                .join('')}
            </ol>
          </div>
        </section>

        ${
          hasDistinctBeforeAfter
            ? `
          <section style="margin-top: 52px; padding-top: 42px; border-top: 1px solid var(--kgx-line);">
            <span class="section-eyebrow">Đối chiếu Hiện trạng &amp; Thực tế Bàn giao</span>
            <h2 style="font-size: 30px; font-weight: 500; margin: 0 0 22px;">Kiểm chứng chất lượng hoàn thiện tại công trường</h2>
            <div class="comparator-frame-wrap">
              <div id="modalComparator" class="comparator-stage" style="aspect-ratio: 16/8.6;">
                <img class="comparator-after-img" src="${esc(p.afterImageUrl)}" alt="Sau khi hoàn thiện ${esc(p.name)}">
                <span class="comparator-badge after">SAU: Hoàn thiện bàn giao</span>
                <div id="modalBeforeClip" class="comparator-before-clip">
                  <img id="modalBeforeImg" src="${esc(p.beforeImageUrl)}" alt="Hiện trạng trước khi hoàn thiện ${esc(p.name)}">
                </div>
                <span class="comparator-badge before">TRƯỚC: Hiện trạng ban đầu</span>
                <button type="button" id="modalCompareHandle" class="comparator-handle" role="slider" aria-label="Kéo đối chiếu Trước và Sau" aria-valuemin="5" aria-valuemax="95" aria-valuenow="50">
                  <span class="comparator-knob" aria-hidden="true">
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.4">
                      <path d="M5 2L1 6l4 4M13 2l4 4-4 4"/>
                    </svg>
                  </span>
                </button>
              </div>
            </div>
          </section>
        `
            : ''
        }

        ${
          Array.isArray(p.relatedProjects) && p.relatedProjects.length > 0
            ? `
          <section style="margin-top: 56px; padding-top: 42px; border-top: 1px solid var(--kgx-line);">
            <span class="section-eyebrow">Hồ sơ Liên quan</span>
            <h2 style="font-size: 30px; font-weight: 500; margin: 0 0 28px;">Công trình cùng phân khúc thực hiện</h2>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 32px;">
              ${p.relatedProjects
                .map(
                  (rp) => `
                  <article style="cursor: pointer;" data-rel-slug="${esc(rp.slug)}">
                    <div style="aspect-ratio: 16/10.4; overflow: hidden; border: 1px solid var(--kgx-line); background: var(--kgx-limestone);">
                      <img src="${esc(rp.thumbnailUrl)}" alt="${esc(rp.name)}" style="width:100%; height:100%; object-fit:cover; display:block;">
                    </div>
                    <div style="padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--kgx-line);">
                      <span  style="font-size: 11px; color: var(--kgx-green);">${esc(rp.projectCode)} — ${esc(rp.location)} — ${esc(rp.areaM2)} m²</span>
                      <h3 style="font-size: 23px; font-weight: 500; margin: 4px 0 0; color: var(--kgx-ink);">${esc(rp.name)}</h3>
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>
          </section>
        `
            : ''
        }
      `;

      body.querySelectorAll('[data-g-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-g-idx'));
          const item = galleryList[idx];
          if (!item) return;
          document.getElementById('projDetailMainImg').src = item.imageUrl;
          document.getElementById('projDetailImgCaption').textContent =
            `BẢN ẢNH ${String(idx + 1).padStart(2, '0')} / ${String(galleryList.length).padStart(2, '0')} — ${item.caption || p.name}`;
          body.querySelectorAll('[data-g-idx]').forEach((b) =>
            b.setAttribute('aria-current', b === btn ? 'true' : 'false')
          );
        });
      });

      if (hasDistinctBeforeAfter) {
        bindComparator(
          document.getElementById('modalComparator'),
          document.getElementById('modalBeforeClip'),
          document.getElementById('modalBeforeImg'),
          document.getElementById('modalCompareHandle')
        );
      }

      body.querySelectorAll('[data-rel-slug]').forEach((card) => {
        card.addEventListener('click', () =>
          openProjectDetail(card.getAttribute('data-rel-slug'), false, true)
        );
      });

      document.getElementById('inquireThisProjectBtn').addEventListener('click', () => {
        document.getElementById('leadProjectType').value = catLabel;
        document.getElementById('leadMessage').value =
          `Tôi quan tâm đến giải pháp thiết kế & thi công của công trình "${p.name}" (${p.areaM2}m²) và muốn đặt lịch làm việc cùng Kiến trúc sư.`;
        returnToHomeSection('lien-he', true);
        setTimeout(() => document.getElementById('leadName').focus(), 80);
      });

      document.getElementById('estimateThisProjectBtn').addEventListener('click', () => {
        state.estInput.projectType = p.category;
        state.estInput.areaM2 = p.areaM2;
        document.getElementById('estAreaRange').value = String(Math.min(800, p.areaM2));
        document.getElementById('estAreaInput').value = String(p.areaM2);
        renderEstimatorChoices();
        runEstimatorCalculation();
        returnToHomeSection('khai-toan', true);
      });
    } catch {
      body.innerHTML = `<div class="status-banner error visible">Lỗi kết nối máy chủ khi tải hồ sơ công trình.</div>`;
    }
  }

  // =========================================================================
  // 5. SERVICES ACCORDION & FULL-PAGE SERVICE MONOGRAPH
  // =========================================================================
  function renderServices() {
    const wrap = document.getElementById('servicesAccordion');
    if (!wrap) return;

    wrap.innerHTML = state.services
      .map((s, idx) => {
        const expanded = idx === state.activeServiceIdx;
        return `
          <div class="service-item ${expanded ? 'expanded' : ''}">
            <button type="button" class="service-trigger" data-svc-idx="${idx}" aria-expanded="${expanded ? 'true' : 'false'}">
              <span class="service-trigger-left">
                <h3 class="service-name">${esc(s.title)}</h3>
              </span>
              <span class="service-icon" aria-hidden="true">${expanded ? '—' : '+'}</span>
            </button>
            <div class="service-panel">
              <p style="margin: 0; font-size: 15px; color: var(--kgx-muted); line-height: 1.76; max-width: 62ch;">
                ${esc(s.shortSummary)}
              </p>
              <ul class="service-features-tags">
                ${(s.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}
              </ul>
              <div>
                <button type="button" class="btn-editorial-link" data-open-service="${esc(s.slug)}">
                  <span>Xem hồ sơ quy trình &amp; sản phẩm bàn giao</span>
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                    <path d="M3.5 10.5L10.5 3.5M5 3.5h5.5V9"/>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    wrap.querySelectorAll('[data-svc-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-svc-idx'));
        state.activeServiceIdx = idx;
        const s = state.services[idx];
        if (s) {
          document.getElementById('servicePreviewImg').src = s.coverImageUrl;
          document.getElementById('servicePreviewCode').textContent =
            `CHUYÊN MÔN — ${s.title.toUpperCase()}`;
          document.getElementById('servicePreviewText').textContent = s.shortSummary;
        }
        renderServices();
      });
    });

    wrap.querySelectorAll('[data-open-service]').forEach((btn) => {
      btn.addEventListener('click', () =>
        openServiceDetail(btn.getAttribute('data-open-service'), true)
      );
    });
  }

  async function openServiceDetail(slug, shouldPush = true) {
    const body = document.getElementById('detailDialogBody');
    const meta = document.getElementById('detailDialogMeta');

    enterSubpageMode(
      'dich-vu',
      shouldPush ? `/dich-vu/${encodeURIComponent(slug)}` : null
    );
    meta.textContent = 'ĐANG TẢI HỒ SƠ CHUYÊN MÔN...';
    body.innerHTML = `<p  style="font-size: 13px; color: var(--kgx-muted);">Đang tải quy trình kỹ thuật...</p>`;

    try {
      const res = await fetch(`/api/public/services/${encodeURIComponent(slug)}`);
      const payload = await res.json();
      if (!res.ok || !payload.ok) {
        body.innerHTML = `<div class="status-banner error visible">Không thể tải thông tin dịch vụ.</div>`;
        return;
      }
      const s = payload.data.service;
      meta.textContent = `CHUYÊN MÔN / ${s.title.toUpperCase()}`;

      body.innerHTML = `
        <header class="monograph-header">
          <div>
            <span class="section-eyebrow">HỒ SƠ NĂNG LỰC CHUYÊN MÔN</span>
            <h1 id="detailDialogTitle" class="monograph-title">${esc(s.title)}</h1>
          </div>
          <p class="monograph-summary-lead">${esc(s.shortSummary)}</p>
        </header>

        <div class="monograph-essay-grid" style="border-top: none; margin-top: 0; padding-top: 36px;">
          <div>
            <div style="aspect-ratio: 16/10; overflow: hidden; border: 1px solid var(--kgx-line); background: var(--kgx-limestone); margin-bottom: 28px;">
              <img src="${esc(s.coverImageUrl)}" alt="${esc(s.title)}" style="width:100%; height:100%; object-fit:cover; display:block;">
            </div>
            <span class="section-eyebrow">Phạm vi Thực hiện</span>
            <p style="font-size: 16px; line-height: 1.84; color: var(--kgx-ink); margin: 0;">${esc(s.description)}</p>
          </div>

          <div style="display: grid; gap: 28px;">
            <div style="padding: 28px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum);">
              <span  style="font-size: 11px; letter-spacing: 0.12em; color: var(--kgx-green); text-transform: uppercase; display: block; margin-bottom: 14px;">01 / Quy trình Làm việc Tiêu chuẩn</span>
              <ol class="timeline-ledger">
                ${(s.processSteps || [])
                  .map(
                    (st, i) => `
                  <li>
                    <span><strong  style="color:var(--kgx-green); margin-right:10px;">0${i + 1}</strong> ${esc(st)}</span>
                  </li>
                `
                  )
                  .join('')}
              </ol>
            </div>

            <div style="padding: 28px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum);">
              <span  style="font-size: 11px; letter-spacing: 0.12em; color: var(--kgx-green); text-transform: uppercase; display: block; margin-bottom: 14px;">02 / Bộ Hồ sơ &amp; Sản phẩm Bàn giao</span>
              <ul class="timeline-ledger">
                ${(s.deliverables || [])
                  .map(
                    (d) => `
                  <li><span>— ${esc(d)}</span></li>
                `
                  )
                  .join('')}
              </ul>
            </div>

            <button type="button" class="btn-primary btn-full-between" id="inquireServiceBtn">
              <span>Đặt lịch tư vấn dịch vụ ${esc(s.title)}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      `;

      document.getElementById('inquireServiceBtn').addEventListener('click', () => {
        document.getElementById('leadMessage').value =
          `Tôi cần tư vấn chi tiết về dịch vụ "${s.title}" của Không Gian Xanh.`;
        returnToHomeSection('lien-he', true);
        setTimeout(() => document.getElementById('leadName').focus(), 80);
      });
    } catch {
      body.innerHTML = `<div class="status-banner error visible">Lỗi kết nối máy chủ.</div>`;
    }
  }

  // =========================================================================
  // 6. DYNAMIC COST ESTIMATOR (Synced with Admin Price Versions)
  // =========================================================================
  function renderEstimatorChoices() {
    const cfg = state.estimatorConfig;
    if (!cfg) return;

    document.getElementById('estVersionBadge').textContent = cfg.versionCode;

    document.getElementById('estTypeOptions').innerHTML = cfg.typeMultipliers
      .map(
        (t) => `
        <button type="button" class="choice-card" data-est-type="${esc(t.code)}" aria-pressed="${state.estInput.projectType === t.code ? 'true' : 'false'}">
          <span class="choice-card-title">${esc(t.label)}</span>
          <span class="choice-card-sub">Hệ số ×${Number(t.multiplier).toFixed(2)}</span>
        </button>
      `
      )
      .join('');

    document.getElementById('estStyleOptions').innerHTML = cfg.styleMultipliers
      .map(
        (s) => `
        <button type="button" class="choice-card" data-est-style="${esc(s.code)}" aria-pressed="${state.estInput.style === s.code ? 'true' : 'false'}">
          <span class="choice-card-title">${esc(s.label)}</span>
          <span class="choice-card-sub">${esc(s.subtitle)}</span>
        </button>
      `
      )
      .join('');

    document.getElementById('estGradeOptions').innerHTML = cfg.materialGrades
      .map(
        (g) => `
        <button type="button" class="choice-card" data-est-grade="${esc(g.code)}" aria-pressed="${state.estInput.materialGrade === g.code ? 'true' : 'false'}">
          <span class="choice-card-title">${esc(g.label)}</span>
          <span class="choice-card-sub">${esc(g.description)}</span>
        </button>
      `
      )
      .join('');

    document.getElementById('estScopeOptions').innerHTML = cfg.scopeOptions
      .map(
        (sc) => `
        <button type="button" class="choice-card" data-est-scope="${esc(sc.code)}" aria-pressed="${state.estInput.scope === sc.code ? 'true' : 'false'}">
          <span class="choice-card-title">${esc(sc.label)}</span>
          <span class="choice-card-sub">${esc(sc.description)}</span>
        </button>
      `
      )
      .join('');

    document.querySelectorAll('[data-est-type]').forEach((b) =>
      b.addEventListener('click', () => {
        state.estInput.projectType = b.getAttribute('data-est-type');
        renderEstimatorChoices();
        runEstimatorCalculation();
      })
    );
    document.querySelectorAll('[data-est-style]').forEach((b) =>
      b.addEventListener('click', () => {
        state.estInput.style = b.getAttribute('data-est-style');
        renderEstimatorChoices();
        runEstimatorCalculation();
      })
    );
    document.querySelectorAll('[data-est-grade]').forEach((b) =>
      b.addEventListener('click', () => {
        state.estInput.materialGrade = b.getAttribute('data-est-grade');
        renderEstimatorChoices();
        runEstimatorCalculation();
      })
    );
    document.querySelectorAll('[data-est-scope]').forEach((b) =>
      b.addEventListener('click', () => {
        state.estInput.scope = b.getAttribute('data-est-scope');
        renderEstimatorChoices();
        runEstimatorCalculation();
      })
    );
  }

  async function runEstimatorCalculation() {
    document.getElementById('estAreaLabel').textContent = String(state.estInput.areaM2);
    try {
      const res = await fetch('/api/public/estimator/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.estInput),
      });
      const payload = await res.json();
      if (!res.ok || !payload.ok) return;
      const c = payload.data;
      state.latestCalculation = c;

      document.getElementById('estVersionBadge').textContent = c.versionCode;
      document.getElementById('estTotalDisplay').textContent = formatVnd(
        c.estimatedTotalVnd
      );
      document.getElementById('estRangeDisplay').textContent =
        `${formatShortMillion(c.rangeMinVnd)} — ${formatShortMillion(c.rangeMaxVnd)}`;

      const discEl = document.getElementById('estDiscountNotice');
      if (c.discountVnd > 0) {
        discEl.textContent = `Đã áp dụng ưu đãi khấu trừ ${formatVnd(c.discountVnd)} phí thiết kế khi thi công trọn gói.`;
      } else {
        discEl.textContent = `Bao gồm trọn bộ hồ sơ kỹ thuật thi công & dự toán BOQ.`;
      }

      document.getElementById('estBreakdownList').innerHTML = c.breakdown
        .map(
          (item) => `
          <li class="breakdown-item">
            <div style="display: flex; justify-content: space-between; gap: 10px;">
              <span>${esc(item.label)} (${item.sharePct}%)</span>
              <strong class="tabular-nums">${esc(formatShortMillion(item.amountVnd))}</strong>
            </div>
            <div class="breakdown-bar-track">
              <div class="breakdown-bar-fill" style="width: ${item.sharePct}%"></div>
            </div>
          </li>
        `
        )
        .join('');

      document.getElementById('estDesignTime').textContent = c.designTimeline;
      document.getElementById('estBuildTime').textContent = c.constructionTimeline;
      document.getElementById('estFactorsList').innerHTML = c.influencingFactors
        .map((f) => `<li>${esc(f)}</li>`)
        .join('');
      document.getElementById('estDisclaimer').textContent = '*' + c.disclaimer;
    } catch {
      // Silent fallback
    }
  }

  // =========================================================================
  // 7. CONTACT & LEAD SUBMISSION (Validated Client + Server Persistence)
  // =========================================================================
  function setupLeadForm() {
    const form = document.getElementById('leadForm');
    const transferBtn = document.getElementById('transferEstimateBtn');
    const clearBadgeBtn = document.getElementById('clearAttachedEstimateBtn');

    if (transferBtn) {
      transferBtn.addEventListener('click', () => {
        if (!state.latestCalculation) return;
        const c = state.latestCalculation;
        state.attachedEstimate = { ...state.estInput };

        document.getElementById('attachedEstimateBadge').classList.add('active');
        document.getElementById('attachedEstimateSummary').textContent =
          `${c.inputs.projectTypeLabel} • ${c.inputs.areaM2}m² • ${c.inputs.styleLabel} • ${c.inputs.materialGradeLabel} (~${formatVnd(c.estimatedTotalVnd)} | ${c.versionCode})`;

        document.getElementById('leadProjectType').value = c.inputs.projectTypeLabel;
        document.getElementById('leadMessage').value =
          `Yêu cầu nhận bảng dự toán chi tiết (BOQ) cho cấu hình: ${c.inputs.projectTypeLabel} ${c.inputs.areaM2}m², phong cách ${c.inputs.styleLabel}, vật liệu ${c.inputs.materialGradeLabel}.`;

        document.getElementById('lien-he').scrollIntoView({ behavior: 'smooth' });
        document.getElementById('leadName').focus();
      });
    }

    if (clearBadgeBtn) {
      clearBadgeBtn.addEventListener('click', () => {
        state.attachedEstimate = null;
        document.getElementById('attachedEstimateBadge').classList.remove('active');
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      ['customerName', 'phone', 'email'].forEach((field) => {
        const errSpan = document.getElementById(`err-${field}`);
        if (errSpan) errSpan.textContent = '';
      });
      form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));

      const banner = document.getElementById('leadStatusBanner');
      banner.className = 'status-banner';
      banner.textContent = '';

      const customerName = document.getElementById('leadName').value.trim();
      const rawPhone = document.getElementById('leadPhone').value.trim();
      const normalizedPhone = rawPhone.replace(/[\s.\-()]/g, '');
      const email = document.getElementById('leadEmail').value.trim();

      let firstInvalid = null;
      if (customerName.length < 2) {
        document.getElementById('err-customerName').textContent =
          'Vui lòng nhập họ tên Gia chủ (tối thiểu 2 ký tự).';
        const el = document.getElementById('leadName');
        el.classList.add('invalid');
        firstInvalid = firstInvalid || el;
      }
      if (!/^(0|\+84)(3|5|7|8|9)[0-9]{8}$/.test(normalizedPhone)) {
        document.getElementById('err-phone').textContent =
          'Vui lòng nhập số điện thoại di động hợp lệ tại Việt Nam (10 chữ số).';
        const el = document.getElementById('leadPhone');
        el.classList.add('invalid');
        firstInvalid = firstInvalid || el;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        document.getElementById('err-email').textContent =
          'Địa chỉ Email chưa đúng định dạng.';
        const el = document.getElementById('leadEmail');
        el.classList.add('invalid');
        firstInvalid = firstInvalid || el;
      }
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const submitBtn = document.getElementById('leadSubmitBtn');
      const submitLabel = document.getElementById('leadSubmitLabel');
      submitBtn.disabled = true;
      submitLabel.textContent = 'Đang lưu hồ sơ lên máy chủ...';

      try {
        const payload = {
          customerName,
          phone: normalizedPhone,
          email,
          projectLocation: document.getElementById('leadLocation').value,
          projectType: document.getElementById('leadProjectType').value,
          serviceInterest: document.getElementById('leadService').value,
          preferredDate: document.getElementById('leadPreferredDate').value,
          message: document.getElementById('leadMessage').value.trim(),
          estimatorInputs: state.attachedEstimate,
          _hp_website: document.getElementById('hpWebsite').value,
        };

        const res = await fetch('/api/public/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();

        if (!res.ok || !result.ok) {
          if (result.error?.fields) {
            for (const [k, msg] of Object.entries(result.error.fields)) {
              const span = document.getElementById(`err-${k}`);
              if (span) span.textContent = String(msg);
            }
          }
          banner.className = 'status-banner error visible';
          banner.textContent =
            result.error?.message ||
            'Chưa thể lưu yêu cầu tư vấn. Quý khách vui lòng kiểm tra lại hoặc gọi Hotline 0909 888 234.';
          return;
        }

        form.reset();
        state.attachedEstimate = null;
        document.getElementById('attachedEstimateBadge').classList.remove('active');

        banner.className = 'status-banner success visible';
        banner.innerHTML = `
          <strong style="display:block; margin-bottom: 4px;">Đã tiếp nhận thành công — Mã hồ sơ: <span >${esc(result.data.leadCode)}</span></strong>
          <span>${esc(result.data.confirmationMessage)}</span>
        `;
      } catch {
        banner.className = 'status-banner error visible';
        banner.textContent =
          'Không thể kết nối đến máy chủ Không Gian Xanh. Dữ liệu bạn nhập vẫn được giữ nguyên trên biểu mẫu để gửi lại.';
      } finally {
        submitBtn.disabled = false;
        submitLabel.textContent = 'Gửi yêu cầu tư vấn';
      }
    });
  }

  // =========================================================================
  // 8. CLEAN URL & QUERY ROUTE RESOLVER
  // =========================================================================
  function resolveUrlRoute(shouldPush = false) {
    const pathname = window.location.pathname || '/';
    const params = new URLSearchParams(window.location.search);

    if (params.get('previewProject')) {
      openProjectDetail(params.get('previewProject'), true, false);
      return;
    }
    if (params.get('project')) {
      openProjectDetail(params.get('project'), false, shouldPush);
      return;
    }
    if (params.get('service')) {
      openServiceDetail(params.get('service'), shouldPush);
      return;
    }

    if (pathname.startsWith('/du-an/')) {
      const slug = decodeURIComponent(pathname.slice('/du-an/'.length).replace(/\/$/, ''));
      if (slug) {
        openProjectDetail(slug, false, false);
        return;
      }
    }
    if (pathname.startsWith('/dich-vu/')) {
      const slug = decodeURIComponent(
        pathname.slice('/dich-vu/'.length).replace(/\/$/, '')
      );
      if (slug) {
        openServiceDetail(slug, false);
        return;
      }
    }

    const sectionPathMap = {
      '/du-an': 'du-an',
      '/dich-vu': 'dich-vu',
      '/ve-kgx': 've-kgx',
      '/xuong-san-xuat': 'xuong-san-xuat',
      '/khai-toan': 'khai-toan',
      '/lien-he': 'lien-he',
    };
    if (sectionPathMap[pathname]) {
      returnToHomeSection(sectionPathMap[pathname], false);
      return;
    }

    if (state.inSubpage) {
      returnToHomeSection(null, false);
    }
  }

  // =========================================================================
  // 9. BOOTSTRAP INITIALIZATION
  // =========================================================================
  async function bootstrap() {
    setupNavigation();
    setupLeadForm();

    document.querySelectorAll('#portfolioFilters .filter-tab').forEach((btn) => {
      btn.addEventListener('click', () =>
        selectCategory(btn.getAttribute('data-cat'))
      );
    });

    const rangeEl = document.getElementById('estAreaRange');
    const numEl = document.getElementById('estAreaInput');
    rangeEl.addEventListener('input', () => {
      state.estInput.areaM2 = Number(rangeEl.value);
      numEl.value = rangeEl.value;
      runEstimatorCalculation();
    });
    numEl.addEventListener('change', () => {
      const clamped = Math.max(30, Math.min(2000, Number(numEl.value) || 140));
      state.estInput.areaM2 = clamped;
      numEl.value = String(clamped);
      rangeEl.value = String(Math.min(800, clamped));
      runEstimatorCalculation();
    });

    bindComparator(
      document.getElementById('mainComparator'),
      document.getElementById('mainBeforeClip'),
      document.getElementById('mainBeforeImg'),
      document.getElementById('mainCompareHandle')
    );

    try {
      const res = await fetch('/api/public/bootstrap');
      const payload = await res.json();
      if (res.ok && payload.ok) {
        state.pages = payload.data.pages || {};
        state.projects = payload.data.projects || [];
        state.services = payload.data.services || [];
        state.testimonials = payload.data.testimonials || [];
        state.estimatorConfig = payload.data.estimatorConfig || null;

        renderHeroAndCms();
        updateFilterCounts();
        renderPortfolio();
        renderServices();
        renderEstimatorChoices();
        await runEstimatorCalculation();
      }
    } catch (err) {
      console.error('Bootstrap error:', err);
    }

    resolveUrlRoute(false);

    // Opt-in Design Tweaks Panel ONLY when ?tweaks=1 is explicitly passed
    const params = new URLSearchParams(window.location.search);
    if (params.get('tweaks') === '1' && window.UDTweaks) {
      window.UDTweaks.init({
        storageKey: 'kgx-public-editorial-tweaks',
        controls: [
          {
            id: 'theme',
            label: 'Chế độ Bề mặt',
            type: 'select',
            options: ['paper-light', 'studio-dusk'],
            default: 'paper-light',
            attr: 'data-theme',
          },
          {
            id: 'brandGreen',
            label: 'Sắc Xanh KGX',
            type: 'color',
            default: getComputedStyle(document.documentElement).getPropertyValue('--kgx-green').trim(),
            cssVar: '--kgx-green',
          },
        ],
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
