import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/VibeCode/KGX';
const tokensCss = fs.readFileSync(path.join(root, 'kgx-app/shared/design-tokens.css'), 'utf8').replace('--kgx-paper: #F4F1EA', '--kgx-paper: #FFFFFF').replaceAll('#FAF8F3', '#FAFAFA').replaceAll('#EAE5DA', '#F5F5F5').replaceAll('#D4CEC2', '#E5E5E5').replaceAll("'Cormorant Garamond', Georgia, 'Times New Roman', serif", "'Montserrat', 'Be Vietnam Pro', Arial, sans-serif");
const publicCss = fs.readFileSync(path.join(root, 'kgx-app/public/styles.css'), 'utf8');
const adminCss = fs.readFileSync(path.join(root, 'kgx-app/admin/admin.css'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Không Gian Xanh (KGX) — Architectural Monograph &amp; Studio Atelier (Unified Redesign Mockup)</title>
  <meta name="description" content="Bản thiết kế đồng nhất Architectural Monograph & Studio Atelier v3.0 cho Không Gian Xanh (KGX): Trang chủ, Hồ sơ chuyên khảo công trình, Cổng xác thực Studio và Hệ thống Quản trị Atelier CMS/CRM.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600&family=JetBrains+Mono:wght@400;500;600;700&display=swap&subset=vietnamese,latin-ext" rel="stylesheet">
  <style>
${tokensCss}
${publicCss}
${adminCss}
    /* Unified Architectural Folio Switcher Ribbon (0px T-Square, Zero Plastic SaaS Pills) */
    .folio-switcher-ribbon {
      background: #141815;
      color: #F4F1EA;
      border-bottom: 1px solid rgba(244, 241, 234, 0.16);
      padding: 0 24px;
      min-height: 42px;
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      justify-content: space-between;
      gap: 12px;
      font-family: var(--font-mono);
      font-size: 11px;
      letter-spacing: 0.06em;
      z-index: 80;
      position: relative;
    }
    .folio-ribbon-brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 0;
      color: #B6B1A5;
    }
    .folio-ribbon-brand strong {
      color: #9CC0A4;
      font-weight: 600;
      letter-spacing: 0.1em;
    }
    .folio-switch-tabs {
      display: inline-flex;
      flex-wrap: wrap;
      border-left: 1px solid rgba(244, 241, 234, 0.14);
    }
    .folio-tab-btn {
      background: transparent;
      color: #CFCAC0;
      border: none;
      border-right: 1px solid rgba(244, 241, 234, 0.14);
      border-radius: 0;
      padding: 10px 16px;
      min-height: 42px;
      font-family: var(--font-mono);
      font-size: 11px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      cursor: pointer;
      transition: background 180ms ease, color 180ms ease;
    }
    .folio-tab-btn:hover {
      background: rgba(244, 241, 234, 0.06);
      color: #ffffff;
    }
    .folio-tab-btn[aria-selected="true"] {
      background: var(--kgx-green);
      color: #ffffff;
      font-weight: 600;
    }
    @media (max-width: 900px) {
      .folio-switcher-ribbon {
        padding: 8px 14px;
      }
      .folio-switch-tabs {
        width: 100%;
        border-top: 1px solid rgba(244, 241, 234, 0.14);
      }
      .folio-tab-btn {
        flex: 1 1 48%;
        border-bottom: 1px solid rgba(244, 241, 234, 0.12);
      }
    }

    /* KGX white surfaces and Vietnamese typography, shared by every mockup view. */
    body { font-feature-settings: "kern" 1, "liga" 1; font-kerning: normal; text-rendering: optimizeLegibility; }
    h1, h2, h3, h4, .font-serif { font-synthesis: none; }
    .hero-title, .section-title, .monograph-title { line-height: 1.3; letter-spacing: -0.025em; }
    sup { font-size: .7em; line-height: 0; vertical-align: super; }
    .site-header { background: #FFFFFF; }
    .desktop-nav { gap: 20px; }
    .nav-group { position: relative; }
    .nav-toggle { align-items: center; min-height: 44px; font-family: var(--font-sans); background: transparent; border: 0; border-bottom: 1px solid transparent; cursor: pointer; letter-spacing: .025em; gap: 10px; }
    .nav-chevron { width: 6px; height: 6px; border-right: 1px solid; border-bottom: 1px solid; transform: rotate(45deg); transition: transform 180ms ease; }
    .nav-toggle[aria-expanded="true"] .nav-chevron { transform: rotate(225deg); }
    .nav-dropdown { position: absolute; top: 100%; left: 0; width: max-content; min-width: 260px; max-width: min(360px, 90vw); padding: 8px; background: #FFFFFF; border: 1px solid #E5E5E5; border-top-color: #171715; z-index: 60; }
    .nav-dropdown[hidden] { display: none; }
    .desktop-nav .nav-group:last-child .nav-dropdown { left: auto; right: 0; }
    .nav-dropdown a, .mobile-drawer-links .nav-dropdown a { display: flex; align-items: center; min-height: 44px; padding: 12px; font: 500 14px/1.6 var(--font-sans); color: #171715; text-decoration: none; border: 0; transition: background 180ms ease, color 180ms ease; white-space: normal; }
    .nav-dropdown a:hover { background: #F5F5F5; color: var(--kgx-green); }
    .nav-toggle:focus-visible, .nav-dropdown a:focus-visible { outline: 2px solid var(--kgx-green); outline-offset: 2px; }
    .mobile-drawer { max-height: calc(100dvh - 80px); overflow-y: auto; background: #FFFFFF; }
    .mobile-drawer .nav-toggle { width: 100%; justify-content: space-between; border-bottom: 1px solid #E5E5E5; padding: 14px 2px; text-align: left; font-size: 15px; }
    .mobile-drawer .nav-dropdown { position: static; width: 100%; min-width: 0; max-width: none; background: #FAFAFA; }
    .admin-sidebar { background: #FAFAFA; border-right: 1px solid #E5E5E5; color: #171715; }
    .admin-sidebar .side-nav-btn, .admin-sidebar a, .admin-sidebar .sidebar-brand-sub, .admin-sidebar .sidebar-tech-meta { color: #171715; }
    .admin-sidebar svg text { fill: #236130; }
    .admin-sidebar .side-nav-btn:hover { background: #F5F5F5; color: #236130; } .admin-sidebar .side-nav-btn[aria-current="page"] { color: #236130; background: #F5F5F5; border-left-color: #236130; } .admin-sidebar .nav-count-pill { color: #171715; border-color: #E5E5E5; }
    .admin-sidebar .sidebar-footer, .admin-sidebar .sidebar-brand { border-color: #E5E5E5; }
    @media (max-width: 768px) { .header-cta-btn, .mobile-menu-btn { min-height: 44px; } }
    @media (max-width: 374px) { .header-cta-btn { display: none; } }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; transition: none !important; animation: none !important; } }
    .desktop-nav { gap: 14px; } .desktop-nav > .nav-link { align-items: center; } .desktop-nav > .nav-link, .desktop-nav .nav-toggle { font-size: 11px; letter-spacing: 0; min-height:44px; }
    .menu-editor-group { padding:20px; margin:20px 0; border:1px solid #E5E5E5; min-width:0; }
    .menu-editor-row { display:grid; grid-template-columns:1fr 1fr auto; gap:12px; align-items:end; margin:12px 0; }
    .menu-editor-row label { display:grid; gap:8px; font-size:13px; } .menu-editor-children { padding-left:24px; border-left:1px solid #E5E5E5; }
    .menu-row-actions, .menu-editor-actions { display:flex; flex-wrap:wrap; gap:8px; } .menu-row-actions button, .menu-editor-actions button { min-height:44px; min-width:44px; }
    .mobile-drawer-links > .nav-link { min-height:48px; font:500 15px/1.6 var(--font-sans); }
    @media (min-width:1181px) and (max-width:1350px) { .header-inner { gap:12px; } .desktop-nav { gap:9px; } .header-inner .brand-logo { width:150px; } .header-cta-btn { padding:12px; letter-spacing:0; } }
    @media (max-width:768px) { .menu-editor-row { grid-template-columns:1fr; } .menu-editor-children { padding-left:12px; } }
  </style>
</head>
<body>
  <a href="#surfacePublicWrapper" class="skip-link">Chuyển đến nội dung chính</a>

  <!-- Architectural Folio Switcher Ribbon (4 Unified Views) -->
  <div class="folio-switcher-ribbon" role="region" aria-label="Chuyển đổi các mặt trang thiết kế đồng bộ KGX">
    <div class="folio-ribbon-brand">
      <strong>KGX MONOGRAPH &amp; ATELIER v3.0</strong>
      <span>• Hệ thiết kế đồng nhất 04 phân khu (Bản chạy trực tiếp SQLite: http://127.0.0.1:4780)</span>
    </div>
    <div class="folio-switch-tabs" role="tablist">
      <button type="button" role="tab" class="folio-tab-btn" data-surface="home" aria-selected="true">Trang chủ Chuyên khảo</button>
      <button type="button" role="tab" class="folio-tab-btn" data-surface="subpage" aria-selected="false">Trang Chi tiết Công trình</button>
      <button type="button" role="tab" class="folio-tab-btn" data-surface="login" aria-selected="false">Cổng Xác thực Studio</button>
      <button type="button" role="tab" class="folio-tab-btn" data-surface="admin" aria-selected="false">Quản trị Atelier CMS/CRM</button>
    </div>
  </div>

  <!-- ===================================================================== -->
  <!-- PUBLIC WEBSITE SHELL (SHARED HEADER + HOME + SUB-PAGE + FOOTER)       -->
  <!-- ===================================================================== -->
  <div id="surfacePublicWrapper">
    <header class="site-header" id="mTopHeader">
      <div class="container-kgx header-inner">
        <a href="#m-hero" id="mLogoHomeLink" class="brand-logo" aria-label="Không Gian Xanh — Trang chủ">
          <svg viewBox="0 0 380 152" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
            <polygon points="18,52 21,49.5 21,102 18,102" fill="#888B8D"/>
            <polygon points="23,48 26,45.5 26,102 23,102" fill="#888B8D"/>
            <polygon points="28,44 31,41.5 31,102 28,102" fill="#888B8D"/>
            <polygon points="33,40 44,48 44,102 33,102" fill="#236130"/>
            <polygon points="47,22 75,2 75,102 47,102" fill="#236130"/>
            <polygon points="78,5 83,10 83,102 78,102" fill="#888B8D"/>
            <polygon points="87,13 92,18 92,102 87,102" fill="#888B8D"/>
            <polygon points="96,21 100,25 100,102 96,102" fill="#888B8D"/>
            <polygon points="81,36 106,19 106,102 81,102" fill="#236130"/>
            <polygon points="109,22 114,27 114,102 109,102" fill="#888B8D"/>
            <polygon points="118,30 123,35 123,102 118,102" fill="#888B8D"/>
            <polygon points="127,38 131,42 131,102 127,102" fill="#888B8D"/>
            <polygon points="116,52 134,38 134,102 116,102" fill="#236130"/>
            <polygon points="137,41 140,44 140,102 137,102" fill="#888B8D"/>
            <polygon points="143,46 146,49 146,102 143,102" fill="#888B8D"/>
            <polygon points="149,51 152,54 152,102 149,102" fill="#888B8D"/>
            <path d="M162 53H181V73L205 53H230L199 77L233 102H207L181 82V102H162V53Z" fill="#236130"/>
            <path d="M267 52C285 52 298 57 303 65H281C278 62 273 61 266 61C252 61 245 68 245 78C245 88 252 94 267 94C276 94 282 92 284 87H265V77H304V102H288L286 97C280 101 272 103 262 103C239 103 225 92 225 78C225 62 240 52 267 52Z" fill="#236130"/>
            <polygon points="308,102 357,53 377,53 328,102" fill="#236130"/>
            <polygon points="310,53 330,53 342,65 332,75" fill="#236130"/>
            <polygon points="353,80 363,70 377,102 357,102" fill="#236130"/>
            <rect x="14" y="106" width="363" height="3" fill="#888B8D"/>
            <text x="195" y="129" text-anchor="middle" fill="#236130" font-family="'Be Vietnam Pro', sans-serif" font-weight="700" font-size="21.5" letter-spacing="2.4">KHÔNG GIAN XANH</text>
            <text x="195" y="147" text-anchor="middle" fill="#236130" font-family="'Be Vietnam Pro', sans-serif" font-weight="600" font-size="12.5" letter-spacing="1.1">KIẾN TRÚC - XÂY DỰNG - NỘI THẤT</text>
          </svg>
        </a>

        <nav class="desktop-nav" aria-label="Điều hướng chính"><div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="desktop-submenu-0">Dịch Vụ<span class="nav-chevron" aria-hidden="true"></span></button><div id="desktop-submenu-0" class="nav-dropdown" hidden><a href="#m-services" data-mnav="m-services" data-nav-action="service:0">Thiết Kế &amp; Thi Công Kiến Trúc</a><a href="#m-services" data-mnav="m-services" data-nav-action="service:2">Thiết Kế &amp; Thi Công Xây Dựng</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="desktop-submenu-1">Dự Án<span class="nav-chevron" aria-hidden="true"></span></button><div id="desktop-submenu-1" class="nav-dropdown" hidden><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:architecture">Thiết Kế Kiến Trúc</a><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:interior">Thiết Kế Nội Thất</a><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:completed">Thi Công &amp; Hoàn Thiện</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="desktop-submenu-2">Tin Tức<span class="nav-chevron" aria-hidden="true"></span></button><div id="desktop-submenu-2" class="nav-dropdown" hidden><a href="#m-about" data-mnav="m-about">Góc Nhìn Gia Chủ</a><a href="#m-estimator" data-mnav="m-estimator">Cẩm Nang Xây Nhà</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="desktop-submenu-3">Hồ Sơ & Báo Giá<span class="nav-chevron" aria-hidden="true"></span></button><div id="desktop-submenu-3" class="nav-dropdown" hidden><a href="#m-estimator" data-mnav="m-estimator" data-nav-action="quote:design">Tư Vấn &amp; Báo Giá Thiết Kế</a><a href="#m-estimator" data-mnav="m-estimator" data-nav-action="quote:build">Tư Vấn &amp; Báo Giá Thi Công</a></div></div></nav>

        <div class="header-actions">
          <a href="#m-contact" class="btn-primary header-cta-btn" data-mnav="m-contact">Đặt lịch tư vấn</a>
          <button type="button" id="mMobileBtn" class="mobile-menu-btn" aria-expanded="false" aria-controls="mMobileDrawer" aria-label="Mở menu điều hướng">
            <svg width="18" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <line x1="0" y1="2" x2="18" y2="2"></line>
              <line x1="0" y1="7" x2="18" y2="7"></line>
              <line x1="0" y1="12" x2="18" y2="12"></line>
            </svg>
            <span>Menu</span>
          </button>
        </div>
      </div>

      <nav id="mMobileDrawer" class="mobile-drawer" aria-label="Điều hướng di động">
        <div class="mobile-drawer-links"><div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="mobile-submenu-0">Dịch Vụ<span class="nav-chevron" aria-hidden="true"></span></button><div id="mobile-submenu-0" class="nav-dropdown" hidden><a href="#m-services" data-mnav="m-services" data-nav-action="service:0">Thiết Kế &amp; Thi Công Kiến Trúc</a><a href="#m-services" data-mnav="m-services" data-nav-action="service:2">Thiết Kế &amp; Thi Công Xây Dựng</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="mobile-submenu-1">Dự Án<span class="nav-chevron" aria-hidden="true"></span></button><div id="mobile-submenu-1" class="nav-dropdown" hidden><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:architecture">Thiết Kế Kiến Trúc</a><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:interior">Thiết Kế Nội Thất</a><a href="#m-projects" data-mnav="m-projects" data-nav-action="project:completed">Thi Công &amp; Hoàn Thiện</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="mobile-submenu-2">Tin Tức<span class="nav-chevron" aria-hidden="true"></span></button><div id="mobile-submenu-2" class="nav-dropdown" hidden><a href="#m-about" data-mnav="m-about">Góc Nhìn Gia Chủ</a><a href="#m-estimator" data-mnav="m-estimator">Cẩm Nang Xây Nhà</a></div></div>
<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="mobile-submenu-3">Hồ Sơ & Báo Giá<span class="nav-chevron" aria-hidden="true"></span></button><div id="mobile-submenu-3" class="nav-dropdown" hidden><a href="#m-estimator" data-mnav="m-estimator" data-nav-action="quote:design">Tư Vấn &amp; Báo Giá Thiết Kế</a><a href="#m-estimator" data-mnav="m-estimator" data-nav-action="quote:build">Tư Vấn &amp; Báo Giá Thi Công</a></div></div></div>
      </nav>
    </header>

    <!-- =================================================================== -->
    <!-- SURFACE 01: HOME MONOGRAPH                                          -->
    <!-- =================================================================== -->
    <main id="protoHomeMain">
      <!-- HERO -->
      <section id="m-hero" class="hero-section">
        <div class="hero-grid">
          <div class="hero-manifesto">
            <div>
              <div class="eyebrow-row">
                <span>THỰC HÀNH KIẾN TRÚC TỪ 2011</span>
                <span>TP.HCM • VŨNG TÀU • ĐÀ NẴNG</span>
              </div>

              <h1 class="hero-title">
                Kiến tạo không gian sống <em class="italic-accent">bền vững</em> từ giải pháp vi khí hậu &amp; xưởng chế tác riêng.
              </h1>

              <p class="hero-lead">
                Không Gian Xanh (KGX) là đơn vị tư vấn thiết kế kiến trúc, thi công xây dựng và sản xuất nội thất trọn gói một đầu mối — bảo toàn trọn vẹn tỷ lệ bản vẽ đến từng chi tiết mộc tại nhà xưởng 2.500m².
              </p>

              <div class="hero-cta-group">
                <a href="#m-projects" class="btn-primary">
                  <span>Khám phá công trình</span>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                    <path d="M3 8h10M9 4l4 4-4 4"/>
                  </svg>
                </a>
                <a href="#m-contact" class="btn-editorial-link">
                  <span>Nhận tư vấn cùng Kiến trúc sư chủ trì</span>
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                    <path d="M3.5 10.5L10.5 3.5M5 3.5h5.5V9"/>
                  </svg>
                </a>
              </div>
            </div>

            <div class="hero-pillars" aria-label="Năng lực cốt lõi Không Gian Xanh">
              <div class="hero-pillar-item">
                <span class="pillar-label">Hành trình</span>
                <span class="pillar-val tabular-nums">Từ 2011</span>
                <span class="pillar-sub">TP.HCM • Vũng Tàu • Đà Nẵng</span>
              </div>
              <div class="hero-pillar-item">
                <span class="pillar-label">Chế tác nội bộ</span>
                <span class="pillar-val tabular-nums">2.500 m²</span>
                <span class="pillar-sub">Xưởng mộc CNC &amp; Sơn 5 lớp</span>
              </div>
              <div class="hero-pillar-item">
                <span class="pillar-label">Cam kết kỹ thuật</span>
                <span class="pillar-val tabular-nums">05 – 10 Năm</span>
                <span class="pillar-sub">Bảo hành kết cấu &amp; Nội thất</span>
              </div>
            </div>
          </div>

          <div class="hero-plate-col">
            <div class="hero-img-frame" data-image-slot="mockup-hero">
              <img id="mHeroImg" src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=82" alt="Công trình tiêu biểu Không Gian Xanh">
            </div>

            <div class="hero-caption-bar">
              <div>
                <div class="hero-caption-meta">
                  <span id="mHeroCode" class="hero-caption-code">HỒ SƠ #KGX—01</span>
                  <span aria-hidden="true">—</span>
                  <span id="mHeroLoc">ĐƯỜNG 3/2, VŨNG TÀU • 360 M²</span>
                </div>
                <button type="button" id="mHeroTitle" class="hero-caption-title-btn">
                  Lavida Residences — Biệt thự nghỉ dưỡng nhiệt đới &amp; Nội thất gỗ Óc Chó
                </button>
              </div>
              <div class="slide-switcher" id="mHeroSlides"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 01. PORTFOLIO -->
      <section id="m-projects" class="section-block">
        <div class="container-kgx">
          <div class="portfolio-toolbar">
            <div>
              <span class="section-eyebrow">Danh mục Hồ sơ Công trình</span>
              <h2 class="section-heading">Tuyển tập dự án thiết kế &amp; thi công</h2>
            </div>
            <div class="filter-bar" id="mPortfolioFilters" role="tablist"></div>
          </div>
          <div id="mProjectsGrid" class="projects-grid"></div>
        </div>
      </section>

      <!-- 02. SERVICES -->
      <section id="m-services" class="section-block section-limestone">
        <div class="container-kgx">
          <div class="services-layout">
            <div class="services-intro-col">
              <span class="section-eyebrow">Năng lực Thực hành Chuyên sâu</span>
              <h2 class="section-heading">Một đầu mối chịu trách nhiệm xuyên suốt.</h2>
              <p class="services-lead">
                Kiến trúc sư chủ trì phối hợp trực tiếp cùng Kỹ sư kết cấu và Quản đốc nhà xưởng ngay từ bản phác thảo đầu tiên — triệt tiêu hoàn toàn độ vênh giữa bản vẽ 3D và công trình thực tế.
              </p>

              <div class="services-sticky-card">
                <div class="services-preview-frame" data-image-slot="mockup-service-preview">
                  <img id="mSvcImg" src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1100&q=80" alt="Minh họa dịch vụ">
                </div>
                <div class="services-plate-meta">
                  <span id="mSvcCaption" class="font-mono">CHUYÊN MÔN — THIẾT KẾ KIẾN TRÚC</span>
                  <p id="mSvcSubText">Phân tích vi khí hậu nhiệt đới, tổ chức thông gió tự nhiên và mặt bằng công năng đa thế hệ.</p>
                </div>
              </div>
            </div>

            <div id="mServicesList" class="services-list"></div>
          </div>
        </div>
      </section>

      <!-- 03. ABOUT KGX (Shared-Hairline Philosophy Ledger + Monograph Voices) -->
      <section id="m-about" class="section-block">
        <div class="container-kgx">
          <div class="about-grid">
            <div>
              <span class="section-eyebrow">Bản sắc Không Gian Xanh</span>
              <h2 class="section-heading">Mười lăm năm kiên định với giá trị thật của không gian ở.</h2>
            </div>
            <p class="about-lead">
              Ra đời năm 2011, Không Gian Xanh phát triển mô hình khép kín Thiết kế – Xây dựng – Xưởng chế tác nội thất tại TP.HCM, Bà Rịa – Vũng Tàu và Đà Nẵng, lấy giải pháp vi khí hậu nhiệt đới và độ bền vật liệu làm thước đo chất lượng.
            </p>
          </div>

          <div class="pillars-ledger">
            <article class="pillar-ledger-cell">
              <span class="pillar-roman font-serif">I.</span>
              <span class="pillar-box-code">TRIẾT LÝ KIẾN TRÚC</span>
              <h3>Tổ chức Vi khí hậu Tự nhiên</h3>
              <p>Phân tích hướng nắng gắt và luồng gió biển/đô thị để bố trí giếng trời đối lưu, khoảng đệm xanh và hệ lam chắn bức xạ nhiệt hiệu quả.</p>
            </article>
            <article class="pillar-ledger-cell">
              <span class="pillar-roman font-serif">II.</span>
              <span class="pillar-box-code">NĂNG LỰC CHẾ TÁC</span>
              <h3>Xưởng Mộc Nội bộ 2.500m²</h3>
              <p>Chủ động 100% dây chuyền CNC, dán cạnh không đường line PUR và phòng sơn 5 lớp tiêu chuẩn xuất khẩu — không qua trung gian thương mại.</p>
            </article>
            <article class="pillar-ledger-cell">
              <span class="pillar-roman font-serif">III.</span>
              <span class="pillar-box-code">CAM KẾT MINH BẠCH</span>
              <h3>Dự toán BOQ &amp; Nghiệm thu Mộc</h3>
              <p>Bóc tách định lượng rõ ràng từng mã cốt ván E0, đá tự nhiên, phụ kiện Blum/Hafele; mời Gia chủ nghiệm thu mộc thô tại xưởng trước khi lắp đặt.</p>
            </article>
          </div>

          <div class="voices-monograph-wrap">
            <div class="voices-header-row">
              <span class="font-mono">GHI NHẬN TỪ GIA CHỦ ĐÃ BÀN GIAO</span>
              <span class="font-mono">NGHIỆM THU THỰC TẾ 2024 – 2026</span>
            </div>
            <div class="testimonials-row">
              <blockquote class="testimonial-card">
                <p>“Điều gia đình tôi trân trọng nhất ở KGX là sự đồng bộ tuyệt đối giữa bản vẽ của Kiến trúc sư và chất lượng tủ gỗ Óc Chó lắp đặt thực tế. Căn biệt thự đón gió biển rất thoáng mát.”</p>
                <footer>
                  <strong>Gia đình Anh Minh &amp; Chị Thảo</strong>
                  <span>Biệt thự Lavida Residences, TP. Vũng Tàu • 360 m²</span>
                </footer>
              </blockquote>
              <blockquote class="testimonial-card">
                <p>“Tôi trực tiếp xuống xưởng 2.500m² nghiệm thu phần mộc thô và kiểm tra từng tấm cốt ván chống ẩm E0 trước khi sơn hoàn thiện. Mọi đường ghép mí đá và veneer đều sắc sảo.”</p>
                <footer>
                  <strong>Anh Hoàng Quốc Bảo</strong>
                  <span>The River Sky Penthouse, Thủ Thiêm, TP.HCM • 295 m²</span>
                </footer>
              </blockquote>
            </div>
          </div>
        </div>
      </section>

      <!-- 04. FACTORY & BEFORE/AFTER -->
      <section id="m-factory" class="section-block section-dark">
        <div class="container-kgx">
          <div class="factory-header">
            <div>
              <span class="section-eyebrow">Xưởng Chế tác 2.500m² &amp; Đối chiếu Hiện trường</span>
              <h2 class="section-heading">Kiểm chứng sự chuyển hóa từ khung bê tông thô đến không gian hoàn thiện.</h2>
            </div>
            <p class="factory-lead">
              Mỗi chi tiết mộc đều trải qua kiểm định độ ẩm 8–12%, xử lý cốt gỗ đạt chuẩn phát thải Formaldehyde E0 an toàn sức khỏe trước khi xuất xưởng lắp đặt tại công trình.
            </p>
          </div>

          <div class="comparator-frame-wrap">
            <div class="comparator-top-caption font-mono">
              <span>HỒ SƠ ĐỐI CHIẾU THỰC TẾ — LAVIDA RESIDENCES (360 M²)</span>
              <span>KÉO THANH TRƯỢT HOẶC DÙNG PHÍM MŨI TÊN ← →</span>
            </div>

            <div id="mComparator" class="comparator-stage" data-image-slot="mockup-before-after">
              <img class="comparator-after-img" src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82" alt="Thực tế sau khi bàn giao nội thất">
              <span class="comparator-badge after">SAU: Hoàn thiện bàn giao thực tế</span>

              <div id="mBeforeClip" class="comparator-before-clip">
                <img id="mBeforeImg" src="https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1400&q=80" alt="Hiện trạng khung xây thô trước khi thi công nội thất">
              </div>
              <span class="comparator-badge before">TRƯỚC: Hiện trạng khung xây thô</span>

              <button type="button" id="mCompareHandle" class="comparator-handle" role="slider" aria-label="Thanh trượt đối chiếu ảnh Trước và Sau" aria-valuemin="5" aria-valuemax="95" aria-valuenow="50">
                <span class="comparator-knob" aria-hidden="true">
                  <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.4">
                    <path d="M5 2L1 6l4 4M13 2l4 4-4 4"/>
                  </svg>
                </span>
              </button>
            </div>

            <div class="comparator-scale-bar font-mono" aria-hidden="true">
              <span>0% HIỆN TRẠNG THÔ</span>
              <span>50% MẶT CẮT ĐỐI CHIẾU</span>
              <span>100% BÀN GIAO NỘI THẤT</span>
            </div>
          </div>

          <div class="factory-specs-ledger">
            <div class="factory-spec-cell">
              <span class="font-mono">TIÊU CHUẨN CỐT VÁN</span>
              <strong>An Cường E0 / Gỗ Óc Chó FAS</strong>
              <p>Độ ẩm sấy tiêu chuẩn 10±2% kháng cong vênh khí hậu nhiệt đới ẩm.</p>
            </div>
            <div class="factory-spec-cell">
              <span class="font-mono">CÔNG NGHỆ GIA CÔNG</span>
              <strong>CNC Nesting &amp; Dán cạnh PUR</strong>
              <p>Đường keo chống thấm nước tuyệt đối, khe hở lắp dựng chuẩn xác ≤ 1.5mm.</p>
            </div>
            <div class="factory-spec-cell">
              <span class="font-mono">HOÀN THIỆN BỀ MẶT</span>
              <strong>Buồng sơn Tĩnh điện 5 Lớp</strong>
              <p>Hệ sơn Inchem (Mỹ) giữ nguyên tom gỗ tự nhiên và chống trầy xước bề mặt.</p>
            </div>
            <div class="factory-spec-cell">
              <span class="font-mono">QUY TRÌNH NGHIỆM THU</span>
              <strong>Kiểm định 03 Cấp độ</strong>
              <p>Nghiệm thu mộc thô tại xưởng → Lắp đặt chuẩn laser → Bàn giao hồ sơ bảo hành.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 05. COST ESTIMATOR (BOQ SPECIFICATION SHEET) -->
      <section id="m-estimator" class="section-block">
        <div class="container-kgx">
          <div class="estimator-header-row">
            <div>
              <span class="section-eyebrow">Bảng Khái toán Ngân sách Đầu tư</span>
              <h2 class="section-heading">Hoạch định ngân sách minh bạch theo cấu hình thực tế</h2>
            </div>
            <p class="estimator-lead">
              Hệ thống tự động nội suy từ bảng định mức đơn giá quản trị tại Admin Atelier. Bạn có thể đính kèm trực tiếp cấu hình này vào phiếu yêu cầu tư vấn.
            </p>
          </div>

          <div class="estimator-sheet">
            <div class="estimator-inputs-col">
              <div class="est-step-block">
                <div class="param-label-row">
                  <span>Loại hình công trình</span>
                  <span id="mPriceVerLabel" class="font-mono est-ver-tag">PHIÊN BẢN GIÁ: KGX-PRC-2026.01</span>
                </div>
                <div id="mEstTypes" class="choice-grid"></div>
              </div>

              <div class="est-step-block">
                <div class="param-label-row">
                  <label for="mEstArea">Tổng diện tích sàn xây dựng / nội thất (m²)</label>
                  <strong class="tabular-nums"><span id="mEstAreaVal">160</span> m²</strong>
                </div>
                <input type="range" id="mEstArea" class="arch-range" style="width:100%;" min="40" max="700" step="10" value="160">
                <div class="range-marks font-mono" aria-hidden="true">
                  <span>40 m²</span>
                  <span>200 m²</span>
                  <span>400 m²</span>
                  <span>700 m²</span>
                </div>
              </div>

              <div class="est-step-block">
                <div class="param-label-row"><span>Định hướng phong cách kiến trúc &amp; nội thất</span></div>
                <div id="mEstStyles" class="choice-grid"></div>
              </div>

              <div class="est-step-block">
                <div class="param-label-row"><span>Cấp độ vật liệu &amp; hoàn thiện chế tác</span></div>
                <div id="mEstGrades" class="choice-grid"></div>
              </div>

              <div class="est-step-block" style="border-bottom: none; padding-bottom: 0;">
                <div class="param-label-row"><span>Phạm vi hợp đồng triển khai</span></div>
                <div id="mEstScopes" class="choice-grid choice-grid-single"></div>
              </div>
            </div>

            <div class="estimator-output-col" aria-live="polite">
              <div>
                <div class="boq-sheet-header font-mono">
                  <span>PHIẾU TỔNG HỢP KHÁI TOÁN SƠ BỘ</span>
                  <span>ĐƠN VỊ: VNĐ</span>
                </div>
                <span class="boq-label">TỔNG MỨC ĐẦU TƯ DỰ KIẾN</span>
                <div id="mEstTotal" class="est-total-number">0 VNĐ</div>
                <div class="est-range-band">
                  <span class="font-mono">BIÊN ĐỘ DAO ĐỘNG (±8%):</span>
                  <strong id="mEstRange" class="font-mono tabular-nums">—</strong>
                </div>
                <div id="mEstNote" class="est-Incentive-note"></div>

                <div class="boq-section-divider font-mono">PHÂN BỔ TỶ TRỌNG HẠNG MỤC CHÍNH</div>
                <ul id="mEstBreakdown" class="breakdown-list"></ul>
              </div>

              <div class="boq-footer-cta">
                <button type="button" id="mTransferEstBtn" class="btn-primary boq-submit-btn">
                  <span>Nhận bảng bóc tách dự toán BOQ chi tiết</span>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                    <path d="M3 8h10M9 4l4 4-4 4"/>
                  </svg>
                </button>
                <p class="boq-disclaimer">
                  *Lưu ý: Khái toán mang tính chất hoạch định ngân sách sơ bộ (chưa bao gồm VAT, ép cọc gia cố nền móng đặc thù hoặc thiết bị điện tử rời).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 06. CONTACT & STUDIO DIRECTORY -->
      <section id="m-contact" class="section-block contact-section">
        <div class="container-kgx">
          <div class="contact-split">
            <div class="studio-directory-col">
              <span class="section-eyebrow">Liên hệ &amp; Đặt lịch Tư vấn</span>
              <h2 class="section-heading">Trò chuyện trực tiếp cùng Kiến trúc sư chủ trì</h2>
              <p class="contact-lead">
                Mời bạn ghé thăm văn phòng hoặc trực tiếp tham quan nhà xưởng sản xuất nội thất 2.500m² của Không Gian Xanh trước khi quyết định phương án đầu tư.
              </p>

              <div class="offices-ledger">
                <div class="office-card">
                  <h4>Văn phòng TP. Hồ Chí Minh</h4>
                  <p>Số 248 Nguyễn Công Trứ, Quận 1 &amp; Khu đô thị Vạn Phúc, TP. Thủ Đức</p>
                </div>
                <div class="office-card">
                  <h4>Văn phòng Bà Rịa — Vũng Tàu</h4>
                  <p>Số 24 Bế Văn Đàn, Phường Tam Thắng, TP. Vũng Tàu</p>
                </div>
                <div class="office-card">
                  <h4>Văn phòng TP. Đà Nẵng &amp; Xưởng 2.500m²</h4>
                  <p>Quận Hải Châu, TP. Đà Nẵng • Nhà xưởng chế tác: Hóc Môn &amp; Bà Rịa</p>
                </div>
              </div>

              <div class="direct-hotline-bar">
                <div>
                  <span class="font-mono">ĐƯỜNG DÂY NÓNG KIẾN TRÚC SƯ</span>
                  <a href="tel:0909888234" class="hotline-num tabular-nums">0909 888 234</a>
                </div>
                <div>
                  <span class="font-mono">ĐIỆN THOẠI VĂN PHÒNG</span>
                  <a href="tel:02835532468" class="hotline-sub tabular-nums">028 3553 2468</a>
                </div>
              </div>
            </div>

            <div class="form-box">
              <div class="form-sheet-header">
                <div>
                  <span class="font-mono form-sheet-code">PHIẾU ĐĂNG KÝ TƯ VẤN CHUYÊN SÂU</span>
                  <h3 class="form-box-title">Gửi thông tin nhu cầu công trình</h3>
                </div>
                <span class="font-mono form-sla-tag">PHẢN HỒI TRONG 24H</span>
              </div>

              <div id="mAttachedPill" class="attached-estimate-pill">
                <span id="mAttachedText" class="font-mono" style="font-size:12px;"></span>
                <button type="button" id="mClearEstBtn" class="clear-pill-btn">Gỡ đính kèm</button>
              </div>

              <form id="mLeadForm" novalidate>
                <div class="form-grid-2">
                  <div class="field-group">
                    <label class="field-label" for="mName">Họ và tên Gia chủ *</label>
                    <input class="field-input" id="mName" required placeholder="Nguyễn Minh Quân">
                  </div>
                  <div class="field-group">
                    <label class="field-label" for="mPhone">Số điện thoại liên hệ *</label>
                    <input class="field-input tabular-nums" id="mPhone" required placeholder="0909 888 234">
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field-group">
                    <label class="field-label" for="mEmail">Địa chỉ Email (Không bắt buộc)</label>
                    <input class="field-input" type="email" id="mEmail" placeholder="minhquan@domain.com">
                  </div>
                  <div class="field-group">
                    <label class="field-label" for="mLoc">Khu vực công trình</label>
                    <select class="field-select" id="mLoc">
                      <option>TP. Hồ Chí Minh</option>
                      <option>Bà Rịa — Vũng Tàu</option>
                      <option>TP. Đà Nẵng</option>
                      <option>Tỉnh / Thành phố khác</option>
                    </select>
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field-group">
                    <label class="field-label" for="mType">Loại hình công trình</label>
                    <select class="field-select" id="mType">
                      <option>Biệt thự</option>
                      <option>Nhà phố</option>
                      <option>Căn hộ</option>
                      <option>Penthouse</option>
                      <option>Công trình thương mại</option>
                    </select>
                  </div>
                  <div class="field-group">
                    <label class="field-label" for="mNeed">Phạm vi quan tâm</label>
                    <select class="field-select" id="mNeed">
                      <option>Thiết kế &amp; Thi công trọn gói</option>
                      <option>Thiết kế kiến trúc / nội thất</option>
                      <option>Thi công hoàn thiện nội thất xưởng</option>
                      <option>Cải tạo nâng cấp công trình</option>
                    </select>
                  </div>
                </div>
                <div class="field-group">
                  <label class="field-label" for="mNote">Ghi chú hiện trạng &amp; Mong muốn không gian</label>
                  <textarea class="field-textarea" id="mNote" rows="3" placeholder="Chia sẻ sơ bộ diện tích đất/sàn, số phòng ngủ hoặc thời điểm dự kiến khởi công..."></textarea>
                </div>

                <button type="submit" class="btn-primary form-submit-btn">
                  <span>Gửi yêu cầu tư vấn (Đồng bộ trực tiếp sang Sổ cái CRM)</span>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                    <path d="M3 8h10M9 4l4 4-4 4"/>
                  </svg>
                </button>
              </form>
              <div id="mLeadBanner" class="status-banner" role="alert"></div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- =================================================================== -->
    <!-- SURFACE 02: FULL-PAGE ARCHITECTURAL PROJECT MONOGRAPH (/du-an/:slug)-->
    <!-- =================================================================== -->
    <section id="protoSubpageView" class="subpage-monograph" style="display:none;">
      <div class="subpage-crumb-bar">
        <div class="container-kgx subpage-crumb-inner">
          <button type="button" id="mSubpageBackBtn" class="subpage-back-btn">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
              <path d="M13 8H3M7 4L3 8l4 4"/>
            </svg>
            <span>Quay lại Danh mục Công trình</span>
          </button>
          <span id="mSubpageCrumbMeta" class="font-mono subpage-crumb-meta">HỒ SƠ CÔNG TRÌNH</span>
        </div>
      </div>
      <div class="container-kgx">
        <article id="mSubpageBody" class="subpage-article-body"></article>
      </div>
    </section>

    <!-- SHARED ARCHITECTURAL FOOTER -->
    <footer class="site-footer">
      <div class="container-kgx">
        <div class="footer-grid">
          <div class="footer-brand-col">
            <div style="width: 172px; margin-bottom: 18px;">
              <svg viewBox="0 0 380 152" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Logo Không Gian Xanh">
                <polygon points="18,52 21,49.5 21,102 18,102" fill="#8A8E91"/>
                <polygon points="23,48 26,45.5 26,102 23,102" fill="#8A8E91"/>
                <polygon points="28,44 31,41.5 31,102 28,102" fill="#8A8E91"/>
                <polygon points="33,40 44,48 44,102 33,102" fill="#F4F1EA"/>
                <polygon points="47,22 75,2 75,102 47,102" fill="#F4F1EA"/>
                <polygon points="78,5 83,10 83,102 78,102" fill="#8A8E91"/>
                <polygon points="87,13 92,18 92,102 87,102" fill="#8A8E91"/>
                <polygon points="96,21 100,25 100,102 96,102" fill="#8A8E91"/>
                <polygon points="81,36 106,19 106,102 81,102" fill="#F4F1EA"/>
                <polygon points="109,22 114,27 114,102 109,102" fill="#8A8E91"/>
                <polygon points="118,30 123,35 123,102 118,102" fill="#8A8E91"/>
                <polygon points="127,38 131,42 131,102 127,102" fill="#8A8E91"/>
                <polygon points="116,52 134,38 134,102 116,102" fill="#F4F1EA"/>
                <path d="M162 53H181V73L205 53H230L199 77L233 102H207L181 82V102H162V53Z" fill="#F4F1EA"/>
                <path d="M267 52C285 52 298 57 303 65H281C278 62 273 61 266 61C252 61 245 68 245 78C245 88 252 94 267 94C276 94 282 92 284 87H265V77H304V102H288L286 97C280 101 272 103 262 103C239 103 225 92 225 78C225 62 240 52 267 52Z" fill="#F4F1EA"/>
                <polygon points="308,102 357,53 377,53 328,102" fill="#F4F1EA"/>
                <polygon points="310,53 330,53 342,65 332,75" fill="#F4F1EA"/>
                <polygon points="353,80 363,70 377,102 357,102" fill="#F4F1EA"/>
                <rect x="14" y="106" width="363" height="3" fill="#8A8E91"/>
                <text x="195" y="129" text-anchor="middle" fill="#F4F1EA" font-family="'Be Vietnam Pro', sans-serif" font-weight="700" font-size="21.5" letter-spacing="2.4">KHÔNG GIAN XANH</text>
                <text x="195" y="147" text-anchor="middle" fill="#B6B1A5" font-family="'Be Vietnam Pro', sans-serif" font-weight="600" font-size="12.5" letter-spacing="1.1">KIẾN TRÚC - XÂY DỰNG - NỘI THẤT</text>
              </svg>
            </div>
            <p class="footer-desc">
              Công ty Cổ phần Kiến trúc Không Gian Xanh — Đơn vị tư vấn thiết kế kiến trúc, thi công xây dựng và chế tác nội thất gỗ cao cấp với hệ thống văn phòng &amp; nhà xưởng 2.500m².
            </p>
          </div>
          <div>
            <span class="footer-col-title">Danh mục Chuyên môn</span>
            <ul class="footer-links">
              <li><a href="#m-projects" data-mnav="m-projects">Hồ sơ Dự án tiêu biểu</a></li>
              <li><a href="#m-services" data-mnav="m-services">Thiết kế Kiến trúc &amp; Nội thất</a></li>
              <li><a href="#m-factory" data-mnav="m-factory">Xưởng Sản xuất Mộc 2.500m²</a></li>
              <li><a href="#m-estimator" data-mnav="m-estimator">Khái toán Ngân sách Đầu tư</a></li>
            </ul>
          </div>
          <div>
            <span class="footer-col-title">Tiêu chuẩn Bàn giao</span>
            <ul class="footer-links">
              <li><span>Cốt ván chống ẩm chuẩn E0</span></li>
              <li><span>Nghiệm thu mộc thô tại xưởng</span></li>
              <li><span>Bảo hành kết cấu 05 – 10 năm</span></li>
              <li><span>Bảo trì kỹ thuật định kỳ 6 tháng</span></li>
            </ul>
          </div>
          <div>
            <span class="footer-col-title">Hệ thống Quản trị</span>
            <ul class="footer-links">
              <li><a href="#admin" id="mFooterOpenLogin">Cổng Xác thực Nhân sự (/admin)</a></li>
              <li><a href="#admin-atelier" id="mFooterOpenAdmin">Không gian Quản trị Atelier</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© 2011–2026 CÔNG TY CỔ PHẦN KIẾN TRÚC KHÔNG GIAN XANH (KGX). BẢO LƯU MỌI QUYỀN.</span>
          <span>TP. HỒ CHÍ MINH • BÀ RỊA – VŨNG TÀU • ĐÀ NẴNG</span>
        </div>
      </div>
    </footer>
  </div>

  <!-- ===================================================================== -->
  <!-- SURFACE 03: ARCHITECTURAL ATELIER SPLIT-SCREEN LOGIN GATE (/admin)    -->
  <!-- ===================================================================== -->
  <section id="surfaceAdminLogin" class="admin-body" style="display:none;">
    <div class="auth-screen" style="min-height: calc(100vh - 42px);">
      <div class="auth-split-grid" style="min-height: calc(100vh - 42px);">
        <div class="auth-brand-panel">
          <div>
            <div style="width: 186px; margin-bottom: 36px;">
              <svg viewBox="0 0 380 152" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Không Gian Xanh">
                <polygon points="18,52 21,49.5 21,102 18,102" fill="#8A8E91"/>
                <polygon points="23,48 26,45.5 26,102 23,102" fill="#8A8E91"/>
                <polygon points="28,44 31,41.5 31,102 28,102" fill="#8A8E91"/>
                <polygon points="33,40 44,48 44,102 33,102" fill="#F4F1EA"/>
                <polygon points="47,22 75,2 75,102 47,102" fill="#F4F1EA"/>
                <polygon points="78,5 83,10 83,102 78,102" fill="#8A8E91"/>
                <polygon points="87,13 92,18 92,102 87,102" fill="#8A8E91"/>
                <polygon points="96,21 100,25 100,102 96,102" fill="#8A8E91"/>
                <polygon points="81,36 106,19 106,102 81,102" fill="#F4F1EA"/>
                <polygon points="109,22 114,27 114,102 109,102" fill="#8A8E91"/>
                <polygon points="118,30 123,35 123,102 118,102" fill="#8A8E91"/>
                <polygon points="127,38 131,42 131,102 127,102" fill="#8A8E91"/>
                <polygon points="116,52 134,38 134,102 116,102" fill="#F4F1EA"/>
                <path d="M162 53H181V73L205 53H230L199 77L233 102H207L181 82V102H162V53Z" fill="#F4F1EA"/>
                <path d="M267 52C285 52 298 57 303 65H281C278 62 273 61 266 61C252 61 245 68 245 78C245 88 252 94 267 94C276 94 282 92 284 87H265V77H304V102H288L286 97C280 101 272 103 262 103C239 103 225 92 225 78C225 62 240 52 267 52Z" fill="#F4F1EA"/>
                <polygon points="308,102 357,53 377,53 328,102" fill="#F4F1EA"/>
                <polygon points="310,53 330,53 342,65 332,75" fill="#F4F1EA"/>
                <polygon points="353,80 363,70 377,102 357,102" fill="#F4F1EA"/>
                <rect x="14" y="106" width="363" height="3" fill="#8A8E91"/>
                <text x="195" y="129" text-anchor="middle" fill="#F4F1EA" font-family="'Be Vietnam Pro', sans-serif" font-weight="700" font-size="21.5" letter-spacing="2.4">KHÔNG GIAN XANH</text>
                <text x="195" y="147" text-anchor="middle" fill="#B6B1A5" font-family="'Be Vietnam Pro', sans-serif" font-weight="600" font-size="12.5" letter-spacing="1.1">KIẾN TRÚC - XÂY DỰNG - NỘI THẤT</text>
              </svg>
            </div>
            <span class="font-mono auth-eyebrow">HỆ THỐNG ĐIỀU HÀNH NỘI BỘ — ATELIER PORTAL</span>
            <h2 class="font-serif auth-manifesto-heading">
              Đồng bộ dữ liệu từ <em>bản vẽ kiến trúc</em> đến định mức nhà xưởng 2.500m².
            </h2>
            <p class="auth-manifesto-copy">
              Nền tảng quản trị tập trung hồ sơ công trình thực tế, thư viện nhiếp ảnh thi công, phiên bản đơn giá Khái toán BOQ và lịch sử chăm sóc Gia chủ xuyên suốt 3 văn phòng TP.HCM, Vũng Tàu và Đà Nẵng.
            </p>
          </div>

          <div class="auth-studio-ledger font-mono">
            <div>
              <span>CƠ SỞ DỮ LIỆU</span>
              <strong>SQLite WAL • 15 Bảng quan hệ</strong>
            </div>
            <div>
              <span>CƠ CHẾ BẢO MẬT</span>
              <strong>Scrypt • HttpOnly Session • CSRF</strong>
            </div>
          </div>
        </div>

        <div class="auth-form-panel">
          <div class="auth-card">
            <div class="auth-sheet-top font-mono">
              <span>CỔNG XÁC THỰC NHÂN SỰ KGX</span>
              <span>RBAC 04 CẤP ĐỘ</span>
            </div>
            <h1 class="font-serif auth-title">Đăng nhập Quản trị Hệ thống</h1>
            <p class="auth-subtitle">Sử dụng tài khoản công vụ Không Gian Xanh để truy cập phân hệ được cấp quyền.</p>

            <form id="protoLoginForm" class="auth-form">
              <div>
                <label for="pLoginEmail" class="adm-label">Email công vụ *</label>
                <input type="email" id="pLoginEmail" class="adm-input" style="width:100%;" required value="admin@khonggianxanh.com">
              </div>
              <div>
                <label for="pLoginPw" class="adm-label">Mật khẩu xác thực *</label>
                <div class="pw-field-wrap">
                  <input type="password" id="pLoginPw" class="adm-input" style="width:100%; padding-right:74px;" required value="Kgx@Admin2026!">
                  <button type="button" id="pTogglePw" class="pw-toggle-btn font-mono">HIỆN</button>
                </div>
              </div>
              <button type="submit" class="adm-btn adm-btn-primary auth-submit-btn">
                <span>Truy cập Không gian Quản trị Atelier</span>
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4"/>
                </svg>
              </button>
            </form>

            <div class="dev-rbac-ledger-wrap">
              <span class="font-mono dev-rbac-caption">CHỌN NHANH VAI TRÒ KIỂM THỬ PHÂN QUYỀN (RBAC):</span>
              <div class="dev-role-pills">
                <button type="button" class="dev-role-btn" data-p-role="QUẢN TRỊ TỐI CAO" data-p-email="admin@khonggianxanh.com">
                  <span class="font-mono dev-role-idx">SUPER ADMIN</span>
                  <strong>Quản trị tối cao</strong>
                  <span class="dev-role-sub">Toàn quyền hệ thống &amp; Bảng giá</span>
                </button>
                <button type="button" class="dev-role-btn" data-p-role="BIÊN TẬP NỘI DUNG" data-p-email="editor@khonggianxanh.com">
                  <span class="font-mono dev-role-idx">EDITOR</span>
                  <strong>Biên tập nội dung</strong>
                  <span class="dev-role-sub">Công trình, Dịch vụ, Media, SEO</span>
                </button>
                <button type="button" class="dev-role-btn" data-p-role="CHUYÊN VIÊN TƯ VẤN" data-p-email="sales@khonggianxanh.com">
                  <span class="font-mono dev-role-idx">CONSULTANT</span>
                  <strong>Chuyên viên Tư vấn</strong>
                  <span class="dev-role-sub">Sổ cái CRM Lead, CSV &amp; Lịch hẹn</span>
                </button>
                <button type="button" class="dev-role-btn" data-p-role="KIỂM SOÁT VIÊN" data-p-email="viewer@khonggianxanh.com">
                  <span class="font-mono dev-role-idx">AUDITOR</span>
                  <strong>Kiểm soát viên</strong>
                  <span class="dev-role-sub">Chế độ chỉ đọc báo cáo &amp; Audit</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ===================================================================== -->
  <!-- SURFACE 04: STUDIO ATELIER CMS & CRM WORKSPACE (/admin)               -->
  <!-- ===================================================================== -->
  <section id="surfaceAdminAtelier" class="admin-body" style="display:none; min-height:calc(100vh - 42px);">
    <div class="admin-shell authenticated" style="min-height:calc(100vh - 42px);">
      <aside class="admin-sidebar" style="height:calc(100vh - 42px);">
        <div>
          <div class="sidebar-brand">
            <div class="sidebar-logo-link">
              <svg viewBox="0 0 380 108" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <polygon points="18,52 21,49.5 21,102 18,102" fill="#8A8E91"/>
                <polygon points="23,48 26,45.5 26,102 23,102" fill="#8A8E91"/>
                <polygon points="28,44 31,41.5 31,102 28,102" fill="#8A8E91"/>
                <polygon points="33,40 44,48 44,102 33,102" fill="#9CC0A4"/>
                <polygon points="47,22 75,2 75,102 47,102" fill="#9CC0A4"/>
                <polygon points="78,5 83,10 83,102 78,102" fill="#8A8E91"/>
                <polygon points="87,13 92,18 92,102 87,102" fill="#8A8E91"/>
                <polygon points="96,21 100,25 100,102 96,102" fill="#8A8E91"/>
                <polygon points="81,36 106,19 106,102 81,102" fill="#9CC0A4"/>
                <polygon points="109,22 114,27 114,102 109,102" fill="#8A8E91"/>
                <polygon points="118,30 123,35 123,102 118,102" fill="#8A8E91"/>
                <polygon points="127,38 131,42 131,102 127,102" fill="#8A8E91"/>
                <polygon points="116,52 134,38 134,102 116,102" fill="#9CC0A4"/>
                <path d="M162 53H181V73L205 53H230L199 77L233 102H207L181 82V102H162V53Z" fill="#F4F1EA"/>
                <path d="M267 52C285 52 298 57 303 65H281C278 62 273 61 266 61C252 61 245 68 245 78C245 88 252 94 267 94C276 94 282 92 284 87H265V77H304V102H288L286 97C280 101 272 103 262 103C239 103 225 92 225 78C225 62 240 52 267 52Z" fill="#F4F1EA"/>
                <polygon points="308,102 357,53 377,53 328,102" fill="#F4F1EA"/>
                <polygon points="310,53 330,53 342,65 332,75" fill="#F4F1EA"/>
                <polygon points="353,80 363,70 377,102 357,102" fill="#F4F1EA"/>
              </svg>
            </div>
            <span class="sidebar-brand-sub font-mono">STUDIO ATELIER • CMS &amp; CRM</span>
          </div>

          <nav class="sidebar-nav">
            <button type="button" class="side-nav-btn" data-pview="overview" aria-current="page">
              <span class="side-nav-left">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><rect x="1.5" y="1.5" width="5.5" height="5.5"/><rect x="9" y="1.5" width="5.5" height="5.5"/><rect x="1.5" y="9" width="5.5" height="5.5"/><rect x="9" y="9" width="5.5" height="5.5"/></svg>
                
                <span>Tổng quan</span>
              </span>
            </button>
            <button type="button" class="side-nav-btn" data-pview="projects">
              <span class="side-nav-left">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M2 14.5h12M3.5 14.5V5.5L8 2l4.5 3.5v9M6.5 14.5v-4h3v4"/></svg>
                
                <span>Hồ sơ Công trình</span>
              </span>
              <span class="nav-count-pill tabular-nums" id="pProjCount">6</span>
            </button>
            <button type="button" class="side-nav-btn" data-pview="leads">
              <span class="side-nav-left">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><circle cx="8" cy="5.2" r="2.7"/><path d="M2.5 14c.6-2.8 2.8-4.3 5.5-4.3s4.9 1.5 5.5 4.3"/></svg>
                
                <span>Sổ cái CRM Lead</span>
              </span>
              <span class="nav-count-pill tabular-nums" id="pLeadCount">3</span>
            </button>
            <button type="button" class="side-nav-btn" data-pview="pricing">
              <span class="side-nav-left">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><rect x="2.5" y="1.5" width="11" height="13"/><path d="M5 5h6M5 8.5h3M10.5 8.5h.5M5 11.5h3M10.5 11.5h.5"/></svg>
                
                <span>Đơn giá BOQ</span>
              </span>
            </button>
          </nav>
        </div>

        <div class="sidebar-footer">
          <button type="button" id="pBackToPublicBtn" class="adm-btn adm-btn-sm" style="width:100%; justify-content:space-between;">
            <span>Xem Trang chủ</span><span>↗</span>
          </button>
          <span class="font-mono sidebar-tech-meta">ĐỒNG BỘ 2 CHIỀU TỨC THÌ</span>
        </div>
      </aside>

      <div class="admin-main-wrap">
        <header class="admin-topbar">
          <div class="breadcrumb-text">KGX ATELIER / <strong id="pBreadcrumb">TỔNG QUAN VẬN HÀNH</strong></div>
          <div class="topbar-right">
            <span id="pActiveRoleChip" class="role-chip">QUẢN TRỊ TỐI CAO</span>
            <button type="button" id="pLogoutToGateBtn" class="adm-btn adm-btn-sm">Đổi tài khoản</button>
          </div>
        </header>
        <main id="pAdminMain" class="admin-workspace"></main>
      </div>
    </div>
  </section>

  <script src="./tweaks-panel.js"></script>
  <script src="./chart-stage.js"></script>
  <script>
    (function(){
      const LEAD_STATUS_VN = {
        New: 'Mới tiếp nhận',
        Contacted: 'Đã liên hệ',
        Qualified: 'Đủ điều kiện khảo sát',
        'Quotation Sent': 'Đã gửi dự toán BOQ',
        Negotiating: 'Đang thương thảo HĐ',
        Won: 'Đã ký hợp đồng',
        Lost: 'Tạm dừng / Huỷ'
      };

      const store = {
        activeRole: 'QUẢN TRỊ TỐI CAO',
        priceVersion: 'KGX-PRC-2026.01',
        designRate: 260000,
        buildRate: 4500000,
        activeCat: 'all',
        selectedProjectId: 1,
        est: { typeMult: 1.22, typeLabel: 'Biệt thự', area: 160, styleMult: 1.0, styleLabel: 'Modern Tropical', gradeMult: 1.0, gradeLabel: 'Tiêu chuẩn E0', scope: 'turnkey' },
        attachedSnapshot: null,
        projects: [
          { id: 1, slug: 'lavida-residences-vung-tau', code: 'KGX—01', name: 'Lavida Residences — Biệt thự Song lập 3 Thế hệ', cat: 'biet-thu', catLabel: 'Biệt thự', loc: 'Đường 3/2, TP. Vũng Tàu', area: 360, year: 2025, status: 'PUBLISHED', stateLabel: 'Đã bàn giao', img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80', beforeImg: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80', afterImg: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80', summary: 'Không gian mở kết nối vườn nhiệt đới, sử dụng gỗ Óc Chó Bắc Mỹ nhập khẩu và đá Travertine tự nhiên.', desc: 'Tọa lạc tại khu đô thị biển Lavida Vũng Tàu, công trình được thiết kế cho gia đình 3 thế hệ với bài toán đối lưu gió biển tự nhiên, hạn chế bức xạ hướng Tây và sử dụng vật liệu kháng ẩm mặn bền bỉ.', concept: 'Modern Tropical — Xóa nhòa ranh giới trong và ngoài qua hệ cửa trượt khổ lớn, khoảng hiên sâu chắn nắng và lõi thông tầng xanh mát.', materials: 'Gỗ Óc Chó Bắc Mỹ FAS sấy chuẩn 10%, Cốt ván chống ẩm E0 An Cường, Đá Travertine lỗ mộc Ý, Hệ sơn Inchem 5 lớp.' },
          { id: 2, slug: 'the-river-sky-penthouse', code: 'KGX—02', name: 'The River Sky Penthouse — Tĩnh lặng Giữa Tầng Không', cat: 'penthouse', catLabel: 'Penthouse', loc: 'Thủ Thiêm, TP.HCM', area: 295, year: 2025, status: 'PUBLISHED', stateLabel: 'Đã bàn giao', img: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80', beforeImg: 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80', afterImg: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80', summary: 'Penthouse thông tầng tầm nhìn sông Sài Gòn, Veneer Sồi xông khói và đá đối vân tự nhiên.', desc: 'Không gian Penthouse thông tầng rộng 295m² tại bán đảo Thủ Thiêm ưu tiên những mảng diện phẳng, âm thanh tĩnh lặng và kịch bản chiếu sáng CRI 97 tôn vinh chất cảm vật liệu tự nhiên.', concept: 'Quiet Luxury — Phẳng phiu, tiết chế chi tiết thừa, chuẩn xác từng khe âm 2mm giữa vách gỗ và trần thạch cao.', materials: 'Veneer Sồi xông khói chọn vân, Đá thạch anh tự nhiên khổ lớn, Da bò Ý thảo mộc, Đèn kiến trúc âm trần chống chói.' },
          { id: 3, slug: 'h-house-phu-nhuan', code: 'KGX—03', name: 'H’House — Khoảng Thở Giếng Trời Phố Thị', cat: 'nha-pho', catLabel: 'Nhà phố', loc: 'Phú Nhuận, TP.HCM', area: 260, year: 2024, status: 'PUBLISHED', stateLabel: 'Đã bàn giao', img: 'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=80', beforeImg: '', afterImg: '', summary: 'Giếng trời kép so le đưa nắng sớm và luồng gió tươi xuống toàn bộ các tầng nhà ống.', desc: 'Giải quyết triệt để nhược điểm thiếu sáng của nhà ống đô thị sâu 22m bằng hai khoảng thông tầng đặt lệch trục, tạo áp suất chênh lệch hút khí nóng thoát lên mái.', concept: 'Tropical Breathing Tube — Ống thở nhiệt đới giữa lòng đô thị nén, giảm 40% thời gian phụ thuộc điều hòa.', materials: 'Gỗ Tần Bì tự nhiên, Gạch gốm đất nung thủ công, Đá mài Terrazzo hạt cẩm thạch, Lam nhôm sơn tĩnh điện.' },
          { id: 4, slug: 'qa-home-wabi-sabi', code: 'KGX—04', name: 'QA’Home — Căn hộ Nghỉ dưỡng Wabi Sabi Bên Biển', cat: 'can-ho', catLabel: 'Căn hộ', loc: 'Bãi Sau, TP. Vũng Tàu', area: 118, year: 2025, status: 'PUBLISHED', stateLabel: 'Đã bàn giao', img: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80', beforeImg: '', afterImg: '', summary: 'Vữa hiệu ứng đất sét thủ công, đường cong mềm mại ở trần và hệ tủ gỗ Sồi thấp sàn.', desc: 'Căn hộ nghỉ dưỡng cuối tuần được tái cấu trúc mặt bằng mở liên hoàn từ bếp đảo ra logia đón gió biển.', concept: 'Tactile Wabi Sabi — Tôn vinh vẻ đẹp mộc mạc của bề mặt vữa trát tay và vân gỗ tự nhiên.', materials: 'Vữa đất sét Nhật Bản, Gỗ Sồi trắng Bắc Mỹ, Cốt ván MDF chống ẩm chuẩn E0, Vải Linen thô.' },
          { id: 5, slug: 'an-maison-atelier-da-nang', code: 'KGX—05', name: 'An Maison Atelier & Tea Lounge', cat: 'thuong-mai', catLabel: 'Công trình thương mại', loc: 'Hải Châu, TP. Đà Nẵng', area: 310, year: 2025, status: 'PUBLISHED', stateLabel: 'Đã bàn giao', img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80', beforeImg: '', afterImg: '', summary: 'Showroom gốm thủ công và trà thất tĩnh lặng bên sông Hàn thi công đồng bộ trong 28 ngày.', desc: 'Toàn bộ hệ kệ trưng bày và quầy bar gỗ nguyên tấm được chế tác sẵn tại xưởng KGX và lắp dựng hoàn thiện trong 28 ngày.', concept: 'Experiential Retail Architecture — Kiến trúc dẫn dắt cảm xúc qua nhịp điệu ánh sáng và tiêu âm tự nhiên.', materials: 'Gỗ Tần Bì hun trầm, Đá bazan khò nhám Đà Nẵng, Hệ đèn ray từ tính CRI 97.' },
          { id: 6, slug: 'ho-tram-sanctuary-villa', code: 'KGX—06', name: 'Hồ Tràm Sanctuary Villa (Đang lưu Bản nháp nội bộ)', cat: 'biet-thu', catLabel: 'Biệt thự', loc: 'Hồ Tràm, BR-VT', area: 520, year: 2026, status: 'DRAFT', stateLabel: 'Đang thi công', img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80', beforeImg: '', afterImg: '', summary: 'Biệt thự biển gỗ Teak Myanmar — Đang lưu Bản nháp trong Admin Atelier, bấm Xuất bản để hiển thị công khai.', desc: 'Tổ hợp biệt thự nghỉ dưỡng ven biển Hồ Tràm sử dụng hệ mái hiên vươn rộng 3.2m và gỗ Teak kháng thời tiết biển.', concept: 'Coastal Sanctuary — Kiến trúc ẩn mình dưới tán rừng dương biển.', materials: 'Gỗ Teak Myanmar, Đá vôi tự nhiên mài mờ, Kính hộp cách nhiệt Low-E.' }
        ],
        services: [
          { code: '01', title: 'Thiết kế Kiến trúc', desc: 'Phân tích vi khí hậu nắng gió nhiệt đới, quy hoạch mặt bằng công năng đa thế hệ và hồ sơ kỹ thuật thi công đồng bộ.', tags: ['Phân tích nắng & thông gió đối lưu', 'Mặt bằng công năng chuẩn nhân trắc', 'Hồ sơ kết cấu & M&E đồng bộ'], img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1100&q=80' },
          { code: '02', title: 'Thiết kế Nội thất', desc: 'May đo tỷ lệ không gian sống tinh tế, trình duyệt bảng mẫu vật liệu thật (Material Board) và kịch bản ánh sáng CRI > 95.', tags: ['Bảng mẫu vật liệu thật tại Studio', 'Chiếu sáng kiến trúc CRI > 95', 'Bản vẽ tách chi tiết sản xuất CNC'], img: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1100&q=80' },
          { code: '03', title: 'Thi công Xây dựng', desc: 'Thi công kết cấu phần thô & hoàn thiện chuẩn trắc đạc laser, nhật ký hiện trường minh bạch, bảo hành kết cấu 10 năm.', tags: ['Kỹ sư chỉ huy trưởng thường trực', 'Nghiệm thu trắc đạc laser từng giai đoạn', 'Bảo hành kết cấu lên đến 10 năm'], img: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1100&q=80' },
          { code: '04', title: 'Thi công Nội thất Trọn gói', desc: 'Lắp đặt đồng bộ trần sàn, đá tự nhiên đối vân và hệ tủ may đo chuẩn xác khe hở ≤ 1.5mm; hoàn 100% phí thiết kế.', tags: ['Cam kết 100% đúng chủng loại cốt gỗ E0', 'Nghiệm thu mộc thô trước khi sơn', 'Hoàn 100% phí thiết kế khi thi công'], img: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=80' },
          { code: '05', title: 'Xưởng Chế tác Nội thất 2.500m²', desc: 'Nhà xưởng trực tiếp trang bị dây chuyền CNC Nesting, dán cạnh không đường line PUR và buồng sơn tĩnh điện 5 lớp Inchem.', tags: ['Không qua trung gian thương mại', 'Dán cạnh PUR chống ẩm tuyệt đối', 'Sơn Inchem 5 lớp bền màu tự nhiên'], img: 'https://images.unsplash.com/photo-1581428982868-e410dd047a90?auto=format&fit=crop&w=1100&q=80' },
          { code: '06', title: 'Cải tạo Nâng cấp Công trình', desc: 'Thẩm định kết cấu hiện hữu, xử lý chống thấm – thông sáng và tái cấu trúc toàn diện biệt thự, nhà phố đã xuống cấp.', tags: ['Khảo sát siêu âm & thẩm định kết cấu', 'Bổ sung giếng trời & thang máy kính', 'Tối ưu tiến độ bàn giao gọn sạch'], img: 'https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1100&q=80' }
        ],
        leads: [
          { id: 1, code: 'LEAD-2026-01', name: 'Nguyễn Minh Quân', phone: '0909312456', loc: 'Thảo Điền, TP.HCM', type: 'Biệt thự', budget: 2450000000, ver: 'KGX-PRC-2026.01', status: 'New', staff: 'KTS. Trần Hoàng Khôi' },
          { id: 2, code: 'LEAD-2026-02', name: 'Đặng Thu Hà', phone: '0918445789', loc: 'TP. Vũng Tàu', type: 'Nhà phố', budget: 1680000000, ver: 'KGX-PRC-2026.01', status: 'Quotation Sent', staff: 'KTS. Trần Hoàng Khôi' },
          { id: 3, code: 'LEAD-2026-03', name: 'Lê Hoàng Nam', phone: '0903882190', loc: 'Hải Châu, Đà Nẵng', type: 'Penthouse', budget: 3120000000, ver: 'KGX-PRC-2026.01', status: 'Won', staff: 'KTS. Nguyễn Thành Trung' }
        ]
      };

      function esc(s){ return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

      // =====================================================================
      // 1. UNIFIED 4-SURFACE SWITCHER
      // =====================================================================
      const pubWrap = document.getElementById('surfacePublicWrapper');
      const homeMain = document.getElementById('protoHomeMain');
      const subView = document.getElementById('protoSubpageView');
      const loginSurf = document.getElementById('surfaceAdminLogin');
      const adminSurf = document.getElementById('surfaceAdminAtelier');

      function switchSurface(target, projectId) {
        document.querySelectorAll('.folio-tab-btn').forEach(btn => {
          btn.setAttribute('aria-selected', String(btn.getAttribute('data-surface') === target));
        });

        pubWrap.style.display = (target === 'home' || target === 'subpage') ? 'block' : 'none';
        homeMain.style.display = target === 'home' ? 'block' : 'none';
        subView.style.display = target === 'subpage' ? 'block' : 'none';
        loginSurf.style.display = target === 'login' ? 'block' : 'none';
        adminSurf.style.display = target === 'admin' ? 'block' : 'none';

        if (target === 'home') {
          renderPublicProjects();
          renderEstimator();
        } else if (target === 'subpage') {
          if (projectId) store.selectedProjectId = projectId;
          renderProjectMonographSubpage(store.selectedProjectId);
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (target === 'admin') {
          document.getElementById('pActiveRoleChip').textContent = store.activeRole;
          renderProtoAdmin('overview');
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (target === 'login') {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }

      document.querySelectorAll('.folio-tab-btn').forEach(btn => {
        btn.onclick = () => switchSurface(btn.getAttribute('data-surface'));
      });

      ${fs.readFileSync(path.join(root, 'mockup-redesign/navigation-editor.js'), 'utf8')}

      document.querySelectorAll('[data-mnav]').forEach(link => {
        link.addEventListener('click', (e) => {
          const secId = link.getAttribute('data-mnav');
          const action = link.dataset.navAction || '';
          if (action.startsWith('service:')) { activeSvc = Number(action.split(':')[1]); renderServices(); const svc = store.services[activeSvc]; document.getElementById('mSvcImg').src = svc.img; document.getElementById('mSvcCaption').textContent = 'CHUYÊN MÔN — ' + svc.title.toUpperCase(); }
          if (action.startsWith('project:')) { store.activeCat = 'all'; store.projectDiscipline = action.split(':')[1]; renderPublicProjects(); }
          if (action.startsWith('quote:')) { store.est.scope = action === 'quote:design' ? 'design' : 'turnkey'; renderEstimator(); }
          closeNav();
          if (homeMain.style.display === 'none') {
            e.preventDefault();
            switchSurface('home');
            setTimeout(() => {
              const el = document.getElementById(secId);
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }, 40);
          }
          document.getElementById('mMobileDrawer').classList.remove('open');
          document.getElementById('mMobileBtn').setAttribute('aria-expanded', 'false');
        });
      });

      document.getElementById('mLogoHomeLink').onclick = (e) => {
        if (homeMain.style.display === 'none') {
          e.preventDefault();
          switchSurface('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      };

      document.getElementById('mSubpageBackBtn').onclick = () => {
        switchSurface('home');
        setTimeout(() => document.getElementById('m-projects').scrollIntoView({ behavior: 'smooth' }), 30);
      };

      document.getElementById('mFooterOpenLogin').onclick = (e) => { e.preventDefault(); switchSurface('login'); };
      document.getElementById('mFooterOpenAdmin').onclick = (e) => { e.preventDefault(); switchSurface('admin'); };
      document.getElementById('pBackToPublicBtn').onclick = () => switchSurface('home');
      document.getElementById('pLogoutToGateBtn').onclick = () => switchSurface('login');


      // Mobile nav
      document.getElementById('mMobileBtn').onclick = () => {
        const d = document.getElementById('mMobileDrawer');
        const open = d.classList.toggle('open');
        document.getElementById('mMobileBtn').setAttribute('aria-expanded', String(open));
      };

      // =====================================================================
      // 2. HERO SLIDES & PORTFOLIO EXHIBITION GRID
      // =====================================================================
      const slides = [
        { code: 'HỒ SƠ #KGX—01', loc: 'ĐƯỜNG 3/2, VŨNG TÀU • 360 M²', title: 'Lavida Residences — Biệt thự nghỉ dưỡng nhiệt đới & Nội thất gỗ Óc Chó', img: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=82', pid: 1 },
        { code: 'HỒ SƠ #KGX—02', loc: 'THỦ THIÊM, TP.HCM • 295 M²', title: 'The River Sky Penthouse — Tĩnh lặng giữa tầng không', img: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=82', pid: 2 },
        { code: 'HỒ SƠ #KGX—05', loc: 'HẢI CHÂU, ĐÀ NẴNG • 310 M²', title: 'An Maison Atelier & Tea Lounge — Không gian thương mại đương đại', img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=82', pid: 5 }
      ];
      let activeSlideIdx = 0;
      const slideWrap = document.getElementById('mHeroSlides');
      slideWrap.innerHTML = slides.map((_,i)=>\`<button type="button" class="slide-idx-btn" data-ms="\${i}" aria-pressed="\${i===0}" aria-label="Chuyển đến ảnh \${i+1}"><span aria-hidden="true">—</span></button>\`).join('');
      slideWrap.querySelectorAll('[data-ms]').forEach(b => b.onclick = () => {
        activeSlideIdx = Number(b.getAttribute('data-ms'));
        const s = slides[activeSlideIdx];
        document.getElementById('mHeroImg').src = s.img;
        document.getElementById('mHeroCode').textContent = s.code;
        document.getElementById('mHeroLoc').textContent = s.loc;
        document.getElementById('mHeroTitle').textContent = s.title;
        slideWrap.querySelectorAll('[data-ms]').forEach((x,k)=>x.setAttribute('aria-pressed', String(k===activeSlideIdx)));
      });
      document.getElementById('mHeroTitle').onclick = () => switchSurface('subpage', slides[activeSlideIdx].pid);

      const cats = [
        { k: 'all', l: 'Tất cả' }, { k: 'biet-thu', l: 'Biệt thự' }, { k: 'nha-pho', l: 'Nhà phố' },
        { k: 'can-ho', l: 'Căn hộ' }, { k: 'penthouse', l: 'Penthouse' }, { k: 'thuong-mai', l: 'Công trình thương mại' }
      ];
      function renderPublicProjects(){
        const pubList = store.projects.filter(p => p.status === 'PUBLISHED');
        document.getElementById('pProjCount').textContent = String(store.projects.length);
        document.getElementById('mPortfolioFilters').innerHTML = cats.map(c => {
          const cnt = c.k === 'all' ? pubList.length : pubList.filter(p => p.cat === c.k).length;
          return \`<button type="button" role="tab" class="filter-tab" data-mcat="\${c.k}" aria-selected="\${store.activeCat===c.k}">\${c.l} <span class="filter-count">\${String(cnt).padStart(2,'0')}</span></button>\`;
        }).join('');
        document.querySelectorAll('[data-mcat]').forEach(b => b.onclick = () => { store.activeCat = b.getAttribute('data-mcat'); store.projectDiscipline = ''; renderPublicProjects(); });

        const disciplineProjects = pubList.filter(p => !store.projectDiscipline || (store.projectDiscipline === 'interior' ? ['can-ho','penthouse'].includes(p.cat) : store.projectDiscipline === 'architecture' ? ['biet-thu','nha-pho','thuong-mai'].includes(p.cat) : p.stateLabel === 'Đã bàn giao'));
        const shown = store.activeCat === 'all' ? disciplineProjects : disciplineProjects.filter(p => p.cat === store.activeCat);
        document.getElementById('mProjectsGrid').innerHTML = shown.map(p => \`
          <article class="project-card" data-open-pid="\${p.id}" style="cursor:pointer;">
            <div class="project-card-media">
              <img src="\${esc(p.img)}" alt="\${esc(p.name)}" loading="lazy">
              <span class="project-status-badge">\${esc(p.stateLabel)} • \${p.year}</span>
            </div>
            <div class="project-card-body">
              <div class="project-meta-line">
                <span>\${esc(p.code)} — \${esc(p.catLabel)} — \${esc(p.loc)}</span>
                <span class="tabular-nums">\${p.area} m²</span>
              </div>
              <h3 class="project-card-title">\${esc(p.name)}</h3>
              <p class="project-card-summary">\${esc(p.summary)}</p>
              <div class="project-card-footer">
                <span class="font-mono" style="font-size: 11px; color: var(--kgx-muted);">NĂM HOÀN THIỆN: \${p.year}</span>
                <button type="button" class="project-detail-trigger" data-mpid="\${p.id}">
                  <span>Xem hồ sơ công trình</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </article>
        \`).join('');

        document.querySelectorAll('[data-open-pid]').forEach(card => {
          card.onclick = () => switchSurface('subpage', Number(card.getAttribute('data-open-pid')));
        });
      }

      // =====================================================================
      // 3. FULL-PAGE PROJECT MONOGRAPH RENDERER (SURFACE 02)
      // =====================================================================
      function bindComparator(stageEl, clipEl, beforeImgEl, handleEl) {
        if (!stageEl || !clipEl || !handleEl) return;
        let pct = 50, dragging = false;
        function apply(next) {
          pct = Math.max(5, Math.min(95, Math.round(next)));
          clipEl.style.width = pct + '%';
          handleEl.style.left = pct + '%';
          handleEl.setAttribute('aria-valuenow', String(pct));
          if (beforeImgEl && stageEl.clientWidth > 0) beforeImgEl.style.width = stageEl.clientWidth + 'px';
        }
        stageEl.addEventListener('pointerdown', e => { dragging = true; const r = stageEl.getBoundingClientRect(); apply(((e.clientX - r.left)/r.width)*100); });
        window.addEventListener('pointerup', () => dragging = false);
        window.addEventListener('pointermove', e => { if (!dragging) return; const r = stageEl.getBoundingClientRect(); apply(((e.clientX - r.left)/r.width)*100); });
        handleEl.addEventListener('keydown', e => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); apply(pct - 5); }
          if (e.key === 'ArrowRight') { e.preventDefault(); apply(pct + 5); }
        });
        if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => apply(pct)).observe(stageEl);
        apply(50);
      }

      function renderProjectMonographSubpage(pid) {
        const p = store.projects.find(x => x.id === Number(pid)) || store.projects[0];
        document.getElementById('mSubpageCrumbMeta').textContent = \`\${p.code} — \${p.catLabel.toUpperCase()} — \${p.area} M²\`;
        const related = store.projects.filter(x => x.id !== p.id && x.status === 'PUBLISHED').slice(0, 2);

        document.getElementById('mSubpageBody').innerHTML = \`
          <header class="monograph-header">
            <div>
              <span class="section-eyebrow">HỒ SƠ KIẾN TRÚC &amp; NỘI THẤT — \${esc(p.code)}</span>
              <h1 class="monograph-title">\${esc(p.name)}</h1>
            </div>
            <p class="monograph-lead">\${esc(p.desc)}</p>
          </header>

          <div class="monograph-hero-grid">
            <div>
              <div class="monograph-gallery-stage">
                <img src="\${esc(p.img)}" alt="\${esc(p.name)}">
              </div>
              <div class="font-mono" style="font-size:11.5px; color:var(--kgx-muted); margin-top:10px;">
                BẢN ẢNH CHÍNH — NGHIỆM THU THỰC TẾ TẠI \${esc(p.loc.toUpperCase())}
              </div>
            </div>

            <aside class="monograph-spec-sheet">
              <div>
                <span class="font-mono" style="font-size:11px; letter-spacing:0.12em; color:var(--kgx-green);">THÔNG SỐ KỸ THUẬT HỒ SƠ</span>
                <dl class="monograph-spec-dl" style="margin-top:16px;">
                  <div><dt>Mã lưu trữ</dt><dd class="font-mono">\${esc(p.code)}</dd></div>
                  <div><dt>Phân loại</dt><dd>\${esc(p.catLabel)}</dd></div>
                  <div><dt>Vị trí</dt><dd>\${esc(p.loc)}</dd></div>
                  <div><dt>Quy mô sàn</dt><dd class="font-mono tabular-nums">\${p.area} m²</dd></div>
                  <div><dt>Năm bàn giao</dt><dd class="font-mono tabular-nums">\${p.year}</dd></div>
                  <div><dt>Hiện trạng</dt><dd style="color:var(--kgx-green);">\${esc(p.stateLabel)}</dd></div>
                </dl>
              </div>
              <div style="display:grid; gap:10px; margin-top:28px;">
                <button type="button" class="btn-primary" id="subInquireBtn" style="width:100%;">
                  <span>Yêu cầu tư vấn công trình tương tự</span><span>→</span>
                </button>
                <button type="button" class="btn-secondary" id="subEstBtn" style="width:100%;">
                  <span>Tính khái toán theo quy mô \${p.area}m²</span>
                </button>
              </div>
            </aside>
          </div>

          <section class="monograph-two-col">
            <div>
              <span class="section-eyebrow">Ý tưởng Kiến trúc &amp; Vi khí hậu</span>
              <h2 class="font-serif" style="font-size:28px; font-weight:500; margin:0 0 12px;">Tổ chức không gian &amp; Ánh sáng tự nhiên</h2>
              <p style="margin:0; font-size:15px; line-height:1.82; color:var(--kgx-ink-soft);">\${esc(p.concept)}</p>
            </div>
            <div>
              <span class="section-eyebrow">Bảng Vật liệu &amp; Hoàn thiện Xưởng</span>
              <h2 class="font-serif" style="font-size:28px; font-weight:500; margin:0 0 12px;">Chế tác tại nhà xưởng 2.500m²</h2>
              <p style="margin:0; font-size:15px; line-height:1.82; color:var(--kgx-ink-soft);">\${esc(p.materials)}</p>
            </div>
          </section>

          \${p.beforeImg && p.afterImg ? \`
          <section style="margin-top:52px; padding-top:42px; border-top:1px solid var(--kgx-line);">
            <span class="section-eyebrow">Đối chiếu Hiện trạng &amp; Thực tế Bàn giao</span>
            <h2 class="font-serif" style="font-size:30px; font-weight:500; margin:0 0 22px;">Kiểm chứng chất lượng hoàn thiện tại công trường</h2>
            <div class="comparator-frame-wrap">
              <div id="subComparator" class="comparator-stage" style="aspect-ratio:16/8.6;">
                <img class="comparator-after-img" src="\${esc(p.afterImg)}" alt="Sau hoàn thiện">
                <span class="comparator-badge after">SAU: Hoàn thiện bàn giao</span>
                <div id="subBeforeClip" class="comparator-before-clip">
                  <img id="subBeforeImg" src="\${esc(p.beforeImg)}" alt="Trước hoàn thiện">
                </div>
                <span class="comparator-badge before">TRƯỚC: Hiện trạng xây thô</span>
                <button type="button" id="subCompareHandle" class="comparator-handle" role="slider" aria-label="Đối chiếu Trước và Sau" aria-valuemin="5" aria-valuemax="95" aria-valuenow="50">
                  <span class="comparator-knob" aria-hidden="true">
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2L1 6l4 4M13 2l4 4-4 4"/></svg>
                  </span>
                </button>
              </div>
            </div>
          </section>
          \` : ''}

          <section style="margin-top:56px; padding-top:42px; border-top:1px solid var(--kgx-line);">
            <span class="section-eyebrow">Hồ sơ Liên quan</span>
            <h2 class="font-serif" style="font-size:30px; font-weight:500; margin:0 0 28px;">Công trình tiêu biểu khác</h2>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:32px;">
              \${related.map(rp => \`
                <article style="cursor:pointer;" data-rel-pid="\${rp.id}">
                  <div style="aspect-ratio:16/10.4; overflow:hidden; border:1px solid var(--kgx-line); background:var(--kgx-limestone);">
                    <img src="\${esc(rp.img)}" alt="\${esc(rp.name)}" style="width:100%; height:100%; object-fit:cover; display:block;">
                  </div>
                  <div style="padding-top:12px; margin-top:12px; border-top:1px solid var(--kgx-line);">
                    <span class="font-mono" style="font-size:11px; color:var(--kgx-green);">\${esc(rp.code)} — \${esc(rp.loc)} — \${rp.area} m²</span>
                    <h3 class="font-serif" style="font-size:23px; font-weight:500; margin:4px 0 0;">\${esc(rp.name)}</h3>
                  </div>
                </article>
              \`).join('')}
            </div>
          </section>
        \`;

        if (p.beforeImg && p.afterImg) {
          bindComparator(
            document.getElementById('subComparator'),
            document.getElementById('subBeforeClip'),
            document.getElementById('subBeforeImg'),
            document.getElementById('subCompareHandle')
          );
        }

        document.querySelectorAll('[data-rel-pid]').forEach(el => {
          el.onclick = () => switchSurface('subpage', Number(el.getAttribute('data-rel-pid')));
        });

        document.getElementById('subInquireBtn').onclick = () => {
          switchSurface('home');
          document.getElementById('mType').value = p.catLabel;
          document.getElementById('mNote').value = \`Tôi quan tâm đến giải pháp kiến trúc & nội thất của công trình "\${p.name}" (\${p.area}m²).\`;
          setTimeout(() => { document.getElementById('m-contact').scrollIntoView({ behavior: 'smooth' }); document.getElementById('mName').focus(); }, 60);
        };

        document.getElementById('subEstBtn').onclick = () => {
          store.est.typeLabel = p.catLabel;
          store.est.area = p.area;
          document.getElementById('mEstArea').value = String(Math.min(700, p.area));
          switchSurface('home');
          setTimeout(() => document.getElementById('m-estimator').scrollIntoView({ behavior: 'smooth' }), 60);
        };
      }

      // =====================================================================
      // 4. SERVICES, COMPARATOR & ESTIMATOR ON HOME
      // =====================================================================
      let activeSvc = 0;
      function renderServices(){
        document.getElementById('mServicesList').innerHTML = store.services.map((s, i) => \`
          <div class="service-item \${i===activeSvc ? 'expanded' : ''}">
            <button type="button" class="service-trigger" data-msv="\${i}" aria-expanded="\${i===activeSvc}">
              <span class="service-trigger-left"><h3 class="service-name">\${esc(s.title)}</h3></span>
              <span class="service-icon">\${i===activeSvc ? '—' : '+'}</span>
            </button>
            <div class="service-panel">
              <p style="margin:0; font-size:15px; color:var(--kgx-muted); line-height:1.76; max-width:62ch;">\${esc(s.desc)}</p>
              <ul class="service-features-tags">\${s.tags.map(t => \`<li>\${esc(t)}</li>\`).join('')}</ul>
            </div>
          </div>
        \`).join('');
        document.querySelectorAll('[data-msv]').forEach(b => b.onclick = () => {
          activeSvc = Number(b.getAttribute('data-msv'));
          const s = store.services[activeSvc];
          document.getElementById('mSvcImg').src = s.img;
          document.getElementById('mSvcCaption').textContent = \`CHUYÊN MÔN — \${s.title.toUpperCase()}\`;
          document.getElementById('mSvcSubText').textContent = s.desc;
          renderServices();
        });
      }

      bindComparator(
        document.getElementById('mComparator'),
        document.getElementById('mBeforeClip'),
        document.getElementById('mBeforeImg'),
        document.getElementById('mCompareHandle')
      );

      const typeOpts = [{ l:'Căn hộ', m:1.0 }, { l:'Nhà phố', m:1.08 }, { l:'Biệt thự', m:1.22 }, { l:'Penthouse', m:1.32 }, { l:'Công trình thương mại', m:1.15 }];
      const styleOpts = [{ l:'Modern Tropical', m:1.0 }, { l:'Wabi Sabi', m:1.05 }, { l:'Indochine Đương đại', m:1.12 }, { l:'Quiet Luxury', m:1.18 }];
      const gradeOpts = [{ l:'Tiêu chuẩn E0', m:1.0 }, { l:'Gỗ Tự Nhiên Sồi/Tần Bì', m:1.28 }, { l:'Óc Chó Bắc Mỹ & Đá Ý', m:1.62 }];
      const scopeOpts = [{ c:'turnkey', l:'Thiết kế & Thi công Nội thất Trọn gói (Khấu trừ 100% phí Thiết kế)' }, { c:'design', l:'Riêng Hồ sơ Thiết kế Kiến trúc & Phối cảnh 3D' }];

      function renderEstimator(){
        document.getElementById('mPriceVerLabel').textContent = 'PHIÊN BẢN GIÁ: ' + store.priceVersion;
        document.getElementById('mEstTypes').innerHTML = typeOpts.map(o => \`<button type="button" class="choice-card" data-et="\${o.l}" data-em="\${o.m}" aria-pressed="\${store.est.typeLabel===o.l}"><span class="choice-card-title">\${o.l}</span><span class="choice-card-sub font-mono">Hệ số ×\${o.m}</span></button>\`).join('');
        document.getElementById('mEstStyles').innerHTML = styleOpts.map(o => \`<button type="button" class="choice-card" data-es="\${o.l}" data-em="\${o.m}" aria-pressed="\${store.est.styleLabel===o.l}"><span class="choice-card-title">\${o.l}</span></button>\`).join('');
        document.getElementById('mEstGrades').innerHTML = gradeOpts.map(o => \`<button type="button" class="choice-card" data-eg="\${o.l}" data-em="\${o.m}" aria-pressed="\${store.est.gradeLabel===o.l}"><span class="choice-card-title">\${o.l}</span></button>\`).join('');
        document.getElementById('mEstScopes').innerHTML = scopeOpts.map(o => \`<button type="button" class="choice-card" data-esc="\${o.c}" aria-pressed="\${store.est.scope===o.c}"><span class="choice-card-title">\${o.l}</span></button>\`).join('');

        document.querySelectorAll('[data-et]').forEach(b => b.onclick = () => { store.est.typeLabel = b.getAttribute('data-et'); store.est.typeMult = Number(b.getAttribute('data-em')); renderEstimator(); });
        document.querySelectorAll('[data-es]').forEach(b => b.onclick = () => { store.est.styleLabel = b.getAttribute('data-es'); store.est.styleMult = Number(b.getAttribute('data-em')); renderEstimator(); });
        document.querySelectorAll('[data-eg]').forEach(b => b.onclick = () => { store.est.gradeLabel = b.getAttribute('data-eg'); store.est.gradeMult = Number(b.getAttribute('data-em')); renderEstimator(); });
        document.querySelectorAll('[data-esc]').forEach(b => b.onclick = () => { store.est.scope = b.getAttribute('data-esc'); renderEstimator(); });

        const mult = store.est.typeMult * store.est.styleMult * store.est.gradeMult;
        const dFee = Math.round((store.est.area * store.designRate * mult)/1e6)*1e6;
        const bFee = Math.round((store.est.area * store.buildRate * mult)/1e6)*1e6;
        const total = store.est.scope === 'turnkey' ? bFee : dFee;
        store.est.computedTotal = total;

        document.getElementById('mEstAreaVal').textContent = String(store.est.area);
        document.getElementById('mEstTotal').textContent = total.toLocaleString('vi-VN') + ' VNĐ';
        document.getElementById('mEstRange').textContent = Math.round(total*0.92/1e6) + 'tr — ' + Math.round(total*1.08/1e6) + 'tr VNĐ';
        document.getElementById('mEstNote').textContent = store.est.scope === 'turnkey'
          ? 'Đã áp dụng chính sách miễn giảm 100% phí thiết kế (' + dFee.toLocaleString('vi-VN') + ' VNĐ) khi ký hợp đồng thi công trọn gói.'
          : 'Bao gồm hồ sơ bản vẽ kỹ thuật thi công, phối cảnh 3D và bảng bóc tách khối lượng BOQ (' + store.priceVersion + ').';

        document.getElementById('mEstBreakdown').innerHTML = [
          { l: 'Chế tác nội thất gỗ tại xưởng KGX 2.500m²', p: 52 },
          { l: 'Đá tự nhiên, kính kiến trúc & Phụ kiện Blum/Hafele', p: 28 },
          { l: 'Hoàn thiện M&E, chiếu sáng CRI>95 & Đồ rời', p: 20 }
        ].map(x => \`<li class="breakdown-item"><div class="breakdown-head"><span>\${x.l} (\${x.p}%)</span><strong class="font-mono tabular-nums">\${Math.round(total*x.p/100/1e6)} triệu</strong></div><div class="breakdown-bar-track"><div class="breakdown-bar-fill" style="width:\${x.p}%"></div></div></li>\`).join('');
      }
      document.getElementById('mEstArea').oninput = e => { store.est.area = Number(e.target.value); renderEstimator(); };

      document.getElementById('mTransferEstBtn').onclick = () => {
        store.attachedSnapshot = { ...store.est, ver: store.priceVersion };
        document.getElementById('mAttachedPill').classList.add('active');
        document.getElementById('mAttachedText').textContent = \`ĐÍNH KÈM KHÁI TOÁN: \${store.est.typeLabel} \${store.est.area}m² • \${store.est.gradeLabel} (~\${store.est.computedTotal.toLocaleString('vi-VN')} đ | \${store.priceVersion})\`;
        document.getElementById('m-contact').scrollIntoView({ behavior: 'smooth' });
        document.getElementById('mName').focus();
      };
      document.getElementById('mClearEstBtn').onclick = () => {
        store.attachedSnapshot = null;
        document.getElementById('mAttachedPill').classList.remove('active');
      };

      document.getElementById('mLeadForm').onsubmit = e => {
        e.preventDefault();
        const name = document.getElementById('mName').value.trim();
        const phone = document.getElementById('mPhone').value.trim().replace(/[\\s.-]/g,'');
        const banner = document.getElementById('mLeadBanner');
        if (name.length < 2 || !/^(0|\\+84)(3|5|7|8|9)[0-9]{8}$/.test(phone)) {
          banner.className = 'status-banner error visible';
          banner.textContent = 'Vui lòng nhập Họ tên hợp lệ và Số điện thoại di động Việt Nam (10 chữ số).';
          return;
        }
        const code = 'LEAD-2026-0' + (store.leads.length + 1);
        store.leads.unshift({
          id: Date.now(),
          code,
          name,
          phone,
          loc: document.getElementById('mLoc').value,
          type: document.getElementById('mType').value,
          budget: store.attachedSnapshot ? store.attachedSnapshot.computedTotal : 0,
          ver: store.attachedSnapshot ? store.attachedSnapshot.ver : store.priceVersion,
          status: 'New',
          staff: 'Chưa phân công'
        });
        document.getElementById('pLeadCount').textContent = String(store.leads.length);
        e.target.reset();
        store.attachedSnapshot = null;
        document.getElementById('mAttachedPill').classList.remove('active');
        banner.className = 'status-banner success visible';
        banner.innerHTML = \`<strong>Đã ghi nhận mã hồ sơ \${code}!</strong> Mở phân khu <strong>Quản trị Atelier CMS/CRM</strong> trên thanh đầu trang để xem hồ sơ Gia chủ vừa đồng bộ.\`;
      };

      // =====================================================================
      // 5. STUDIO LOGIN GATE & ATELIER ADMIN WORKSPACE (SURFACES 03 & 04)
      // =====================================================================
      const pPwInput = document.getElementById('pLoginPw');
      const pTogglePw = document.getElementById('pTogglePw');
      pTogglePw.onclick = () => {
        const hidden = pPwInput.type === 'password';
        pPwInput.type = hidden ? 'text' : 'password';
        pTogglePw.textContent = hidden ? 'ẨN' : 'HIỆN';
      };

      document.querySelectorAll('[data-p-role]').forEach(btn => {
        btn.onclick = () => {
          store.activeRole = btn.getAttribute('data-p-role');
          document.getElementById('pLoginEmail').value = btn.getAttribute('data-p-email');
        };
      });

      document.getElementById('protoLoginForm').onsubmit = e => {
        e.preventDefault();
        switchSurface('admin');
      };

      function renderTonalBarSvg(items, colors) {
        const total = Math.max(1, items.reduce((a, x) => a + x.v, 0));
        const max = Math.max(1, ...items.map(x => x.v));
        const h = items.length * 40 + 12;
        return \`
          <svg viewBox="0 0 540 \${h}" style="width:100%; height:auto; display:block;" role="img" aria-label="Biểu đồ thống kê tỷ trọng">
            \${items.map((it, idx) => {
              const y = idx * 40 + 8;
              const w = Math.max(8, Math.round((it.v / max) * 250));
              const pct = Math.round((it.v / total) * 100);
              return \`
                <g>
                  <text x="0" y="\${y+16}" fill="#141815" font-family="Be Vietnam Pro, sans-serif" font-size="12.5" font-weight="500">\${esc(it.l)}</text>
                  <rect x="186" y="\${y+3}" width="250" height="18" rx="0" fill="#EAE5DA"></rect>
                  <rect x="186" y="\${y+3}" width="\${w}" height="18" rx="0" fill="\${colors[idx % colors.length]}"></rect>
                  <text x="448" y="\${y+16}" fill="#141815" font-family="JetBrains Mono, monospace" font-size="12" font-weight="600">\${it.v} <tspan fill="#656158" font-weight="400">(\${pct}%)</tspan></text>
                </g>
              \`;
            }).join('')}
          </svg>
        \`;
      }

      function renderProtoAdmin(view){
        const titles = {
          overview: '01. TỔNG QUAN VẬN HÀNH',
          projects: '02. HỒ SƠ CÔNG TRÌNH',
          leads: '03. SỔ CÁI KHÁCH HÀNG CRM',
          pricing: '04. ĐỊNH MỨC ĐƠN GIÁ BOQ'
        };
        document.getElementById('pBreadcrumb').textContent = titles[view] || view.toUpperCase();
        document.querySelectorAll('[data-pview]').forEach(b => {
          if (b.getAttribute('data-pview') === view) b.setAttribute('aria-current','page');
          else b.removeAttribute('aria-current');
        });
        const main = document.getElementById('pAdminMain');

        if (view === 'overview') {
          const pubCnt = store.projects.filter(p=>p.status==='PUBLISHED').length;
          const drfCnt = store.projects.filter(p=>p.status==='DRAFT').length;
          const newCnt = store.leads.filter(l=>l.status==='New').length;
          const wonCnt = store.leads.filter(l=>l.status==='Won').length;

          const statusChart = [
            { l: 'Mới tiếp nhận', v: newCnt },
            { l: 'Đã gửi dự toán BOQ', v: store.leads.filter(l=>l.status==='Quotation Sent').length },
            { l: 'Đã ký hợp đồng', v: wonCnt }
          ];
          const catChart = [
            { l: 'Biệt thự', v: store.projects.filter(p=>p.cat==='biet-thu').length },
            { l: 'Nhà phố & Căn hộ', v: store.projects.filter(p=>p.cat==='nha-pho'||p.cat==='can-ho').length },
            { l: 'Penthouse & Thương mại', v: store.projects.filter(p=>p.cat==='penthouse'||p.cat==='thuong-mai').length }
          ];

          main.innerHTML = \`
            <header class="atelier-module-banner">
              <div>
                <span class="atelier-module-eyebrow">BẢNG ĐIỀU HÀNH TRUNG TÂM</span>
                <h1 class="atelier-module-title">Tổng quan Hồ sơ Công trình &amp; Chuyển đổi Gia chủ</h1>
                <span class="atelier-module-sub">Hệ thống đồng bộ dữ liệu hai chiều giữa Giao diện Khách hàng và Quản trị Studio Atelier.</span>
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="adm-btn adm-btn-primary" id="pGoProjectsBtn">Quản lý Xuất bản (\${store.projects.length})</button>
                <button type="button" class="adm-btn" id="pGoPricingBtn">Đơn giá (\${esc(store.priceVersion)})</button>
              </div>
            </header>

            <div class="kpi-grid">
              <div class="kpi-card"><span class="kpi-label">Tổng hồ sơ công trình</span><span class="kpi-value">\${store.projects.length}</span><span class="kpi-sub">\${pubCnt} Xuất bản • \${drfCnt} Bản nháp</span></div>
              <div class="kpi-card"><span class="kpi-label">Tổng hồ sơ Gia chủ</span><span class="kpi-value">\${store.leads.length}</span><span class="kpi-sub">\${wonCnt} Hợp đồng đã ký kết</span></div>
              <div class="kpi-card"><span class="kpi-label">Hồ sơ mới chờ tư vấn</span><span class="kpi-value" style="color:var(--status-info);">\${newCnt}</span><span class="kpi-sub">Phản hồi trong vòng 24h</span></div>
              <div class="kpi-card"><span class="kpi-label">Phiên bản Đơn giá BOQ</span><span class="kpi-value kpi-code">\${esc(store.priceVersion)}</span><span class="kpi-sub">Áp dụng trên Khái toán</span></div>
            </div>

            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(380px, 1fr)); gap:24px;">
              <div class="panel-card" style="margin-bottom:0;">
                <div class="panel-header">
                  <div>
                    <h2 class="panel-title">Phễu chuyển đổi Hồ sơ Khách hàng</h2>
                    <span class="font-mono" style="font-size:11px; color:var(--kgx-muted);">TỶ TRỌNG THEO GIAI ĐOẠN TƯ VẤN</span>
                  </div>
                </div>
                \${renderTonalBarSvg(statusChart, ['#236130', '#35583D', '#516156'])}
              </div>
              <div class="panel-card" style="margin-bottom:0;">
                <div class="panel-header">
                  <div>
                    <h2 class="panel-title">Cơ cấu Hồ sơ theo Loại hình Kiến trúc</h2>
                    <span class="font-mono" style="font-size:11px; color:var(--kgx-muted);">PHÂN BỔ DANH MỤC DỰ ÁN</span>
                  </div>
                </div>
                \${renderTonalBarSvg(catChart, ['#236130', '#26546B', '#4F6956'])}
              </div>
            </div>
          \`;
          document.getElementById('pGoProjectsBtn').onclick = () => renderProtoAdmin('projects');
          document.getElementById('pGoPricingBtn').onclick = () => renderProtoAdmin('pricing');
        } else if (view === 'projects') {
          main.innerHTML = \`
            <header class="atelier-module-banner">
              <div>
                <span class="atelier-module-eyebrow">QUẢN LÝ DANH MỤC CÔNG TRÌNH</span>
                <h1 class="atelier-module-title">Kiểm soát Xuất bản Hồ sơ Kiến trúc</h1>
                <span class="atelier-module-sub">Thử bấm "Xuất bản" công trình Hồ Tràm Sanctuary Villa — dự án sẽ lập tức xuất hiện trên Trang chủ Chuyên khảo.</span>
              </div>
            </header>
            <div class="panel-card">
              <div class="table-scroll">
                <table class="adm-table">
                  <thead><tr><th>Mã hồ sơ</th><th>Tên công trình</th><th>Loại hình</th><th class="num-col">Diện tích</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    \${store.projects.map(p => \`
                      <tr>
                        <td class="font-mono">\${esc(p.code)}</td>
                        <td><strong>\${esc(p.name)}</strong><br><span class="font-mono" style="font-size:11px; color:var(--kgx-muted);">\${esc(p.loc)}</span></td>
                        <td>\${esc(p.catLabel)}</td>
                        <td class="num-col">\${p.area} m²</td>
                        <td><span class="badge \${p.status==='PUBLISHED'?'badge-published':'badge-draft'}">\${p.status==='PUBLISHED'?'Đang xuất bản':'Bản nháp nội bộ'}</span></td>
                        <td>
                          <div style="display:flex; gap:6px;">
                            <button type="button" class="adm-btn adm-btn-sm" data-pview-sub="\${p.id}">Xem trang ↗</button>
                            <button type="button" class="adm-btn adm-btn-sm \${p.status==='PUBLISHED'?'':'adm-btn-primary'}" data-ptoggle="\${p.id}">
                              \${p.status === 'PUBLISHED' ? 'Gỡ về Bản nháp' : 'Xuất bản công khai'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    \`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          \`;
          main.querySelectorAll('[data-ptoggle]').forEach(b => b.onclick = () => {
            const p = store.projects.find(x => x.id === Number(b.getAttribute('data-ptoggle')));
            if (p) p.status = p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
            renderProtoAdmin('projects');
          });
          main.querySelectorAll('[data-pview-sub]').forEach(b => b.onclick = () => {
            switchSurface('subpage', Number(b.getAttribute('data-pview-sub')));
          });
        } else if (view === 'leads') {
          main.innerHTML = \`
            <header class="atelier-module-banner">
              <div>
                <span class="atelier-module-eyebrow">SỔ CÁI KHÁCH HÀNG TIỀM NĂNG (CRM)</span>
                <h1 class="atelier-module-title">Quản lý Yêu cầu Tư vấn &amp; Snapshot Khái toán</h1>
                <span class="atelier-module-sub">Mọi phiếu gửi từ Trang chủ kèm cấu hình Khái toán đều được lưu vết phiên bản đơn giá tại đây.</span>
              </div>
            </header>
            <div class="panel-card">
              <div class="table-scroll">
                <table class="adm-table">
                  <thead><tr><th>Mã hồ sơ</th><th>Gia chủ &amp; Điện thoại</th><th>Khu vực &amp; Loại hình</th><th class="num-col">Ngân sách dự kiến</th><th>Kiến trúc sư phụ trách</th><th>Giai đoạn tư vấn</th></tr></thead>
                  <tbody>
                    \${store.leads.map(l => \`
                      <tr>
                        <td class="font-mono"><strong>\${esc(l.code)}</strong></td>
                        <td><strong>\${esc(l.name)}</strong><br><span class="font-mono tabular-nums" style="font-size:12px;">\${esc(l.phone)}</span></td>
                        <td>\${esc(l.type)} — \${esc(l.loc)}</td>
                        <td class="num-col">\${l.budget ? l.budget.toLocaleString('vi-VN') + ' đ' : '—'}<br><span style="font-size:11px; color:var(--kgx-green);">\${esc(l.ver)}</span></td>
                        <td>
                          <select class="adm-select" data-lstaff="\${l.id}" style="min-height:34px; font-size:12.5px;">
                            \${['Chưa phân công','KTS. Trần Hoàng Khôi','KTS. Nguyễn Thành Trung'].map(st=>\`<option \${l.staff===st?'selected':''}>\${st}</option>\`).join('')}
                          </select>
                        </td>
                        <td>
                          <select class="adm-select" data-lstat="\${l.id}" style="min-height:34px; font-size:12.5px;">
                            \${Object.entries(LEAD_STATUS_VN).map(([k,v])=>\`<option value="\${k}" \${l.status===k?'selected':''}>\${v}</option>\`).join('')}
                          </select>
                        </td>
                      </tr>
                    \`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          \`;
          main.querySelectorAll('[data-lstaff]').forEach(s => s.onchange = () => {
            const l = store.leads.find(x => x.id === Number(s.getAttribute('data-lstaff')));
            if (l) l.staff = s.value;
          });
          main.querySelectorAll('[data-lstat]').forEach(s => s.onchange = () => {
            const l = store.leads.find(x => x.id === Number(s.getAttribute('data-lstat')));
            if (l) l.status = s.value;
          });
        } else if (view === 'pricing') {
          main.innerHTML = \`
            <header class="atelier-module-banner">
              <div>
                <span class="atelier-module-eyebrow">ĐỊNH MỨC ĐƠN GIÁ KHÁI TOÁN BOQ</span>
                <h1 class="atelier-module-title">Ban hành Phiên bản Đơn giá — <span class="font-mono" style="font-size:0.78em; color:var(--kgx-green);">\${esc(store.priceVersion)}</span></h1>
                <span class="atelier-module-sub">Điều chỉnh đơn giá cơ sở và ban hành phiên bản mới — Bảng Khái toán ngoài Trang chủ tự động cập nhật theo phiên bản mới.</span>
              </div>
            </header>
            <div class="panel-card">
              <form id="pPriceForm" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:14px; align-items:end;">
                <div><label class="adm-label">Đơn giá Thiết kế chuẩn / m² (VNĐ)</label><input type="number" id="pDrate" class="adm-input tabular-nums" style="width:100%;" value="\${store.designRate}"></div>
                <div><label class="adm-label">Đơn giá Thi công chuẩn / m² (VNĐ)</label><input type="number" id="pBrate" class="adm-input tabular-nums" style="width:100%;" value="\${store.buildRate}"></div>
                <button type="submit" class="adm-btn adm-btn-primary">Ban hành Phiên bản Đơn giá Mới</button>
              </form>
            </div>
          \`;
          document.getElementById('pPriceForm').onsubmit = ev => {
            ev.preventDefault();
            store.designRate = Number(document.getElementById('pDrate').value);
            store.buildRate = Number(document.getElementById('pBrate').value);
            const nextNum = Number(store.priceVersion.split('.').pop() || 1) + 1;
            store.priceVersion = 'KGX-PRC-2026.0' + nextNum;
            renderProtoAdmin('pricing');
          };
        }
      }

      document.querySelectorAll('[data-pview]').forEach(b => b.onclick = () => renderProtoAdmin(b.getAttribute('data-pview')));

      renderPublicProjects();
      renderServices();
      renderEstimator();

      // Opt-in Design Tweaks ONLY via ?tweaks=1
      const q = new URLSearchParams(window.location.search);
      if (q.get('tweaks') === '1' && window.UDTweaks) {
        window.UDTweaks.init({
          storageKey: 'kgx-mockup-v3-tweaks',
          controls: [
            { id: 'theme', label: 'Chế độ Bề mặt', type: 'select', options: ['paper-light', 'studio-dusk'], default: 'paper-light', attr: 'data-theme' },
            { id: 'accent', label: 'Sắc Xanh KGX', type: 'color', default: '#236130', cssVar: '--kgx-green' }
          ]
        });
      }
    })();
  </script>
</body>
</html>`;

const mockupDir = path.join(root, 'mockup-redesign');
fs.writeFileSync(path.join(mockupDir, 'kgx_redesign_mockup.html'), html, 'utf8');

const tweaksJs = fs.readFileSync(path.join(mockupDir, 'tweaks-panel.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const chartJs = fs.readFileSync(path.join(mockupDir, 'chart-stage.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const standaloneHtml = html
  .replace('<script src="./tweaks-panel.js"></script>', () => `<script>\n${tweaksJs}\n</script>`)
  .replace('<script src="./chart-stage.js"></script>', () => `<script>\n${chartJs}\n</script>`);

fs.writeFileSync(path.join(mockupDir, 'kgx_redesign_mockup.standalone.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(root, 'kgx_interior_architecture_editorial_studio_redesign_v2.html'), standaloneHtml, 'utf8');
console.log('Generated mockup-redesign/kgx_redesign_mockup.html, .standalone.html, and kgx_interior_architecture_editorial_studio_redesign_v2.html');
