// WP-04 Public SSR Pages (/, /gioi-thieu, /dich-vu, /lien-he, /du-an/:slug) + /robots.txt + /sitemap.xml.
// Architectural Editorial Monograph layout aligned with mockup v2 & strictly compliant with DESIGN.md:
// - Single font: 'Be Vietnam Pro', 0px sharp geometry, 82px header, 1420px max, 96px/64px padding
// - Zero numeric prefixes, zero Khai toan (OD-01=C), zero forbidden fonts, WCAG 2.2 AA, XSS/CSP hardened.
import {
  AppError,
  type MenuService,
  type ProjectCardDto,
  type PublicMediaDto,
  type PublicReadService,
  type SiteMenuGroupDto
} from '../../../core-ts/src/index.ts';
import type { OperationHandler, SSR_ROUTES } from '../app.ts';

type SsrRoute = (typeof SSR_ROUTES)[number];

const SERVICE_LABELS: Record<string, string> = {
  'thiet-ke-kien-truc': 'Thiết kế kiến trúc',
  'thiet-ke-noi-that': 'Thiết kế nội thất',
  'thi-cong': 'Thi công trọn gói'
};

function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function buildSsrCsp(nonce: string): string {
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function safeHref(raw: unknown, httpsOnly = false): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (httpsOnly ? u.protocol !== 'https:' : (u.protocol !== 'https:' && u.protocol !== 'http:')) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

function renderBlocks(blocks: { type?: string; text?: string }[]): string {
  const parts: string[] = [];
  let inList = false;
  for (const b of blocks) {
    const txt = esc(b.text ?? '');
    if (!txt) continue;
    if (b.type === 'list-item') {
      if (!inList) { parts.push('<ul class="essay-list">'); inList = true; }
      parts.push(`<li>${txt}</li>`);
      continue;
    }
    if (inList) { parts.push('</ul>'); inList = false; }
    if (b.type === 'heading2') parts.push(`<h2 class="essay-h2">${txt}</h2>`);
    else if (b.type === 'heading3') parts.push(`<h3 class="essay-h3">${txt}</h3>`);
    else parts.push(`<p class="essay-p">${txt}</p>`);
  }
  if (inList) parts.push('</ul>');
  return parts.join('');
}

function preferredVariant(media: PublicMediaDto | undefined) {
  if (!media || media.variants.length === 0) return null;
  return media.variants.find(v => v.profile === 'w1600') ?? media.variants.find(v => v.profile === 'w960') ?? media.variants[0]!;
}

function mediaImg(media: PublicMediaDto | undefined, eager = false, cls = '', sizes = '(max-width: 768px) 100vw, 50vw', fetchPriority?: 'high' | 'low'): string {
  const preferred = preferredVariant(media);
  if (!media || !preferred) return '';
  const srcset = media.variants
    .map(v => `${esc(v.url)} ${v.width}w`)
    .join(', ');
  const fp = fetchPriority ? ` fetchpriority="${fetchPriority}"` : '';
  return `<img src="${esc(preferred.url)}" srcset="${srcset}" sizes="${esc(sizes)}" width="${preferred.width}" height="${preferred.height}" alt="${esc(media.alt)}"${eager ? ' decoding="async"' : ' loading="lazy" decoding="async"'}${fp}${cls ? ` class="${cls}"` : ''} />`;
}

// Khung ảnh nhỏ cắt theo tỷ lệ 4/3; liên kết này mở ảnh nguyên khung.
function largestVariantUrl(media: PublicMediaDto): string {
  return media.variants.reduce((a, b) => (b.width > a.width ? b : a), media.variants[0]!).url;
}

function placeholderPlate(caption: string): string {
  return `<div class="arch-placeholder" role="img" aria-label="${esc(caption)}">
    <svg viewBox="0 0 640 420" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="640" height="420" fill="#EFF4F0"/>
      <g stroke="#D6E0D8" stroke-width="1">
        <line x1="80" y1="0" x2="80" y2="420"/><line x1="200" y1="0" x2="200" y2="420"/>
        <line x1="320" y1="0" x2="320" y2="420"/><line x1="440" y1="0" x2="440" y2="420"/>
        <line x1="560" y1="0" x2="560" y2="420"/><line x1="0" y1="105" x2="640" y2="105"/>
        <line x1="0" y1="210" x2="640" y2="210"/><line x1="0" y1="315" x2="640" y2="315"/>
      </g>
      <rect x="130" y="96" width="380" height="228" stroke="#236130" stroke-width="1.5" fill="#FFFFFF"/>
      <line x1="130" y1="264" x2="510" y2="264" stroke="#888B8D" stroke-width="1"/>
      <polygon points="186,264 252,152 318,264" stroke="#236130" stroke-width="1.5" fill="rgba(35,97,48,0.08)"/>
      <rect x="334" y="176" width="124" height="88" stroke="#162019" stroke-width="1.2" fill="#F7FAF7"/>
      <line x1="334" y1="220" x2="458" y2="220" stroke="#D6E0D8" stroke-width="1"/>
      <line x1="396" y1="176" x2="396" y2="264" stroke="#D6E0D8" stroke-width="1"/>
    </svg>
    <span class="arch-placeholder-label">${esc(caption)}</span>
  </div>`;
}

function brandLogoSvg(variant: 'light' | 'dark', standalone = false): string {
  const main = variant === 'dark' ? '#FFFFFF' : '#236130';
  const sub = variant === 'dark' ? '#D7ECDC' : '#236130';
  const bar = variant === 'dark' ? '#A8CBB0' : '#888B8D';
  const sizeAttrs = standalone ? ' width="736" height="320"' : '';
  const ariaAttrs = standalone ? 'role="img" aria-label="Logo Không Gian Xanh"' : 'role="img" aria-hidden="true"';
  return `<svg viewBox="12 2 368 160"${sizeAttrs} fill="none" xmlns="http://www.w3.org/2000/svg" ${ariaAttrs}>
    <g transform="translate(0, 2) scale(1, 0.92)">
      <polygon points="18,52 21,49.5 21,102 18,102" fill="${bar}"/>
      <polygon points="23,48 26,45.5 26,102 23,102" fill="${bar}"/>
      <polygon points="28,44 31,41.5 31,102 28,102" fill="${bar}"/>
      <polygon points="33,40 44,48 44,102 33,102" fill="${main}"/>
      <polygon points="47,22 75,2 75,102 47,102" fill="${main}"/>
      <polygon points="78,5 83,10 83,102 78,102" fill="${bar}"/>
      <polygon points="87,13 92,18 92,102 87,102" fill="${bar}"/>
      <polygon points="96,21 100,25 100,102 96,102" fill="${bar}"/>
      <polygon points="81,36 106,19 106,102 81,102" fill="${main}"/>
      <polygon points="109,22 114,27 114,102 109,102" fill="${bar}"/>
      <polygon points="118,30 123,35 123,102 118,102" fill="${bar}"/>
      <polygon points="127,38 131,42 131,102 127,102" fill="${bar}"/>
      <polygon points="116,52 134,38 134,102 116,102" fill="${main}"/>
      <polygon points="137,41 140,44 140,102 137,102" fill="${bar}"/>
      <polygon points="143,46 146,49 146,102 143,102" fill="${bar}"/>
      <polygon points="149,51 152,54 152,102 149,102" fill="${bar}"/>
      <path d="M162 53H181V73L205 53H230L199 77L233 102H207L181 82V102H162V53Z" fill="${main}"/>
      <path d="M267 52C285 52 298 57 303 65H281C278 62 273 61 266 61C252 61 245 68 245 78C245 88 252 94 267 94C276 94 282 92 284 87H265V77H304V102H288L286 97C280 101 272 103 262 103C239 103 225 92 225 78C225 62 240 52 267 52Z" fill="${main}"/>
      <polygon points="308,102 357,53 377,53 328,102" fill="${main}"/>
      <polygon points="310,53 330,53 342,65 332,75" fill="${main}"/>
      <polygon points="353,80 363,70 377,102 357,102" fill="${main}"/>
    </g>
    <rect x="14" y="99" width="363" height="3.2" fill="${bar}"/>
    <text x="195.5" y="130" text-anchor="middle" fill="${main}" stroke="${main}" stroke-width="0.6" stroke-linejoin="round" paint-order="stroke" font-family="'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="800" font-size="26" textLength="363" lengthAdjust="spacingAndGlyphs">KHÔNG GIAN XANH</text>
    <text x="195.5" y="155" text-anchor="middle" fill="${sub}" stroke="${sub}" stroke-width="0.22" stroke-linejoin="round" paint-order="stroke" font-family="'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="800" font-size="20.5" textLength="340" lengthAdjust="spacingAndGlyphs">KIẾN TRÚC - XÂY DỰNG - NỘI THẤT</text>
  </svg>`;
}

const SHARED_CSS = `
:root {
  --kgx-green: #236130;
  --kgx-green-deep: #184522;
  --kgx-green-tint: rgba(35, 97, 48, 0.08);
  --kgx-paper: #FFFFFF;
  --kgx-limestone: #EFF4F0;
  --kgx-limestone-deep: #E2EBE4;
  --kgx-vellum: #F7FAF7;
  --kgx-white: #FFFFFF;
  --kgx-charcoal: #1B4D26;
  --kgx-dark-bg: #236130;
  --kgx-dark-deep: #173F20;
  --kgx-ink: #162019;
  --kgx-muted: #4E5E53;
  --kgx-line: #D6E0D8;
  --kgx-line-subtle: rgba(22, 32, 25, 0.10);
  --kgx-line-strong: #1E3A26;
  --kgx-dark-ink: #FFFFFF;
  --kgx-dark-muted: #E6F2E9;
  --kgx-dark-muted-soft: #E4F1E7;
  --kgx-dark-muted-alt: #C8DFCE;
  --kgx-dark-accent: #CFEAD5;
  --kgx-dark-accent-tint: rgba(207, 234, 213, 0.12);
  --kgx-dark-line: rgba(255, 255, 255, 0.22);
  --kgx-dark-scrim: rgba(27, 77, 38, 0.90);
  --kgx-dark-border-soft: rgba(255, 255, 255, 0.42);
  --status-success-deep: #12351A;
  --status-success-bg: #E7F0E9;
  --status-danger: #8E251F;
  --status-danger-deep: #7F1D1D;
  --status-danger-bg: #F9E9E8;
  --font-sans: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --header-height: 82px;
  --container-max: 1420px;
  --container-padding-x: 44px;
  --section-padding-y: 96px;
  --section-padding-y-mobile: 64px;
  --radius-editorial: 0px;
  --ease-architectural: cubic-bezier(0.16, 1, 0.3, 1);
  --dur-fast: 180ms;
  --dur-base: 260ms;
}
*, *::before, *::after { box-sizing: border-box; border-radius: var(--radius-editorial); }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--kgx-paper); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 15.5px; line-height: 1.72; -webkit-font-smoothing: antialiased; }
a { color: inherit; text-decoration: none; }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--kgx-green); outline-offset: 2px; }
.section-dark a:focus-visible, .section-dark button:focus-visible, .site-footer a:focus-visible, .site-footer button:focus-visible { outline-color: #FFFFFF; }
#main-content:focus { outline: none; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .nav-link, .nav-chevron, .nav-dropdown a, .btn-primary, .btn-secondary, .btn-editorial-link, .slide-idx-btn, .filter-chip, .project-card-media img, .service-name, .footer-links a { transition: none !important; }
}
img { display: block; max-width: 100%; height: auto; }
.tabular-nums { font-variant-numeric: tabular-nums; }
.italic-accent { font-style: italic; color: var(--kgx-green); }
.skip-link { position: absolute; left: -9999px; top: 0; background: var(--kgx-green); color: #FFFFFF; padding: 10px 18px; z-index: 100; font-size: 13px; font-weight: 600; }
.skip-link:focus { left: 16px; top: 16px; }
.container { width: 100%; max-width: var(--container-max); margin: 0 auto; padding: 0 var(--container-padding-x); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }

/* Header */
.site-header { position: sticky; top: 0; z-index: 50; background: color-mix(in srgb, var(--kgx-paper) 96%, transparent); backdrop-filter: blur(10px); }
.header-inner { border-bottom: 1px solid var(--kgx-line); display: flex; align-items: center; justify-content: space-between; height: var(--header-height); gap: 20px; }
.brand-logo { display: block; width: 180px; flex-shrink: 0; }
.brand-logo svg { width: 100%; height: auto; display: block; }
.desktop-nav { display: flex; align-items: center; gap: 24px; }
.nav-group { position: relative; display: inline-flex; align-items: center; }
.nav-link { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 500; line-height: 1.4; letter-spacing: 0.07em; text-transform: uppercase; color: var(--kgx-ink); padding: 8px 0; border: none; border-bottom: 1.5px solid transparent; background: none; font-family: var(--font-sans); cursor: pointer; transition: color var(--dur-fast) ease, border-color var(--dur-fast) ease; white-space: nowrap; }
.nav-link:hover, .nav-link[aria-current="page"], .nav-link[aria-current="true"], .nav-link[aria-expanded="true"] { color: var(--kgx-green); border-bottom-color: var(--kgx-green); }
.nav-chevron { display: inline-block; width: 6px; height: 6px; border-right: 1.4px solid currentColor; border-bottom: 1.4px solid currentColor; transform: rotate(45deg) translateY(-2px); transition: transform var(--dur-fast) ease; }
.nav-link[aria-expanded="true"] .nav-chevron { transform: rotate(-135deg) translateY(-1px); }
.nav-dropdown { position: absolute; top: calc(100% + 1px); left: 0; min-width: 264px; background: var(--kgx-vellum); border: 1px solid var(--kgx-line-strong); padding: 6px 0; z-index: 60; display: grid; }
.nav-dropdown[hidden] { display: none !important; }
.nav-dropdown a { max-width: 380px; line-height: 1.5; }
.guide-list { list-style: none; margin: 0; padding: 0; }
.guide-list li { padding: 24px 0; border-bottom: 1px solid var(--kgx-line); }
.guide-list li:first-child { padding-top: 0; }
.guide-list h2 { margin: 0 0 8px; }
.guide-list a { color: inherit; text-decoration: none; }
.guide-list a:hover { color: var(--kgx-green); }
.nav-dropdown a { display: block; padding: 11px 18px; font-size: 13px; font-weight: 500; color: var(--kgx-ink); border-bottom: 1px solid var(--kgx-line-subtle); transition: background var(--dur-fast) ease, color var(--dur-fast) ease; }
.nav-dropdown a:last-child { border-bottom: none; }
.nav-dropdown a:hover, .nav-dropdown a[aria-current="page"] { background: var(--kgx-green-tint); color: var(--kgx-green); }
.mobile-group { border-bottom: 1px solid var(--kgx-line); padding: 8px 0; }
.mobile-group-title { display: block; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; color: var(--kgx-green); padding: 6px 2px 4px; }
.mobile-sub-links { display: grid; }
.mobile-sub-links a { padding: 9px 2px 9px 12px; font-size: 15.5px; font-weight: 500; color: var(--kgx-ink); border-bottom: none; }
.mobile-sub-links a:hover { color: var(--kgx-green); }
.sibling-nav-list { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--kgx-line); }
.sibling-nav-list li { border-bottom: 1px solid var(--kgx-line-subtle); }
.sibling-nav-list a { display: block; padding: 11px 4px; font-size: 14px; font-weight: 500; color: var(--kgx-ink); }
.sibling-nav-list a:hover, .sibling-nav-list a[aria-current="page"] { color: var(--kgx-green); font-weight: 600; }
.header-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.mobile-menu-btn { display: none; min-height: 44px; padding: 0 12px; background: transparent; border: 1px solid var(--kgx-line-strong); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer; }
.mobile-drawer { display: none; border-top: 1px solid var(--kgx-line); background: var(--kgx-paper); padding: 14px 20px 24px; }
.mobile-drawer-links { display: grid; }
.mobile-drawer-links a { display: flex; align-items: center; justify-content: space-between; padding: 13px 2px; border-bottom: 1px solid var(--kgx-line); font-size: 18px; font-weight: 500; color: var(--kgx-ink); }
.mobile-drawer-links a:hover, .mobile-drawer-links a[aria-current="page"] { color: var(--kgx-green); }

/* Buttons */
.btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 12px 24px; background: var(--kgx-green); color: var(--kgx-white); border: 1px solid var(--kgx-green); font-family: var(--font-sans); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; cursor: pointer; transition: background var(--dur-fast) ease, border-color var(--dur-fast) ease; }
.btn-primary:hover { background: var(--kgx-green-deep); border-color: var(--kgx-green-deep); }
.btn-primary:disabled { opacity: 0.65; cursor: progress; }
.btn-secondary { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 12px 22px; background: transparent; color: var(--kgx-ink); border: 1px solid var(--kgx-line-strong); font-family: var(--font-sans); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.11em; cursor: pointer; transition: background var(--dur-fast) ease, color var(--dur-fast) ease; }
.btn-secondary:hover { background: var(--kgx-ink); color: var(--kgx-paper); }
.btn-editorial-link { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 10px 4px; background: none; border: none; border-bottom: 1px solid var(--kgx-line-strong); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.11em; cursor: pointer; transition: color var(--dur-fast) ease, border-color var(--dur-fast) ease; }
.btn-editorial-link:hover { color: var(--kgx-green); border-bottom-color: var(--kgx-green); }

/* Hero Monograph */
.hero-section { border-bottom: 1px solid var(--kgx-line); }
.hero-grid { display: grid; grid-template-columns: 5fr 7fr; max-width: var(--container-max); margin: 0 auto; }
.hero-manifesto, .hero-plate-col { min-width: 0; }
.hero-manifesto { padding: 56px 44px 48px; border-right: 1px solid var(--kgx-line); display: flex; flex-direction: column; justify-content: space-between; gap: 36px; }
.eyebrow-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 11.5px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.12em; color: var(--kgx-muted); padding-bottom: 18px; margin-bottom: 24px; border-bottom: 1px solid var(--kgx-line-subtle); }
.hero-title, .monograph-title { font-size: clamp(2.4rem, 4.05vw, 3.7rem); font-weight: 500; line-height: 1.1; letter-spacing: -0.015em; margin: 0; color: var(--kgx-ink); }
.hero-lead { margin: 22px 0 0; font-size: 15.5px; line-height: 1.76; color: var(--kgx-muted); max-width: 54ch; }
.hero-cta-group { display: flex; flex-wrap: wrap; align-items: center; gap: 16px 26px; margin-top: 28px; }
.hero-pillars { display: grid; grid-template-columns: repeat(3, 1fr); border-top: 1px solid var(--kgx-line); padding-top: 24px; }
.hero-pillar-item { border-left: 1px solid var(--kgx-line); padding: 0 14px; }
.hero-pillar-item:first-child { border-left: none; padding-left: 0; }
.pillar-label { display: block; font-size: 11px; color: var(--kgx-muted); text-transform: uppercase; letter-spacing: 0.08em; }
.pillar-val { display: block; font-size: 23px; font-weight: 600; color: var(--kgx-ink); line-height: 1.18; margin-top: 4px; }
.pillar-sub { display: block; font-size: 12px; color: var(--kgx-muted); margin-top: 3px; }
.hero-plate-col { display: flex; flex-direction: column; justify-content: space-between; background: var(--kgx-limestone); }
.hero-img-frame { position: relative; flex: 1; min-height: 500px; overflow: hidden; background: var(--kgx-limestone-deep); }
.hero-img-frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hero-slide-panel { width: 100%; height: 100%; }
.hero-slide-panel[hidden] { display: none; }
.hero-caption-bar { background: var(--kgx-paper); border-top: 1px solid var(--kgx-line); padding: 20px 32px; display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.hero-caption-live { min-width: 0; }
.hero-caption-text { min-width: 0; }
.hero-caption-meta { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--kgx-muted); display: flex; flex-wrap: wrap; gap: 8px; }
.hero-caption-code { color: var(--kgx-green); font-weight: 600; }
.hero-caption-title { display: block; margin-top: 4px; font-size: 21px; font-weight: 500; line-height: 1.26; color: var(--kgx-ink); }
.hero-caption-title:hover { color: var(--kgx-green); }
.slide-switcher { display: flex; gap: 6px; flex-shrink: 0; }
.slide-idx-btn { min-width: 44px; min-height: 44px; border: 1px solid var(--kgx-line); background: transparent; color: var(--kgx-muted); font-family: var(--font-sans); font-size: 12px; font-weight: 600; cursor: pointer; transition: background var(--dur-fast) ease, color var(--dur-fast) ease, border-color var(--dur-fast) ease; }
.slide-idx-btn:hover { border-color: var(--kgx-ink); color: var(--kgx-ink); }
.slide-idx-btn[aria-pressed="true"] { background: var(--kgx-ink); color: var(--kgx-paper); border-color: var(--kgx-ink); }

/* Generic Sections */
.section-block, .subpage-body { padding: var(--section-padding-y) 0; border-bottom: 1px solid var(--kgx-line); scroll-margin-top: var(--header-height); }
.section-limestone { background: color-mix(in srgb, var(--kgx-limestone) 58%, var(--kgx-paper)); }
.section-dark { background: var(--kgx-dark-bg); color: var(--kgx-dark-ink); border-bottom-color: var(--kgx-dark-line); }
.section-eyebrow { display: block; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.18em; color: var(--kgx-green); margin-bottom: 12px; }
.section-dark .section-eyebrow { color: var(--kgx-dark-accent); }
.section-heading { font-size: clamp(2.1rem, 3.3vw, 3.15rem); font-weight: 500; line-height: 1.12; letter-spacing: -0.01em; margin: 0; }
.section-lead { margin: 18px 0 30px; color: var(--kgx-muted); font-size: 15.5px; line-height: 1.76; max-width: 56ch; }

/* Architectural Placeholder */
.arch-placeholder { position: relative; width: 100%; height: 100%; min-height: 260px; background: var(--kgx-limestone); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.arch-placeholder svg { width: 100%; height: 100%; object-fit: cover; }
.arch-placeholder-label { position: absolute; bottom: 14px; left: 16px; background: color-mix(in srgb, var(--kgx-paper) 92%, transparent); border: 1px solid var(--kgx-line-strong); padding: 4px 10px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--kgx-ink); }

/* Portfolio Grid */
.portfolio-toolbar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 24px; padding-bottom: 26px; border-bottom: 1px solid var(--kgx-line); }
.filter-bar { display: flex; flex-wrap: wrap; gap: 6px 20px; }
.filter-chip { display: inline-flex; align-items: center; background: none; border: none; border-bottom: 2px solid transparent; padding: 10px 2px; min-height: 44px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: var(--kgx-muted); transition: color var(--dur-fast) ease, border-color var(--dur-fast) ease; }
.filter-chip:hover { color: var(--kgx-ink); }
.filter-chip[aria-current="true"] { color: var(--kgx-ink); border-bottom-color: var(--kgx-green); }
.projects-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 52px 38px; margin-top: 44px; }
.project-card { grid-column: span 6; display: flex; flex-direction: column; min-width: 0; }
.project-card.span-7 { grid-column: span 7; }
.project-card.span-5 { grid-column: span 5; }
.project-card-media { position: relative; aspect-ratio: 16 / 10.4; overflow: hidden; background: var(--kgx-limestone); border: 1px solid var(--kgx-line); }
.project-card-media img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.7s var(--ease-architectural); }
.project-card:hover .project-card-media img { transform: scale(1.028); }
.project-status-badge { position: absolute; top: 14px; left: 14px; background: color-mix(in srgb, var(--kgx-paper) 94%, transparent); color: var(--kgx-ink); border: 1px solid var(--kgx-line-strong); padding: 4px 10px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; }
.project-card-body { padding-top: 16px; border-top: 1px solid var(--kgx-line); margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
.project-meta-line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 11.5px; font-weight: 600; color: var(--kgx-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.project-card-title { font-size: 24px; font-weight: 500; line-height: 1.24; margin: 2px 0 0; color: var(--kgx-ink); }
.project-card-title a:hover { color: var(--kgx-green); }
.project-card-summary { margin: 0; font-size: 14.5px; color: var(--kgx-muted); line-height: 1.68; }
.project-detail-trigger { display: inline-flex; align-items: center; gap: 8px; padding: 8px 0; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: var(--kgx-green); border-bottom: 1px solid transparent; width: fit-content; }
.project-detail-trigger:hover { color: var(--kgx-green-deep); border-bottom-color: var(--kgx-green-deep); }
.empty-state { padding: 36px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum); color: var(--kgx-muted); margin-top: 32px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.empty-state p { margin: 0; }

/* Services Sticky Layout */
.services-layout { display: grid; grid-template-columns: 5fr 7fr; gap: 56px; align-items: start; }
.services-sticky-card { border: 1px solid var(--kgx-line); background: var(--kgx-vellum); padding: 18px; }
@media (min-width: 1121px) {
  .services-layout > div:first-child { position: sticky; top: calc(var(--header-height) + 24px); }
}
.services-preview-frame { aspect-ratio: 4 / 3; overflow: hidden; background: var(--kgx-limestone); margin-bottom: 14px; }
.services-preview-code { display: block; font-size: 11.5px; font-weight: 600; color: var(--kgx-green); text-transform: uppercase; letter-spacing: 0.08em; }
.services-preview-caption p { margin: 6px 0 0; font-size: 13.5px; color: var(--kgx-muted); line-height: 1.62; }
.services-list { border-top: 1px solid var(--kgx-line-strong); }
.service-item { border-bottom: 1px solid var(--kgx-line); }
.service-heading { margin: 0; }
.service-trigger { width: 100%; background: none; border: none; padding: 24px 0; text-align: left; display: flex; align-items: baseline; justify-content: space-between; gap: 16px; cursor: pointer; color: var(--kgx-ink); font-family: var(--font-sans); }
.service-name { font-size: clamp(1.35rem, 2vw, 1.85rem); font-weight: 500; margin: 0; transition: color var(--dur-fast) ease; }
.service-trigger:hover .service-name { color: var(--kgx-green); }
.service-icon { font-size: 20px; color: var(--kgx-muted); font-weight: 500; }
.service-panel { display: none; padding: 0 0 26px; }
.service-item.expanded .service-panel { display: block; }
.service-item.expanded .service-icon { color: var(--kgx-green); }
.service-panel p { margin: 0 0 18px; color: var(--kgx-muted); font-size: 15px; line-height: 1.74; }

/* About Philosophy & Voices */
.about-grid { display: grid; grid-template-columns: 5fr 7fr; gap: 56px; align-items: start; }
.about-essay { margin: 0; font-size: 16px; line-height: 1.82; color: var(--kgx-ink); max-width: 62ch; }
.philosophy-ledger { display: grid; grid-template-columns: repeat(3, 1fr); margin-top: 48px; border-top: 1px solid var(--kgx-line-strong); border-bottom: 1px solid var(--kgx-line); }
.philosophy-cell { padding: 30px 28px; border-right: 1px solid var(--kgx-line); }
.philosophy-cell:first-child { padding-left: 0; }
.philosophy-cell:last-child { border-right: none; padding-right: 0; }
.pillar-box-code { display: block; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; color: var(--kgx-green); margin-bottom: 10px; }
.philosophy-cell h2, .philosophy-cell h3 { font-size: 23px; font-weight: 500; margin: 0 0 10px; color: var(--kgx-ink); line-height: 1.25; }
.philosophy-cell p { margin: 0; font-size: 14.5px; color: var(--kgx-muted); line-height: 1.72; }
.voices-section { margin-top: 52px; }
.voices-header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.14em; color: var(--kgx-muted); padding-bottom: 14px; border-bottom: 1px solid var(--kgx-line); }
.voices-ledger { display: grid; grid-template-columns: repeat(2, 1fr); }
.voice-entry { margin: 0; padding: 30px 34px 26px 0; border-right: 1px solid var(--kgx-line); border-bottom: 1px solid var(--kgx-line-subtle); display: flex; flex-direction: column; justify-content: space-between; gap: 18px; }
.voice-entry:nth-child(even) { border-right: none; padding-left: 34px; padding-right: 0; }
.voice-quote-text { font-size: 18.5px; line-height: 1.56; color: var(--kgx-ink); margin: 0; }
.voice-meta { font-size: 11.5px; font-weight: 600; color: var(--kgx-muted); text-transform: uppercase; letter-spacing: 0.06em; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid var(--kgx-line-subtle); }

/* Factory & Comparator */
.factory-header-grid { display: grid; grid-template-columns: 6fr 6fr; gap: 48px; align-items: end; margin-bottom: 36px; }
.factory-lead { margin: 0; font-size: 15px; color: var(--kgx-dark-muted); line-height: 1.76; }
.comparator-frame-wrap { border: 1px solid var(--kgx-dark-line); background: var(--kgx-dark-deep); }
.comparator-top-caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; padding: 12px 18px; border-bottom: 1px solid var(--kgx-dark-line); font-size: 11px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--kgx-dark-muted); }
.comparator-stage { position: relative; width: 100%; aspect-ratio: 21 / 9.8; background: var(--kgx-dark-deep); overflow: hidden; user-select: none; touch-action: pan-y; cursor: ew-resize; }
.comparator-after-img, .comparator-before-clip img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.comparator-before-clip { position: absolute; inset: 0; clip-path: inset(0 50% 0 0); }
.comparator-divider { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; background: var(--kgx-paper); pointer-events: none; z-index: 5; }
.comparator-badge { position: absolute; bottom: 16px; padding: 6px 12px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; z-index: 4; pointer-events: none; }
.comparator-badge.before { left: 16px; background: var(--kgx-paper); color: var(--kgx-ink); border: 1px solid var(--kgx-ink); }
.comparator-badge.after { right: 16px; background: var(--kgx-dark-scrim); color: var(--kgx-paper); border: 1px solid var(--kgx-dark-border-soft); }
.comparator-handle { position: absolute; top: 0; bottom: 0; left: 50%; transform: translateX(-50%); z-index: 6; display: flex; align-items: center; justify-content: center; width: 48px; background: transparent; border: none; padding: 0; cursor: ew-resize; }
.comparator-knob { width: 42px; height: 50px; background: var(--kgx-paper); color: var(--kgx-ink); border: 1px solid var(--kgx-ink); display: flex; align-items: center; justify-content: center; }
.comparator-handle:hover .comparator-knob { background: var(--kgx-green); color: var(--kgx-white); border-color: var(--kgx-white); }
.comparator-scale-bar { display: flex; justify-content: space-between; gap: 12px; padding: 10px 18px; border-top: 1px solid var(--kgx-dark-line); font-size: 10.5px; font-weight: 600; letter-spacing: 0.1em; color: var(--kgx-dark-muted); }
.materials-strip { display: grid; grid-template-columns: repeat(4, 1fr); margin-top: 44px; border-top: 1px solid var(--kgx-dark-line); border-bottom: 1px solid var(--kgx-dark-line); }
.material-cell { padding: 26px 22px; border-right: 1px solid var(--kgx-dark-line); }
.material-cell:first-child { padding-left: 0; }
.material-cell:last-child { border-right: none; padding-right: 0; }
.material-cell-label { display: block; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: var(--kgx-dark-accent); margin-bottom: 6px; }
.material-cell strong { display: block; font-size: 17px; font-weight: 600; color: var(--kgx-dark-ink); margin-bottom: 6px; }
.material-cell p { margin: 0; font-size: 13.5px; color: var(--kgx-dark-muted); line-height: 1.64; }
.section-process-light { background: var(--kgx-paper); color: var(--kgx-ink); }
.section-process-light .section-eyebrow, .section-process-light .material-cell-label { color: var(--kgx-green); }
.section-process-light .factory-lead, .section-process-light .material-cell p { color: var(--kgx-muted); }
.section-process-light .material-cell strong { color: var(--kgx-ink); }
.section-process-light .materials-strip { border-top-color: var(--kgx-line-strong); border-bottom-color: var(--kgx-line); }
.section-process-light .material-cell { border-right-color: var(--kgx-line); }

/* Contact Split & Lead Form */
.contact-split { display: grid; grid-template-columns: 5fr 7fr; gap: 56px; align-items: start; }
.offices-ledger { border-top: 1px solid var(--kgx-line-strong); display: grid; margin-top: 24px; }
.office-item { padding: 16px 0; border-bottom: 1px solid var(--kgx-line); }
.office-region { font-size: 11.5px; font-weight: 600; color: var(--kgx-green); text-transform: uppercase; letter-spacing: 0.08em; display: block; }
.office-addr { margin: 4px 0 0; font-size: 14px; color: var(--kgx-ink); line-height: 1.6; }
.office-actions { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; color: var(--kgx-muted); }
.office-map-link { color: var(--kgx-green); font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; font-size: 11.5px; }
.office-map-link:hover { text-decoration: underline; }
.direct-channels-ledger { margin-top: 22px; display: grid; gap: 10px; font-size: 13px; }
.channel-row { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--kgx-line-subtle); }
.channel-row span { color: var(--kgx-muted); text-transform: uppercase; font-size: 11.5px; letter-spacing: 0.06em; }
.channel-row a { color: var(--kgx-ink); font-weight: 600; }
.channel-row a.channel-hotline { color: var(--kgx-green); font-weight: 700; }
.form-box { background: var(--kgx-vellum); border: 1px solid var(--kgx-line-strong); padding: 36px 38px; }
.form-sheet-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 16px; margin-bottom: 24px; border-bottom: 1px solid var(--kgx-line); }
.form-sheet-code { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--kgx-green); }
.form-box-title { margin: 4px 0 0; font-size: 22px; font-weight: 500; }
.form-sla-tag { font-size: 11px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--kgx-muted); }
.form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.field-group { margin-bottom: 18px; }
.field-label { display: block; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.07em; color: var(--kgx-ink); margin-bottom: 8px; }
.field-input, .field-select, .field-textarea { width: 100%; min-height: 46px; padding: 11px 13px; background: var(--kgx-paper); border: 1px solid var(--kgx-line); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 14.5px; }
.field-input:focus, .field-select:focus, .field-textarea:focus { border-color: var(--kgx-green); background: var(--kgx-white); }
.field-input[aria-invalid="true"], .field-select[aria-invalid="true"], .field-textarea[aria-invalid="true"] { border-color: var(--status-danger); background: var(--status-danger-bg); }
.form-helper-note { margin: 0 0 20px; font-size: 13.5px; line-height: 1.6; color: var(--kgx-muted); }
.form-submit-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding-top: 12px; border-top: 1px solid var(--kgx-line); }
.form-privacy-note { font-size: 12px; color: var(--kgx-muted); margin: 0; }
.status-banner { display: none; padding: 14px 16px; margin-top: 18px; border: 1px solid; font-size: 14px; }
.status-banner.visible { display: block; }
.status-banner.success { background: var(--status-success-bg); border-color: var(--kgx-green); color: var(--status-success-deep); }
.status-banner.error { background: var(--status-danger-bg); border-color: var(--status-danger); color: var(--status-danger-deep); }

/* Project Monograph Sub-page */
.subpage-folio-bar { border-bottom: 1px solid var(--kgx-line); background: var(--kgx-vellum); }
.subpage-folio-inner { min-height: 54px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding-top: 10px; padding-bottom: 10px; }
.subpage-back-btn { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--kgx-ink); }
.subpage-back-btn:hover { color: var(--kgx-green); }
.subpage-breadcrumb { font-size: 11.5px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--kgx-green); }
.monograph-header { display: grid; grid-template-columns: 7fr 5fr; gap: 48px; align-items: end; padding-bottom: 32px; border-bottom: 1px solid var(--kgx-line-strong); }
.monograph-summary-lead { margin: 0; font-size: 15.5px; line-height: 1.76; color: var(--kgx-muted); }
.monograph-spec-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); border-bottom: 1px solid var(--kgx-line); margin-bottom: 36px; }
.monograph-spec-cell { padding: 16px 18px; border-right: 1px solid var(--kgx-line); }
.monograph-spec-cell:first-child { padding-left: 0; }
.monograph-spec-cell:last-child { border-right: none; padding-right: 0; }
.monograph-spec-label { display: block; font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: var(--kgx-muted); margin-bottom: 4px; }
.monograph-spec-val { font-size: 13.5px; font-weight: 600; color: var(--kgx-ink); }
.monograph-hero-plate { aspect-ratio: 16 / 9.2; background: var(--kgx-limestone); border: 1px solid var(--kgx-line); overflow: hidden; }
.monograph-hero-plate img { width: 100%; height: 100%; object-fit: cover; }
.detail-gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 20px; margin-top: 24px; }
.detail-gallery-figure { margin: 0; }
.detail-gallery-figure figcaption { margin-top: 8px; font-size: 13px; line-height: 1.5; color: var(--kgx-muted); }
a.detail-gallery-item { display: block; cursor: zoom-in; }
.detail-gallery-item { aspect-ratio: 4 / 3; overflow: hidden; border: 1px solid var(--kgx-line); background: var(--kgx-limestone); }
.detail-gallery-item img { width: 100%; height: 100%; object-fit: cover; }
.monograph-essay-grid { display: grid; grid-template-columns: 7fr 5fr; gap: 48px; margin-top: 44px; padding-top: 36px; border-top: 1px solid var(--kgx-line); }
.monograph-header + .monograph-essay-grid { border-top: none; margin-top: 0; padding-top: 32px; }
.essay-h2 { font-size: 24px; font-weight: 500; margin: 24px 0 12px; }
.essay-h3 { font-size: 19px; font-weight: 600; margin: 20px 0 10px; }
.essay-p { margin: 0 0 16px; color: var(--kgx-ink); line-height: 1.78; }
.essay-list { margin: 0 0 18px; padding-left: 20px; color: var(--kgx-ink); }
.monograph-aside-card { border: 1px solid var(--kgx-line); background: var(--kgx-vellum); padding: 28px; display: flex; flex-direction: column; gap: 18px; align-self: start; }
.aside-utility-row { display: flex; flex-wrap: wrap; gap: 8px 18px; padding-top: 14px; border-top: 1px solid var(--kgx-line); }
.aside-utility-btn { font-size: 11.5px; min-height: 36px; padding: 6px 0; }
.aside-phone { font-weight: 600; color: var(--kgx-green); }
.show-all-row { display: flex; justify-content: center; margin-top: 48px; }
.services-preview-frame img { width: 100%; height: 100%; object-fit: cover; }

/* Company Legal Dossier (/gioi-thieu) */
.company-dossier { margin-top: 48px; padding: 36px 40px; background: var(--kgx-vellum); border: 1px solid var(--kgx-line); }
.company-dossier-head { padding-bottom: 16px; margin-bottom: 22px; border-bottom: 1px solid var(--kgx-line); }
.company-dossier-title { margin: 0; font-size: clamp(1.5rem, 2.2vw, 1.95rem); font-weight: 600; color: var(--kgx-ink); line-height: 1.25; }
.company-dossier-lead { margin: 0 0 22px; font-size: 15px; line-height: 1.78; color: var(--kgx-muted); max-width: 74ch; }
.company-dossier-lead strong { color: var(--kgx-ink); font-weight: 600; }
.company-dossier-lead a { color: var(--kgx-green); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.company-dossier-legal-name { margin: 0 0 16px; font-size: 14px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--kgx-green); }
.company-dossier-contacts { list-style: none; padding: 0; margin: 0 0 20px; display: flex; flex-wrap: wrap; gap: 10px 28px; font-size: 14.5px; }
.company-dossier-contacts li { display: inline-flex; align-items: center; gap: 9px; }
.company-dossier-contacts svg { width: 16px; height: 16px; flex-shrink: 0; color: var(--kgx-green); }
.company-dossier-contacts a { color: var(--kgx-ink); font-weight: 500; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--kgx-line-strong); }
.company-dossier-contacts a:hover { color: var(--kgx-green); text-decoration-color: var(--kgx-green); }
.company-dossier-facts { display: grid; gap: 10px; padding-top: 18px; border-top: 1px solid var(--kgx-line); font-size: 14.5px; line-height: 1.65; color: var(--kgx-ink); }
.company-dossier-facts p { margin: 0; }
.company-dossier-facts strong { font-weight: 600; color: var(--kgx-ink); }

/* Footer */
.site-footer { background: var(--kgx-charcoal); color: var(--kgx-dark-muted-soft); padding: 68px 0 42px; border-top: 1px solid var(--kgx-dark-line); }
.footer-grid { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 40px; padding-bottom: 42px; border-bottom: 1px solid var(--kgx-dark-line); }
.footer-logo { width: 236px; margin-bottom: 18px; }
.footer-desc { margin: 0; font-size: 13.5px; color: var(--kgx-dark-muted); line-height: 1.68; max-width: 48ch; }
.footer-desc strong { color: #FFFFFF; font-weight: 600; }
.footer-legal-name { margin: 16px 0 12px; font-size: 12.5px; font-weight: 700; line-height: 1.5; letter-spacing: 0.04em; text-transform: uppercase; color: #FFFFFF; }
.footer-meta-links { list-style: none; padding: 0; margin: 0 0 14px; display: grid; gap: 8px; font-size: 13.5px; }
.footer-meta-links li { display: flex; align-items: center; gap: 9px; }
.footer-meta-links svg { width: 15px; height: 15px; flex-shrink: 0; color: var(--kgx-dark-accent); }
.footer-meta-links a { color: var(--kgx-dark-muted-soft); text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(255, 255, 255, 0.35); transition: color var(--dur-fast) ease, text-decoration-color var(--dur-fast) ease; }
.footer-meta-links a:hover { color: #FFFFFF; text-decoration-color: #FFFFFF; }
.footer-legal-lines { display: grid; gap: 6px; font-size: 13px; line-height: 1.55; color: var(--kgx-dark-muted); }
.footer-legal-lines p { margin: 0; }
.footer-legal-lines strong { color: #FFFFFF; font-weight: 600; }
.footer-col-title { display: block; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; color: var(--kgx-dark-accent); margin-bottom: 16px; }
.footer-links { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; font-size: 13.5px; }
.footer-links a { color: var(--kgx-dark-muted-soft); transition: color var(--dur-fast) ease; }
.footer-links a:hover { color: var(--kgx-white); }
.footer-bottom { padding-top: 24px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; font-size: 11.5px; color: var(--kgx-dark-muted-alt); letter-spacing: 0.04em; }

/* Responsive */
@media (max-width: 1120px) {
  .desktop-nav { display: none; }
  .mobile-drawer.open {
    display: block;
    position: absolute;
    inset: 100% 0 auto;
    max-height: calc(100vh - var(--header-height));
    max-height: calc(100dvh - var(--header-height));
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }
  .mobile-menu-btn { display: inline-flex; align-items: center; gap: 8px; }
  .hero-grid, .services-layout, .about-grid, .factory-header-grid, .contact-split, .monograph-header, .monograph-essay-grid { grid-template-columns: 1fr; }
  .hero-manifesto { border-right: none; border-bottom: 1px solid var(--kgx-line); padding: 40px 28px; }
  .hero-img-frame { min-height: 360px; aspect-ratio: 16 / 10; }
  .footer-grid { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 1024px) {
  .container { padding: 0 28px; }
}
@media (max-width: 960px) {
  .project-card, .project-card.span-7, .project-card.span-5 { grid-column: span 12; }
  .projects-grid { gap: 38px 0; }
  .philosophy-ledger, .voices-ledger { grid-template-columns: 1fr; }
  .philosophy-cell { padding: 22px 0; border-right: none; border-bottom: 1px solid var(--kgx-line); }
  .philosophy-cell:last-child { border-bottom: none; }
  .voice-entry, .voice-entry:nth-child(even) { padding: 24px 0; border-right: none; }
  .materials-strip { grid-template-columns: repeat(2, 1fr); }
  .material-cell { padding: 20px 16px; border-bottom: 1px solid var(--kgx-dark-line); }
  .section-process-light .material-cell { border-bottom-color: var(--kgx-line); }
  .material-cell:nth-child(even) { border-right: none; }
  .monograph-spec-strip { grid-template-columns: repeat(2, 1fr); }
  .monograph-spec-cell, .monograph-spec-cell:last-child { padding: 14px 12px; border-bottom: 1px solid var(--kgx-line); }
  .monograph-spec-cell:nth-child(odd) { padding-left: 0; }
  .monograph-spec-cell:nth-child(even) { border-right: none; padding-right: 0; }
  .monograph-spec-cell:last-child:nth-child(odd) { grid-column: 1 / -1; border-right: none; padding-right: 0; }
  .monograph-spec-strip { border-bottom: none; }
}
@media (max-width: 768px) {
  .footer-links { gap: 0; }
  .footer-meta-links a { display: inline-flex; align-items: center; min-height: 36px; }
  .company-dossier { padding: 24px 18px; }
  .footer-links a, .channel-row a, .subpage-back-btn, .aside-phone, .office-map-link { display: inline-flex; align-items: center; min-height: 40px; }
  .channel-row { align-items: center; padding-bottom: 0; }
  .container { padding: 0 18px; }
  .section-block, .subpage-body { padding: var(--section-padding-y-mobile) 0; }
  .header-inner { gap: 8px; }
  .brand-logo { width: 166px; flex-shrink: 1; min-width: 0; }
  .footer-logo { width: 204px; }
  .header-cta-btn { padding: 8px 12px; font-size: 11px; letter-spacing: 0.06em; min-height: 44px; white-space: nowrap; }
  .hero-manifesto { padding: 32px 18px; }
  .hero-pillars { grid-template-columns: 1fr; gap: 14px; }
  .hero-pillar-item { border-left: none; padding: 0 0 12px; border-bottom: 1px solid var(--kgx-line-subtle); }
  .hero-pillar-item:last-child { border-bottom: none; padding-bottom: 0; }
  .hero-caption-bar { flex-direction: column; align-items: flex-start; padding: 18px; }
  .form-grid-2 { grid-template-columns: 1fr; gap: 0; }
  .form-box { padding: 24px 18px; }
  .materials-strip, .footer-grid { grid-template-columns: 1fr; }
  .material-cell { padding: 18px 0; border-right: none; }
  .comparator-stage { aspect-ratio: 16 / 11; }
}
@media (max-width: 600px) {
  .brand-logo { width: 144px; flex-shrink: 0; }
  .header-cta-btn { padding: 8px 10px; }
  .mobile-menu-btn { padding: 0 10px; }
}
@media (max-width: 375px) {
  .header-inner { padding: 0 12px; gap: 6px; }
  .header-actions { gap: 6px; }
  .brand-logo { width: 116px; flex-shrink: 1; min-width: 84px; }
  .header-cta-btn { padding: 8px 8px; font-size: 10.5px; letter-spacing: 0.03em; }
  .mobile-menu-btn { padding: 0 8px; font-size: 10.5px; letter-spacing: 0.04em; }
}
`;

const CLIENT_ENHANCEMENT_JS = `
(function(){
  var mBtn = document.getElementById('kgxMobileBtn');
  var mDrawer = document.getElementById('kgxMobileDrawer');
  if (mBtn && mDrawer) {
    function setMenuOpen(open) {
      mDrawer.classList.toggle('open', open);
      mBtn.setAttribute('aria-expanded', String(open));
      mBtn.setAttribute('aria-label', open ? 'Đóng menu điều hướng' : 'Mở menu điều hướng');
    }
    mBtn.addEventListener('click', function(){
      setMenuOpen(!mDrawer.classList.contains('open'));
    });
    mDrawer.addEventListener('click', function(event){
      if (event.target.closest('a')) setMenuOpen(false);
    });
    document.addEventListener('click', function(event){
      if (mDrawer.classList.contains('open') && event.target && event.target.closest && !event.target.closest('.site-header')) {
        setMenuOpen(false);
      }
    });
    document.addEventListener('keydown', function(event){
      if (event.key === 'Escape' && mDrawer.classList.contains('open')) {
        setMenuOpen(false);
        mBtn.focus();
      }
    });
  }

  document.querySelectorAll('.nav-toggle').forEach(function(toggle){
    toggle.addEventListener('click', function(){
      var targetId = toggle.getAttribute('aria-controls');
      var panel = targetId ? document.getElementById(targetId) : null;
      if (!panel) return;
      var willOpen = panel.hasAttribute('hidden');
      document.querySelectorAll('.nav-toggle').forEach(function(other){
        var oId = other.getAttribute('aria-controls');
        var oPanel = oId ? document.getElementById(oId) : null;
        if (oPanel) oPanel.setAttribute('hidden', '');
        other.setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        panel.removeAttribute('hidden');
        toggle.setAttribute('aria-expanded', 'true');
      }
    });
  });
  document.addEventListener('click', function(ev){
    if (!ev.target || !ev.target.closest || !ev.target.closest('.nav-group')) {
      document.querySelectorAll('.nav-toggle').forEach(function(other){
        var oId = other.getAttribute('aria-controls');
        var oPanel = oId ? document.getElementById(oId) : null;
        if (oPanel) oPanel.setAttribute('hidden', '');
        other.setAttribute('aria-expanded', 'false');
      });
    }
  });
  document.addEventListener('keydown', function(event){
    if (event.key !== 'Escape') return;
    var openToggle = document.querySelector('.nav-toggle[aria-expanded="true"]');
    if (!openToggle) return;
    var targetId = openToggle.getAttribute('aria-controls');
    var panel = targetId ? document.getElementById(targetId) : null;
    if (panel) panel.setAttribute('hidden', '');
    openToggle.setAttribute('aria-expanded', 'false');
    openToggle.focus();
  });

  var slideBtns = document.querySelectorAll('[data-hero-slide-btn]');
  if (slideBtns.length > 0) {
    function activateSlide(btn) {
      var idx = btn.getAttribute('data-hero-slide-btn');
      slideBtns.forEach(function(b){ b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      document.querySelectorAll('[data-hero-slide-panel]').forEach(function(p){
        if (p.getAttribute('data-hero-slide-panel') === idx) p.removeAttribute('hidden');
        else p.setAttribute('hidden', '');
      });
      document.querySelectorAll('[data-hero-caption-panel]').forEach(function(c){
        if (c.getAttribute('data-hero-caption-panel') === idx) c.removeAttribute('hidden');
        else c.setAttribute('hidden', '');
      });
    }
    slideBtns.forEach(function(btn, i){
      btn.addEventListener('click', function(){ activateSlide(btn); });
      btn.addEventListener('keydown', function(event){
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          var next = slideBtns[(i + 1) % slideBtns.length];
          if (next) { activateSlide(next); next.focus(); }
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          var prev = slideBtns[(i - 1 + slideBtns.length) % slideBtns.length];
          if (prev) { activateSlide(prev); prev.focus(); }
        }
      });
    });
  }

  var svcItems = document.querySelectorAll('.service-item');
  if (svcItems.length > 0) {
    var svcCap = document.getElementById('kgxSvcCaption');
    var svcSub = document.getElementById('kgxSvcSubText');
    svcItems.forEach(function(item, itemIdx){
      var trig = item.querySelector('.service-trigger');
      if (!trig) return;
      trig.addEventListener('click', function(){
        svcItems.forEach(function(other){
          var active = other === item;
          other.classList.toggle('expanded', active);
          var t = other.querySelector('.service-trigger');
          if (t) t.setAttribute('aria-expanded', active ? 'true' : 'false');
          var ic = other.querySelector('.service-icon');
          if (ic) ic.textContent = active ? '−' : '+';
        });
        document.querySelectorAll('[data-svc-photo]').forEach(function(ph){
          if (ph.getAttribute('data-svc-photo') === String(itemIdx)) ph.removeAttribute('hidden');
          else ph.setAttribute('hidden', '');
        });
        if (svcCap) svcCap.textContent = item.getAttribute('data-svc-title') || '';
        if (svcSub) svcSub.textContent = item.getAttribute('data-svc-desc') || '';
      });
    });
  }

  document.querySelectorAll('.comparator-frame-wrap').forEach(function(wrap){
    var stage = wrap.querySelector('.comparator-stage');
    var clip = wrap.querySelector('.comparator-before-clip');
    var div = wrap.querySelector('.comparator-divider');
    var handle = wrap.querySelector('.comparator-handle');
    if (!stage || !clip || !handle) return;
    var pct = 50;
    function apply(v){
      pct = Math.max(5, Math.min(95, v));
      clip.style.clipPath = 'inset(0 ' + (100 - pct) + '% 0 0)';
      if (div) div.style.left = pct + '%';
      handle.style.left = pct + '%';
      handle.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
    var dragging = false;
    function fromClientX(x){
      var r = stage.getBoundingClientRect();
      if (r.width > 0) apply(((x - r.left) / r.width) * 100);
    }
    stage.addEventListener('pointerdown', function(e){
      dragging = true;
      if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (_err) {} }
      fromClientX(e.clientX);
    });
    window.addEventListener('pointermove', function(e){ if (dragging) fromClientX(e.clientX); });
    window.addEventListener('pointerup', function(){ dragging = false; });
    window.addEventListener('pointercancel', function(){ dragging = false; });
    handle.addEventListener('keydown', function(e){
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); apply(pct - 5); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); apply(pct + 5); }
      if (e.key === 'Home') { e.preventDefault(); apply(5); }
      if (e.key === 'End') { e.preventDefault(); apply(95); }
    });
  });

  var form = document.getElementById('kgxLeadForm');
  if (form) {
    form.addEventListener('input', function(ev){
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('aria-invalid') === 'true') {
        ev.target.removeAttribute('aria-invalid');
      }
    });
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      var banner = document.getElementById('kgxLeadBanner');
      var btn = form.querySelector('button[type="submit"]');
      var hotline = form.getAttribute('data-hotline') || '0937 177 792';
      if (banner) { banner.className = 'status-banner'; banner.textContent = ''; banner.setAttribute('role', 'status'); }
      form.querySelectorAll('[aria-invalid="true"]').forEach(function(el){ el.removeAttribute('aria-invalid'); });
      var fd = new FormData(form);
      var name = String(fd.get('name') || '').trim();
      var phone = String(fd.get('phone') || '').trim();
      var email = String(fd.get('email') || '').trim();
      var region = String(fd.get('region') || '').trim();
      var svc = String(fd.get('interestedService') || '').trim();
      var message = String(fd.get('message') || '').trim();
      var website = String(fd.get('website') || '');
      var digits = phone.replace(/[^0-9]/g, '');
      if (!name) {
        var nameEl = document.getElementById('kgxName');
        if (nameEl) { nameEl.setAttribute('aria-invalid', 'true'); nameEl.focus(); }
        if (banner) {
          banner.setAttribute('role', 'alert');
          banner.className = 'status-banner visible error';
          banner.textContent = 'Vui lòng nhập họ và tên của bạn.';
        }
        return;
      }
      if (digits.length < 9 || digits.length > 15 || /[^0-9+().\\s-]/.test(phone)) {
        var phoneEl = document.getElementById('kgxPhone');
        if (phoneEl) { phoneEl.setAttribute('aria-invalid', 'true'); phoneEl.focus(); }
        if (banner) {
          banner.setAttribute('role', 'alert');
          banner.className = 'status-banner visible error';
          banner.textContent = 'Số điện thoại chưa hợp lệ (cần 9–15 chữ số), ví dụ 0937 177 792.';
        }
        return;
      }
      if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        var emailEl = document.getElementById('kgxEmail');
        if (emailEl) { emailEl.setAttribute('aria-invalid', 'true'); emailEl.focus(); }
        if (banner) {
          banner.setAttribute('role', 'alert');
          banner.className = 'status-banner visible error';
          banner.textContent = 'Địa chỉ email chưa đúng định dạng. Bạn có thể để trống nếu không muốn nhập.';
        }
        return;
      }
      var payload = {
        name: name,
        phone: phone,
        email: email || null,
        region: region || null,
        interestedService: svc || null,
        message: message || null,
        website: website
      };
      var originalBtnText = btn ? btn.textContent : '';
      if (btn) { btn.setAttribute('disabled', 'disabled'); btn.textContent = 'Đang gửi...'; }
      try {
        var idemKey = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('lead-' + Date.now() + '-' + Math.random().toString(16).slice(2));
        var res = await fetch('/api/v1/public/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          form.reset();
          if (banner) {
            banner.setAttribute('role', 'status');
            banner.className = 'status-banner visible success';
            banner.textContent = 'Đã tiếp nhận thông tin. Không Gian Xanh sẽ liên hệ lại qua số điện thoại bạn vừa gửi; nếu cần trao đổi ngay, bạn có thể gọi ' + hotline + ' hoặc nhắn Zalo.';
          }
        } else {
          var errData = await res.json().catch(function(){ return null; });
          if (banner) {
            banner.setAttribute('role', 'alert');
            banner.className = 'status-banner visible error';
            banner.textContent = (errData && errData.error && errData.error.message) ? String(errData.error.message) + ' Bạn cũng có thể gọi ' + hotline + '.' : 'Không thể gửi yêu cầu lúc này. Vui lòng gọi ' + hotline + '.';
          }
        }
      } catch (_err) {
        if (banner) {
          banner.setAttribute('role', 'alert');
          banner.className = 'status-banner visible error';
          banner.textContent = 'Lỗi kết nối mạng. Vui lòng thử lại hoặc gọi ' + hotline + '.';
        }
      } finally {
        if (btn) { btn.removeAttribute('disabled'); btn.textContent = originalBtnText; }
      }
    });
  }

  function announceCopy(btn, label, statusText) {
    var status = btn.parentElement ? btn.parentElement.querySelector('[data-copy-status]') : null;
    var orig = btn.getAttribute('data-orig-label') || btn.textContent;
    btn.setAttribute('data-orig-label', orig);
    btn.textContent = label;
    if (status) status.textContent = statusText;
    window.setTimeout(function(){ btn.textContent = orig; }, 2500);
  }
  document.querySelectorAll('[data-copy-link]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var href = window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(href).then(
          function(){ announceCopy(btn, 'Đã sao chép', 'Đã sao chép liên kết trang'); },
          function(){ announceCopy(btn, 'Không sao chép được', 'Không thể sao chép liên kết'); }
        );
      } else {
        announceCopy(btn, 'Không sao chép được', 'Trình duyệt không hỗ trợ sao chép tự động');
      }
    });
  });
  document.querySelectorAll('[data-copy-md]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var mdUrl = btn.getAttribute('data-copy-md');
      if (!mdUrl) return;
      if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
        var item = new ClipboardItem({
          'text/plain': fetch(mdUrl).then(function(r){ return r.text(); }).then(function(t){ return new Blob([t], { type: 'text/plain' }); })
        });
        navigator.clipboard.write([item]).then(
          function(){ announceCopy(btn, 'Đã sao chép Markdown', 'Đã sao chép nội dung Markdown'); },
          function(){ window.open(mdUrl, '_blank', 'noopener,noreferrer'); }
        );
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        fetch(mdUrl).then(function(r){ return r.text(); }).then(function(t){ return navigator.clipboard.writeText(t); }).then(
          function(){ announceCopy(btn, 'Đã sao chép Markdown', 'Đã sao chép nội dung Markdown'); },
          function(){ window.open(mdUrl, '_blank', 'noopener,noreferrer'); }
        );
      } else {
        window.open(mdUrl, '_blank', 'noopener,noreferrer');
      }
    });
  });
})();
`;

// Thông tin công ty: theo giấy chứng nhận đăng ký doanh nghiệp và kênh liên hệ công khai trên fanpage.
// Không đưa số giấy tờ, ngày sinh, địa chỉ thường trú của chủ sở hữu lên website.
const COMPANY = {
  legalName: 'Công ty TNHH Tư vấn Thiết kế Giám sát & Xây dựng Không Gian Xanh',
  taxCode: '4201976007',
  registeredOn: '31/03/2023',
  issuingAuthority: 'Phòng Đăng ký kinh doanh — Sở Kế hoạch và Đầu tư tỉnh Khánh Hòa',
  registeredAddress: '147 Hương Lộ Ngọc Hiệp, phường Ngọc Hiệp, thành phố Nha Trang, tỉnh Khánh Hòa',
  officeAddress: 'Lô 26, ô 9b, KTĐC Đất Lành, phường Nam Nha Trang, Khánh Hòa',
  phone: '0937 177 792',
  zaloUrl: 'https://zalo.me/0937177792',
  email: 'khonggianxanh7879@gmail.com'
} as const;

const ICON_MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><rect x="3" y="5" width="18" height="14"/><path d="M3 7l9 6 9-6"/></svg>';

const DEFAULT_MENU_GROUPS: { title: string; slug: string; href?: string; children: { title: string; slug: string; href?: string }[] }[] = [
  { title: 'Trang chủ', slug: 'trang-chu', href: '/', children: [] },
  { title: 'Giới thiệu', slug: 'gioi-thieu', href: '/gioi-thieu', children: [] },
  { title: 'Dịch vụ', slug: 'dich-vu', href: '/dich-vu', children: [] },
  {
    title: 'Công trình',
    slug: 'cong-trinh',
    children: [
      { title: 'Tất cả công trình', slug: 'tat-ca', href: '/?xem=tat-ca#cong-trinh' },
      { title: 'Thiết kế kiến trúc', slug: 'du-an-thiet-ke-kien-truc', href: '/?service=thiet-ke-kien-truc#cong-trinh' },
      { title: 'Thiết kế nội thất', slug: 'du-an-thiet-ke-noi-that', href: '/?service=thiet-ke-noi-that#cong-trinh' },
      { title: 'Thi công & hoàn thiện', slug: 'du-an-thi-cong', href: '/?service=thi-cong#cong-trinh' }
    ]
  },
  { title: 'Liên hệ', slug: 'lien-he', href: '/lien-he', children: [] }
];

function menuHref(item: { slug: string; targetUrl?: string | null; href?: string }): string {
  if (item.targetUrl) {
    if (item.targetUrl.startsWith('/')) return item.targetUrl;
    const safe = safeHref(item.targetUrl);
    if (safe) return safe;
  }
  if (item.href) return item.href;
  return `/chuyen-muc/${encodeURIComponent(item.slug)}`;
}

function renderMarkdownArticle(raw: string): string {
  const inline = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const lines = String(raw ?? '').split(/\r?\n/);
  const parts: string[] = [];
  let listTag: 'ul' | 'ol' | null = null;
  const closeList = () => {
    if (listTag) { parts.push(`</${listTag}>`); listTag = null; }
  };
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      closeList();
      continue;
    }
    if (t.startsWith('- ') || t.startsWith('• ')) {
      if (listTag !== 'ul') { closeList(); parts.push('<ul class="essay-list">'); listTag = 'ul'; }
      parts.push(`<li>${inline(t.slice(2).trim())}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(t)) {
      if (listTag !== 'ol') { closeList(); parts.push('<ol class="essay-list">'); listTag = 'ol'; }
      parts.push(`<li>${inline(t.replace(/^\d+\.\s+/, '').trim())}</li>`);
      continue;
    }
    closeList();
    if (t.startsWith('### ')) parts.push(`<h3 class="essay-h3">${inline(t.slice(4).trim())}</h3>`);
    else if (t.startsWith('## ')) parts.push(`<h2 class="essay-h2">${inline(t.slice(3).trim())}</h2>`);
    else parts.push(`<p class="essay-p">${inline(t)}</p>`);
  }
  closeList();
  return parts.join('');
}

const FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#236130"/><path fill="#fff" d="M5 26V14l4-2v14zM11 26V8l5-3v21zM18 26V10l4 2v14zM24 26V15l3 2v9z"/></svg>')}`;

function renderShell(params: {
  title: string;
  description: string;
  canonicalPath: string;
  origin: string;
  activePath: string;
  body: string;
  nonce: string;
  menus?: SiteMenuGroupDto[];
  image?: PublicMediaDto | undefined;
  ogType?: 'website' | 'article';
  noindex?: boolean;
  jsonLd?: Record<string, unknown>[];
}): string {
  // Chuyên mục do quản trị viên đăng được thêm vào menu chính, ngay trước Liên hệ; trùng slug thì thay mục mặc định.
  const custom = (params.menus ?? []).map(g => ({
    title: g.title,
    slug: g.slug,
    targetUrl: g.targetUrl,
    children: g.children.map(ch => ({ title: ch.title, slug: ch.slug, targetUrl: ch.targetUrl }))
  }));
  const extra = custom.filter(g => !DEFAULT_MENU_GROUPS.some(d => d.slug === g.slug));
  const groups = DEFAULT_MENU_GROUPS.flatMap(d => {
    const item = custom.find(g => g.slug === d.slug) ?? d;
    return d.slug === 'lien-he' ? [...extra, item] : [item];
  });

  const navHtml = groups
    .map((group, idx) => {
      if (group.children.length === 0) {
        const href = menuHref(group);
        const active = href === params.activePath ? ' aria-current="page"' : '';
        return `<a class="nav-link" href="${esc(href)}"${active}>${esc(group.title)}</a>`;
      }
      const subId = `desktop-submenu-${idx}`;
      const childActive = group.children.some(ch => menuHref(ch) === params.activePath)
        || (group.slug === 'cong-trinh' && params.activePath.startsWith('/du-an/'));
      const subLinks = group.children
        .map(ch => {
          const href = menuHref(ch);
          const active = href === params.activePath ? ' aria-current="page"' : '';
          return `<a href="${esc(href)}"${active}>${esc(ch.title)}</a>`;
        })
        .join('');
      return `<div class="nav-group">
        <button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-haspopup="true" aria-controls="${subId}"${childActive ? ' aria-current="true"' : ''}>${esc(group.title)}<span class="nav-chevron" aria-hidden="true"></span></button>
        <div id="${subId}" class="nav-dropdown" hidden>${subLinks}</div>
      </div>`;
    })
    .join('');

  const mobileNavHtml = groups
    .map(group => {
      if (group.children.length === 0) {
        const href = menuHref(group);
        const active = href === params.activePath ? ' aria-current="page"' : '';
        return `<a href="${esc(href)}"${active}>${esc(group.title)}</a>`;
      }
      const subLinks = group.children
        .map(ch => {
          const href = menuHref(ch);
          const active = href === params.activePath ? ' aria-current="page"' : '';
          return `<a href="${esc(href)}"${active}>${esc(ch.title)}</a>`;
        })
        .join('');
      return `<div class="mobile-group"><span class="mobile-group-title">${esc(group.title)}</span><div class="mobile-sub-links">${subLinks}</div></div>`;
    })
    .join('');

  const canonicalUrl = `${params.origin}${params.canonicalPath}`;
  const mdUrl = params.canonicalPath === '/' ? `${params.origin}/index.md` : `${params.origin}${params.canonicalPath}.md`;
  const shareImage = preferredVariant(params.image);
  const logoObject = {
    '@type': 'ImageObject',
    url: `${params.origin}/logo.svg`,
    width: 736,
    height: 320
  };
  const siteLd: Record<string, unknown>[] = params.noindex ? [] : [
    {
      '@context': 'https://schema.org',
      '@type': 'HomeAndConstructionBusiness',
      '@id': `${params.origin}/#organization`,
      name: 'Không Gian Xanh',
      legalName: COMPANY.legalName,
      taxID: COMPANY.taxCode,
      foundingDate: '2023-03-31',
      url: params.origin,
      logo: logoObject,
      telephone: '+84937177792',
      email: COMPANY.email,
      areaServed: [
        { '@type': 'City', name: 'Nha Trang' },
        { '@type': 'AdministrativeArea', name: 'Khánh Hòa' }
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+84937177792',
        contactType: 'customer service',
        availableLanguage: ['vi']
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Dịch vụ thiết kế và thi công nhà ở',
        itemListElement: Object.values(SERVICE_LABELS).map(name => ({
          '@type': 'Offer',
          itemOffered: { '@type': 'Service', name }
        }))
      },
      address: {
        '@type': 'PostalAddress',
        streetAddress: COMPANY.officeAddress,
        addressLocality: 'Nha Trang',
        addressRegion: 'Khánh Hòa',
        addressCountry: 'VN'
      },
      sameAs: [COMPANY.zaloUrl]
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Không Gian Xanh',
      url: params.origin
    },
    ...(params.jsonLd ?? [])
  ];
  const jsonLdHtml = siteLd.map(item =>
    `\n  <script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`
  ).join('');
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#FFFFFF" />
  <title>${esc(params.title)}</title>
  <meta name="description" content="${esc(params.description)}" />${params.noindex ? `
  <meta name="robots" content="noindex, nofollow" />` : `
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <link rel="alternate" type="text/markdown" href="${esc(mdUrl)}" />
  <link rel="alternate" type="text/plain" title="LLMs Index" href="${esc(params.origin)}/llms.txt" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />`}
  <meta property="og:type" content="${params.ogType ?? 'website'}" />
  <meta property="og:title" content="${esc(params.title)}" />
  <meta property="og:description" content="${esc(params.description)}" />
  <meta property="og:site_name" content="Không Gian Xanh" />
  <meta property="og:locale" content="vi_VN" />${shareImage ? `
  <meta property="og:image" content="${esc(new URL(shareImage.url, params.origin).href)}" />
  <meta property="og:image:width" content="${shareImage.width}" />
  <meta property="og:image:height" content="${shareImage.height}" />
  <meta property="og:image:alt" content="${esc(params.image?.alt || params.title)}" />` : ''}
  <meta name="twitter:card" content="${shareImage ? 'summary_large_image' : 'summary'}" />
  <meta name="twitter:title" content="${esc(params.title)}" />
  <meta name="twitter:description" content="${esc(params.description)}" />${jsonLdHtml}
  <link rel="icon" href="${FAVICON}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap" />
  <style>${SHARED_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main-content">Bỏ qua điều hướng</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand-logo" href="/" aria-label="Không Gian Xanh — Trang chủ">
        ${brandLogoSvg('light')}
      </a>
      <nav class="desktop-nav" aria-label="Điều hướng chính">${navHtml}</nav>
      <div class="header-actions">
        <a class="btn-primary header-cta-btn" href="/lien-he">Đặt lịch tư vấn</a>
        <button type="button" id="kgxMobileBtn" class="mobile-menu-btn" aria-expanded="false" aria-controls="kgxMobileDrawer" aria-label="Mở menu điều hướng">Menu</button>
      </div>
    </div>
    <nav id="kgxMobileDrawer" class="mobile-drawer" aria-label="Điều hướng di động">
      <div class="mobile-drawer-links">${mobileNavHtml}</div>
    </nav>
  </header>
  <main id="main-content" tabindex="-1">${params.body}</main>
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-logo">${brandLogoSvg('dark')}</div>
          <p class="footer-desc">Đặt mục tiêu kiến tạo những không gian sống hài hòa với khí hậu ven biển, <strong>Không Gian Xanh</strong> đồng hành cùng gia chủ tại Nha Trang, Khánh Hòa từ bản vẽ thiết kế đến thi công hoàn thiện.</p>
          <p class="footer-legal-name">${esc(COMPANY.legalName)}</p>
          <ul class="footer-meta-links">
            <li>${ICON_MAIL}<a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></li>
          </ul>
          <div class="footer-legal-lines">
            <p><strong>Mã số thuế:</strong> <span class="tabular-nums">${esc(COMPANY.taxCode)}</span></p>
            <p><strong>Nơi cấp:</strong> ${esc(COMPANY.issuingAuthority)}</p>
          </div>
        </div>
        <div>
          <span class="footer-col-title">Không Gian Xanh</span>
          <ul class="footer-links">
            <li><a href="/">Trang chủ</a></li>
            <li><a href="/dich-vu">Dịch vụ thiết kế &amp; thi công</a></li>
            <li><a href="/gioi-thieu">Giới thiệu công ty</a></li>
            <li><a href="/lien-he">Liên hệ đặt lịch tư vấn</a></li>
          </ul>
        </div>
        <div>
          <span class="footer-col-title">Thông tin liên hệ</span>
          <ul class="footer-links">
            <li><a class="tabular-nums" href="tel:${COMPANY.phone.replace(/\s+/g, '')}">${esc(COMPANY.phone)}</a></li>
            <li><a href="${COMPANY.zaloUrl}" target="_blank" rel="noopener noreferrer">Nhắn qua Zalo</a></li>
            <li><a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></li>
            <li>${esc(COMPANY.officeAddress)}</li>
          </ul>
        </div>
        <div>
          <span class="footer-col-title">Công trình</span>
          <ul class="footer-links">
            <li><a href="/?xem=tat-ca#cong-trinh">Tất cả công trình</a></li>
            <li><a href="/?service=thi-cong#cong-trinh">Thi công &amp; hoàn thiện</a></li>
            <li><a href="/?service=thiet-ke-kien-truc#cong-trinh">Thiết kế kiến trúc</a></li>
            <li><a href="/?service=thiet-ke-noi-that#cong-trinh">Thiết kế nội thất</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2023–2026 KHÔNG GIAN XANH (KGX).</span>
        <span>NHA TRANG • KHÁNH HÒA</span>
      </div>
    </div>
  </footer>
  <script nonce="${esc(params.nonce)}">${CLIENT_ENHANCEMENT_JS}</script>
</body>
</html>`;
}

function sectionMap(sections: { key: string; content: unknown }[]): Record<string, Record<string, unknown>> {
  const map: Record<string, Record<string, unknown>> = {};
  for (const s of sections) {
    if (s.content && typeof s.content === 'object') {
      map[s.key] = s.content as Record<string, unknown>;
    }
  }
  return map;
}

function renderProjectCard(
  p: ProjectCardDto,
  index: number,
  eager = false,
  headingTag: 'h2' | 'h3' = 'h3'
): string {
  const servicesText = p.services.map(s => SERVICE_LABELS[s] ?? s).join(' · ');
  const href = `/du-an/${esc(p.slug)}`;
  const pattern = ['span-7', 'span-5', 'span-5', 'span-7'];
  const spanCls = pattern[index % pattern.length]!;
  const sizes = spanCls === 'span-7' ? '100vw' : '(max-width: 960px) 100vw, 50vw';
  const imgHtml = mediaImg(p.cover, eager, '', sizes) || placeholderPlate(p.title);
  return `<article class="project-card ${spanCls}">
    <a href="${href}" tabindex="-1" aria-hidden="true">
      <div class="project-card-media">
        ${imgHtml}
        <span class="project-status-badge">${esc(p.category.label)}</span>
      </div>
    </a>
    <div class="project-card-body">
      <div class="project-meta-line">
        <span>${esc(servicesText || p.category.label)}</span>
      </div>
      <${headingTag} class="project-card-title"><a href="${href}">${esc(p.title)}</a></${headingTag}>
      <p class="project-card-summary">${esc(p.summary)}</p>
      <a class="project-detail-trigger" href="${href}" aria-label="Xem công trình ${esc(p.title)}">Xem công trình &rarr;</a>
    </div>
  </article>`;
}

function renderContactSection(contact: Record<string, unknown>, isSubpage: boolean, selectedService?: string): string {
  const title = String(contact.title ?? 'Trao đổi về ngôi nhà bạn sắp xây');
  const desc = String(
    contact.description ??
      'Gọi điện, gửi email hoặc để lại thông tin về khu đất và nhu cầu của gia đình. Không Gian Xanh sẽ liên hệ để trao đổi về thiết kế, thi công và ngân sách dự kiến.'
  );
  const hotline = String(contact.hotline || COMPANY.phone);
  const email = String(contact.email || COMPANY.email);
  const zaloSafe = safeHref(contact.zaloUrl || COMPANY.zaloUrl, true);
  const rawOffices = Array.isArray(contact.offices)
    ? (contact.offices as { name?: string; address?: string; phone?: string; mapUrl?: string | null }[])
    : [];
  const offices = rawOffices.length > 0
    ? rawOffices
    : [
        { name: 'Văn phòng Nha Trang', address: COMPANY.officeAddress, phone: '', mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(COMPANY.officeAddress)}` }
      ];

  const officesHtml = offices
    .map(o => {
      const mapSafe = safeHref(o.mapUrl);
      const officeName = String(o.name ?? 'Văn phòng');
      return `<div class="office-item">
        <span class="office-region">${esc(officeName)}</span>
        <p class="office-addr">${esc(o.address ?? '')}</p>
        ${(o.phone || mapSafe) ? `<div class="office-actions">
          ${o.phone ? `<span class="tabular-nums">${esc(o.phone)}</span>` : ''}
          ${mapSafe ? `<a class="office-map-link" href="${esc(mapSafe)}" target="_blank" rel="noopener noreferrer" aria-label="Xem bản đồ ${esc(officeName)}">Xem bản đồ &rarr;</a>` : ''}
        </div>` : ''}
      </div>`;
    })
    .join('');

  const headingHtml = isSubpage
    ? `<h1 class="monograph-title">${esc(title)}</h1>`
    : `<h2 class="section-heading">${esc(title)}</h2>`;

  return `<section id="lien-he" class="${isSubpage ? 'subpage-body' : 'section-block'}">
    <div class="container">
      <div class="contact-split">
        <div>
          <span class="section-eyebrow">Liên hệ &amp; đặt lịch tư vấn</span>
          ${headingHtml}
          <p class="section-lead">${esc(desc)}</p>
          <div class="offices-ledger">${officesHtml}</div>
          <div class="direct-channels-ledger">
            <div class="channel-row"><span>Điện thoại</span><a class="channel-hotline tabular-nums" href="tel:${esc(hotline.replace(/\s+/g, ''))}">${esc(hotline)}</a></div>
            <div class="channel-row"><span>Email</span><a href="mailto:${esc(email)}">${esc(email)}</a></div>
            ${zaloSafe ? `<div class="channel-row"><span>Zalo</span><a class="channel-hotline" href="${esc(zaloSafe)}" target="_blank" rel="noopener noreferrer">Nhắn qua Zalo &rarr;</a></div>` : ''}
          </div>
        </div>
        <div class="form-box">
          <div class="form-sheet-header">
            <div>
              <span class="form-sheet-code">Trao đổi phương án xây nhà</span>
              <${isSubpage ? 'h2' : 'h3'} class="form-box-title">Để lại thông tin khu đất &amp; nhu cầu</${isSubpage ? 'h2' : 'h3'}>
            </div>
            <span class="form-sla-tag">Tư vấn miễn phí</span>
          </div>
          <p class="form-helper-note">Đội ngũ Không Gian Xanh sẽ gọi hoặc nhắn Zalo trao đổi phương án phù hợp — hoàn toàn miễn phí, không ràng buộc.</p>
          <form id="kgxLeadForm" data-hotline="${esc(hotline)}" novalidate>
            <div class="form-grid-2">
              <div class="field-group">
                <label class="field-label" for="kgxName">Họ và tên *</label>
                <input class="field-input" id="kgxName" name="name" required aria-required="true" autocomplete="name" maxlength="120" placeholder="Ví dụ: Nguyễn Văn An" />
              </div>
              <div class="field-group">
                <label class="field-label" for="kgxPhone">Số điện thoại liên hệ *</label>
                <input class="field-input tabular-nums" id="kgxPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required aria-required="true" maxlength="32" placeholder="Ví dụ: 0901 234 567" />
              </div>
            </div>
            <div class="form-grid-2">
              <div class="field-group">
                <label class="field-label" for="kgxEmail">Địa chỉ Email</label>
                <input class="field-input" id="kgxEmail" name="email" type="email" autocomplete="email" maxlength="254" placeholder="Không bắt buộc (để gửi bản vẽ)" />
              </div>
              <div class="field-group">
                <label class="field-label" for="kgxRegion">Khu vực công trình</label>
                <input class="field-input" id="kgxRegion" name="region" maxlength="200" placeholder="Nha Trang, Cam Lâm, Diên Khánh..." />
              </div>
            </div>
            <div class="field-group">
              <label class="field-label" for="kgxService">Dịch vụ quan tâm</label>
              <select class="field-select" id="kgxService" name="interestedService">
                <option value="">Chọn phạm vi tư vấn</option>
                <option value="thiet-ke-kien-truc"${selectedService === 'thiet-ke-kien-truc' ? ' selected' : ''}>Thiết kế kiến trúc</option>
                <option value="thiet-ke-noi-that"${selectedService === 'thiet-ke-noi-that' ? ' selected' : ''}>Thiết kế nội thất</option>
                <option value="thi-cong"${selectedService === 'thi-cong' ? ' selected' : ''}>Thi công trọn gói</option>
              </select>
            </div>
            <div class="field-group">
              <label class="field-label" for="kgxMessage">Mô tả khu đất &amp; nhu cầu không gian</label>
              <textarea class="field-textarea" id="kgxMessage" name="message" rows="3" maxlength="4000" placeholder="Chia sẻ sơ bộ diện tích, số tầng, phong cách hoặc thời điểm dự kiến triển khai..."></textarea>
            </div>
            <div class="sr-only" aria-hidden="true">
              <label for="kgxWebsite">Website</label>
              <input id="kgxWebsite" name="website" tabindex="-1" autocomplete="off" />
            </div>
            <div class="form-submit-row">
              <p class="form-privacy-note">${esc(contact.privacyNotice ?? 'Thông tin của bạn chỉ dùng để Không Gian Xanh liên hệ tư vấn thiết kế và thi công, không chia sẻ cho bên thứ ba.')}</p>
              <button type="submit" class="btn-primary">Gửi yêu cầu tư vấn</button>
            </div>
          </form>
          <div id="kgxLeadBanner" class="status-banner" role="status" aria-live="polite"></div>
        </div>
      </div>
    </div>
  </section>`;
}

function renderServicesSection(services: Record<string, unknown>, isSubpage: boolean, projects: ProjectCardDto[] = []): string {
  const rawItems = Array.isArray(services.items)
    ? (services.items as { title?: string; description?: string }[])
    : [];
  const items = rawItems.length > 0
    ? rawItems
    : [
        {
          title: 'Thiết kế Kiến trúc',
          description: 'Lên mặt bằng công năng, phối cảnh 3D và hồ sơ kỹ thuật thi công phù hợp nhu cầu gia đình; tính toán đón gió, lấy sáng và giảm nắng nóng, hơi ẩm vùng biển Nha Trang.'
        },
        {
          title: 'Thiết kế Nội thất',
          description: 'Triển khai phối cảnh 3D, bảng vật liệu và kích thước đồ nội thất đồng bộ với kiến trúc, giúp không gian dễ sử dụng và thi công sát bản vẽ.'
        },
        {
          title: 'Thi công Xây dựng Trọn gói',
          description: 'Thi công từ phần móng, kết cấu khung nhà đến hoàn thiện và bàn giao. Hạng mục được nghiệm thu 3 lớp và cập nhật hình ảnh tiến độ cho gia chủ qua Zalo.'
        }
      ];

  // Ảnh công trình thật theo thứ tự ba dịch vụ mặc định; ưu tiên ảnh khác nhau cho từng dịch vụ.
  const used = new Set<string>();
  const photos = ['thiet-ke-kien-truc', 'thiet-ke-noi-that', 'thi-cong'].map((code, idx) => {
    if (idx >= items.length) return undefined;
    const matches = projects.filter(p => p.cover && (p.services as readonly string[]).includes(code));
    const pick = matches.find(p => p.services.length === 1 && !used.has(p.slug)) ?? matches.find(p => !used.has(p.slug)) ?? matches[0];
    if (pick) used.add(pick.slug);
    return pick?.cover ?? undefined;
  });
  const first = items[0]!;
  const headingHtml = isSubpage
    ? `<h1 class="monograph-title">${esc(services.title ?? 'Một đầu mối, từ bản vẽ đến ngày nhận nhà')}</h1>`
    : `<h2 class="section-heading">${esc(services.title ?? 'Một đầu mối, từ bản vẽ đến ngày nhận nhà')}</h2>`;

  const svcHeadingTag = isSubpage ? 'h2' : 'h3';
  const serviceCodes = ['thiet-ke-kien-truc', 'thiet-ke-noi-that', 'thi-cong'] as const;
  const listHtml = items
    .map((it, idx) => {
      const expanded = idx === 0;
      const t = String(it.title ?? 'Dịch vụ');
      const d = String(it.description ?? '');
      const svcCode = serviceCodes[idx];
      const ctaHref = svcCode ? `/lien-he?service=${encodeURIComponent(svcCode)}` : '/lien-he';
      return `<article class="service-item${expanded ? ' expanded' : ''}" data-svc-title="${esc(t)}" data-svc-desc="${esc(d)}">
        <${svcHeadingTag} class="service-heading"><button type="button" class="service-trigger" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="svc-panel-${idx}">
          <span class="service-name">${esc(t)}</span>
          <span class="service-icon" aria-hidden="true">${expanded ? '−' : '+'}</span>
        </button></${svcHeadingTag}>
        <div id="svc-panel-${idx}" class="service-panel">
          <p>${esc(d)}</p>
          <a class="btn-editorial-link" href="${ctaHref}">Nhận tư vấn ${esc(t).toLowerCase()} &rarr;</a>
        </div>
      </article>`;
    })
    .join('');

  return `<section class="${isSubpage ? 'subpage-body' : 'section-block section-limestone'}">
    <div class="container">
      <div class="services-layout">
        <div>
          <span class="section-eyebrow">Dịch vụ</span>
          ${headingHtml}
          <p class="section-lead">${esc(services.description ?? 'Người thiết kế và đội thi công làm việc cùng nhau từ đầu, giúp gia chủ chỉ cần trao đổi với một đơn vị trong suốt quá trình xây nhà.')}</p>
          <div class="services-sticky-card">
            ${items.map((it, idx) => `<div class="services-preview-frame" data-svc-photo="${idx}"${idx === 0 ? '' : ' hidden'}>${mediaImg(photos[idx], isSubpage && idx === 0, '', '(max-width: 1120px) 100vw, 50vw', isSubpage && idx === 0 ? 'high' : undefined) || placeholderPlate(String(it.title ?? 'Dịch vụ'))}</div>`).join('')}
            <div class="services-preview-caption">
              <span id="kgxSvcCaption" class="services-preview-code">${esc(first.title ?? 'Thiết kế Kiến trúc')}</span>
              <p id="kgxSvcSubText">${esc(first.description ?? '')}</p>
            </div>
          </div>
        </div>
        <div class="services-list">${listHtml}</div>
      </div>
    </div>
  </section>`;
}

function renderLegalStrip(): string {
  return `<section class="company-dossier" aria-labelledby="kgxCompanyDossierTitle">
    <div class="company-dossier-head">
      <h2 id="kgxCompanyDossierTitle" class="company-dossier-title">Về Không Gian Xanh</h2>
    </div>
    <p class="company-dossier-lead">Hoạt động từ năm 2023 tại Nha Trang, Khánh Hòa, <strong>Không Gian Xanh</strong> tập trung vào tư vấn thiết kế kiến trúc, nội thất, giám sát và thi công nhà ở gia đình phù hợp với khí hậu ven biển. Mỗi công trình được kiểm tra kỹ từng giai đoạn từ bản vẽ đến khi bàn giao; bạn có thể tham khảo thêm các <a href="/#cong-trinh">mẫu công trình thực tế</a> của chúng tôi trên website.</p>
    <p class="company-dossier-legal-name">${esc(COMPANY.legalName)}</p>
    <ul class="company-dossier-contacts">
      <li>${ICON_MAIL}<a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></li>
    </ul>
    <div class="company-dossier-facts">
      <p><strong>Mã số thuế:</strong> <span class="tabular-nums">${esc(COMPANY.taxCode)}</span></p>
      <p><strong>Nơi cấp:</strong> ${esc(COMPANY.issuingAuthority)}</p>
      <p><strong>Trụ sở chính:</strong> ${esc(COMPANY.registeredAddress)}</p>
      <p><strong>Văn phòng giao dịch:</strong> ${esc(COMPANY.officeAddress)}</p>
    </div>
  </section>`;
}

function renderAboutSection(about: Record<string, unknown>, isSubpage: boolean): string {
  const rawPhils = Array.isArray(about.philosophies)
    ? (about.philosophies as { title?: string; description?: string; code?: string }[])
    : [];
  const phils = rawPhils.length > 0
    ? rawPhils
    : [
        {
          code: 'Thiết kế',
          title: 'Phù hợp khí hậu ven biển',
          description: 'Nhà ở Nha Trang cần đón gió, lấy sáng nhưng vẫn hạn chế nắng gắt, hơi ẩm và muối biển. Các yếu tố này được tính đến ngay từ phương án mặt bằng.'
        },
        {
          code: 'Giám sát',
          title: 'Nghiệm thu qua ba lớp',
          description: 'Thợ, kỹ sư và giám sát trưởng lần lượt kiểm tra hạng mục trước khi chuyển bước, nhất là những phần sẽ bị che khuất như móng, thép và chống thấm.'
        },
        {
          code: 'Đồng hành',
          title: 'Gia chủ nắm được tiến độ',
          description: 'Hình ảnh và tiến độ công trình được cập nhật qua Zalo hoặc kênh liên lạc thuận tiện cho gia chủ, kể cả khi ở xa.'
        }
      ];

  const rawVoices = Array.isArray(about.testimonials)
    ? (about.testimonials as { name?: string; quote?: string; context?: string }[])
    : [];
  // Chỉ hiển thị khi có nhận xét thật do quản trị viên nhập.
  const voices = rawVoices;

  const headingHtml = isSubpage
    ? `<h1 class="monograph-title">${esc(about.title ?? 'Thiết kế và xây dựng nhà ở tại Nha Trang')}</h1>`
    : `<h2 class="section-heading">${esc(about.title ?? 'Thiết kế và xây dựng nhà ở tại Nha Trang')}</h2>`;

  return `<section class="${isSubpage ? 'subpage-body' : 'section-block'}">
    <div class="container">
      <div class="about-grid">
        <div>
          <span class="section-eyebrow">Bản sắc Không Gian Xanh</span>
          ${headingHtml}
        </div>
        <p class="about-essay">${esc(about.description ?? 'Không Gian Xanh (KGX) là công ty tư vấn thiết kế, giám sát và xây dựng tại Nha Trang, Khánh Hòa, đăng ký hoạt động từ năm 2023. Công ty tập trung vào nhà phố và nhà ở gia đình, đồng hành cùng gia chủ từ bản vẽ, thi công đến khi bàn giao.')}</p>
      </div>
      <div class="philosophy-ledger">
        ${phils.map(p => `<article class="philosophy-cell">
          <span class="pillar-box-code">${esc(p.code ?? 'Nguyên tắc thực hành')}</span>
          <${isSubpage ? 'h2' : 'h3'}>${esc(p.title ?? '')}</${isSubpage ? 'h2' : 'h3'}>
          <p>${esc(p.description ?? '')}</p>
        </article>`).join('')}
      </div>
      ${isSubpage ? renderLegalStrip() : ''}
      ${voices.length > 0 ? `<div class="voices-section">
        <div class="voices-header">
          <span>Ghi nhận từ gia chủ đã bàn giao</span>
          <span>Nghiệm thu thực tế</span>
        </div>
        <div class="voices-ledger">
          ${voices.map(v => `<blockquote class="voice-entry">
            <p class="voice-quote-text">“${esc(v.quote ?? '')}”</p>
            <footer class="voice-meta">
              <strong>${esc(v.name ?? '')}</strong>
              <span>${esc(v.context ?? '')}</span>
            </footer>
          </blockquote>`).join('')}
        </div>
      </div>` : ''}
    </div>
  </section>`;
}

function renderFactorySection(factory: Record<string, unknown>, isSubpage: boolean, lightSurface = false): string {
  const rawSpecs = Array.isArray(factory.specifications)
    ? (factory.specifications as { label?: string; value?: string; description?: string }[])
    : [];
  const specs = rawSpecs.length > 0
    ? rawSpecs
    : [
        { label: 'Chuẩn bị', value: 'Khảo sát & Thiết kế', description: 'Xem khu đất, trao đổi nhu cầu, thống nhất mặt bằng và phối cảnh.' },
        { label: 'Phần thô', value: 'Móng & Khung nhà', description: 'Thi công móng, cốt thép, bê tông và tường theo bản vẽ kết cấu.' },
        { label: 'Hoàn thiện', value: 'Chống thấm & Bề mặt', description: 'Xử lý chống thấm, điện nước, ốp lát, sơn và lắp đặt thiết bị.' },
        { label: 'Bàn giao', value: 'Nghiệm thu cùng gia chủ', description: 'Kiểm tra từng hạng mục với gia chủ trước khi đưa vào sử dụng.' }
      ];

  const surfaceCls = lightSurface ? 'section-process-light' : 'section-dark';
  return `<section class="${isSubpage ? 'subpage-body' : 'section-block'} ${surfaceCls}">
    <div class="container">
      <div class="factory-header-grid">
        <div>
          <span class="section-eyebrow">Quá trình thi công</span>
          <h2 class="section-heading">${esc(factory.title ?? 'Từ khu đất trống đến ngôi nhà hoàn thiện')}</h2>
        </div>
        <p class="factory-lead">${esc(factory.description ?? 'Mỗi giai đoạn được kiểm tra trước khi chuyển sang bước tiếp theo, để sai sót được xử lý sớm thay vì phải sửa khi nhà đã hoàn thiện.')}</p>
      </div>
      <div class="materials-strip">
        ${specs.map(sp => `<div class="material-cell">
          <span class="material-cell-label">${esc(sp.label ?? '')}</span>
          <strong>${esc(sp.value ?? '')}</strong>
          ${sp.description ? `<p>${esc(sp.description)}</p>` : ''}
        </div>`).join('')}
      </div>
    </div>
  </section>`;
}

function wantsMarkdown(req: Request): boolean {
  const accept = (req.headers.get('Accept') ?? '').toLowerCase();
  return accept.includes('text/markdown') && !accept.includes('text/html');
}

function markdownResponse(markdown: string, canonicalUrl: string, varyAccept = false): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'text/markdown; charset=utf-8',
    'X-Robots-Tag': 'noindex',
    Link: `<${canonicalUrl}>; rel="canonical"`,
    'Cache-Control': 'public, max-age=300'
  };
  if (varyAccept) headers.Vary = 'Accept';
  return new Response(markdown, { status: 200, headers });
}

function companyFactsMarkdown(): string {
  return [
    `- Tên pháp lý: ${COMPANY.legalName}`,
    `- Mã số thuế: ${COMPANY.taxCode} (đăng ký lần đầu: ${COMPANY.registeredOn})`,
    `- Nơi cấp: ${COMPANY.issuingAuthority}`,
    `- Trụ sở chính: ${COMPANY.registeredAddress}`,
    `- Văn phòng giao dịch: ${COMPANY.officeAddress}`,
    `- Điện thoại: ${COMPANY.phone}`,
    `- Zalo: ${COMPANY.zaloUrl}`,
    `- Email: ${COMPANY.email}`
  ].join('\n');
}

function renderHomeMarkdown(
  origin: string,
  secs: Record<string, Record<string, unknown>>,
  projects: ProjectCardDto[],
  menus: SiteMenuGroupDto[]
): string {
  const hero = secs.hero ?? {};
  const heroTitle = String(hero.title ?? 'Thiết kế và xây nhà phù hợp với khí hậu Nha Trang');
  const heroDesc = String(hero.description ?? 'Không Gian Xanh (KGX) trực tiếp thiết kế kiến trúc, nội thất và thi công nhà ở tại Nha Trang — một đầu mối rõ ràng từ bản vẽ đầu tiên đến ngày bàn giao.');
  const lines = [
    `# ${heroTitle} — Không Gian Xanh`,
    '',
    `Canonical: ${origin}/`,
    '',
    heroDesc,
    '',
    '## Thông tin doanh nghiệp',
    companyFactsMarkdown(),
    '',
    '## Dịch vụ chính',
    '- Thiết kế kiến trúc: Lên mặt bằng công năng, phối cảnh 3D và hồ sơ kỹ thuật thi công.',
    '- Thiết kế nội thất: Phối cảnh 3D, bảng vật liệu và kích thước đồ nội thất đồng bộ kiến trúc.',
    '- Thi công xây dựng trọn gói: Từ phần móng, khung nhà đến hoàn thiện, nghiệm thu 3 lớp và cập nhật tiến độ qua Zalo.',
    ''
  ];
  if (projects.length > 0) {
    lines.push('## Công trình tiêu biểu');
    for (const p of projects.slice(0, 12)) {
      lines.push(`- [${p.title}](${origin}/du-an/${encodeURIComponent(p.slug)}): ${p.summary}`);
    }
    lines.push('');
  }
  const guides = menus.flatMap(g => [g, ...g.children]).filter(i => menuHref(i).startsWith('/chuyen-muc/'));
  if (guides.length > 0) {
    lines.push('## Cẩm nang xây nhà');
    for (const g of guides) {
      lines.push(`- [${g.title}](${origin}${menuHref(g)})${g.summary ? `: ${g.summary}` : ''}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function renderAboutMarkdown(origin: string, secs: Record<string, Record<string, unknown>>): string {
  const about = secs.about ?? {};
  const title = String(about.title ?? 'Thiết kế và xây dựng nhà ở tại Nha Trang');
  const desc = String(about.description ?? 'Không Gian Xanh (KGX) là công ty tư vấn thiết kế, giám sát và xây dựng tại Nha Trang, Khánh Hòa, đăng ký hoạt động từ năm 2023. Công ty tập trung vào nhà phố và nhà ở gia đình, đồng hành cùng gia chủ từ bản vẽ, thi công đến khi bàn giao.');
  return [
    `# Giới thiệu — Không Gian Xanh`,
    '',
    `Canonical: ${origin}/gioi-thieu`,
    '',
    `## ${title}`,
    desc,
    '',
    '## Thông tin pháp lý & liên hệ',
    companyFactsMarkdown(),
    ''
  ].join('\n');
}

function renderServicesMarkdown(origin: string, secs: Record<string, Record<string, unknown>>): string {
  const services = secs.services ?? {};
  const rawItems = Array.isArray(services.items) ? (services.items as { title?: string; description?: string }[]) : [];
  const items = rawItems.length > 0 ? rawItems : [
    { title: 'Thiết kế Kiến trúc', description: 'Lên mặt bằng công năng, phối cảnh 3D và hồ sơ kỹ thuật thi công phù hợp nhu cầu gia đình; tính toán đón gió, lấy sáng và giảm nắng nóng, hơi ẩm vùng biển Nha Trang.' },
    { title: 'Thiết kế Nội thất', description: 'Triển khai phối cảnh 3D, bảng vật liệu và kích thước đồ nội thất đồng bộ với kiến trúc, giúp không gian dễ sử dụng và thi công sát bản vẽ.' },
    { title: 'Thi công Xây dựng Trọn gói', description: 'Thi công từ phần móng, kết cấu khung nhà đến hoàn thiện và bàn giao. Hạng mục được nghiệm thu 3 lớp và cập nhật hình ảnh tiến độ cho gia chủ qua Zalo.' }
  ];
  return [
    '# Dịch vụ — Không Gian Xanh',
    '',
    `Canonical: ${origin}/dich-vu`,
    '',
    String(services.description ?? 'Dịch vụ thiết kế kiến trúc, thiết kế nội thất, giám sát và thi công xây dựng trọn gói nhà ở tại Nha Trang, Khánh Hòa của Không Gian Xanh (KGX).'),
    '',
    ...items.flatMap(it => [`## ${String(it.title ?? 'Dịch vụ')}`, String(it.description ?? ''), '']),
    '## Liên hệ tư vấn',
    companyFactsMarkdown(),
    ''
  ].join('\n');
}

function renderContactMarkdown(origin: string, secs: Record<string, Record<string, unknown>>): string {
  const contact = secs.contact ?? {};
  return [
    '# Liên hệ — Không Gian Xanh',
    '',
    `Canonical: ${origin}/lien-he`,
    '',
    String(contact.description ?? 'Gọi điện, gửi email hoặc để lại thông tin về khu đất và nhu cầu của gia đình. Không Gian Xanh sẽ liên hệ để trao đổi về thiết kế, thi công và ngân sách dự kiến.'),
    '',
    '## Kênh liên hệ trực tiếp',
    companyFactsMarkdown(),
    ''
  ].join('\n');
}

function renderProjectMarkdown(origin: string, project: NonNullable<Awaited<ReturnType<PublicReadService['getPublicProjectBySlug']>>>): string {
  const projectPath = `/du-an/${encodeURIComponent(project.slug)}`;
  const blocks = (project.body as { blocks?: { type?: string; text?: string }[] } | undefined)?.blocks ?? [];
  const bodyLines = blocks
    .map(b => {
      const t = String(b.text ?? '').trim();
      if (!t) return '';
      if (b.type === 'heading2') return `## ${t}`;
      if (b.type === 'heading3') return `### ${t}`;
      if (b.type === 'bullet') return `- ${t}`;
      return t;
    })
    .filter(Boolean);
  const servicesText = project.services.map(s => SERVICE_LABELS[s] ?? s).join(', ');
  const specs = [
    ['Loại hình', project.category.label],
    ['Địa điểm', project.location],
    ['Diện tích', project.areaM2 ? `${project.areaM2} m²` : null],
    ['Phạm vi', servicesText],
    ['Tình trạng', project.conditionLabel],
    ['Năm hoàn thành', project.completionYear]
  ].filter(([, v]) => Boolean(v));
  return [
    `# ${project.title}`,
    '',
    `Canonical: ${origin}${projectPath}`,
    '',
    project.summary,
    '',
    ...(specs.length > 0 ? ['## Thông số công trình', ...specs.map(([k, v]) => `- ${k}: ${String(v)}`), ''] : []),
    ...(project.climateConcept ? ['## Giải pháp khí hậu', project.climateConcept, ''] : []),
    ...(bodyLines.length > 0 ? ['## Chi tiết hồ sơ', ...bodyLines, ''] : []),
    '## Tư vấn phương án tương tự',
    `- Điện thoại: ${COMPANY.phone} | Zalo: ${COMPANY.zaloUrl}`,
    ''
  ].join('\n');
}

function renderMenuArticleMarkdown(origin: string, detail: NonNullable<Awaited<ReturnType<MenuService['getBySlug']>>>): string {
  const { item, parent, siblings } = detail;
  const articlePath = `/chuyen-muc/${encodeURIComponent(item.slug)}`;
  const isIndex = !parent && !item.articleBody.trim() && siblings.length > 0;
  const lines = [
    `# ${item.title}`,
    '',
    `Canonical: ${origin}${articlePath}`,
    ...(item.updatedAt > 946684800000 ? [`Last-Modified: ${new Date(item.updatedAt).toISOString().slice(0, 10)}`] : []),
    '',
    ...(item.summary ? [item.summary, ''] : [])
  ];
  if (isIndex) {
    lines.push('## Bài viết trong chuyên mục');
    for (const s of siblings) {
      lines.push(`- [${s.title}](${origin}${menuHref(s)})${s.summary ? `: ${s.summary}` : ''}`);
    }
    lines.push('');
  } else if (item.articleBody.trim()) {
    lines.push(item.articleBody.trim(), '');
  }
  return lines.join('\n');
}

function serviceCatalogJsonLd(origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Dịch vụ thiết kế và thi công Không Gian Xanh',
    itemListElement: Object.values(SERVICE_LABELS).map((name, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Service',
        name,
        provider: { '@id': `${origin}/#organization` },
        areaServed: [
          { '@type': 'City', name: 'Nha Trang' },
          { '@type': 'AdministrativeArea', name: 'Khánh Hòa' }
        ]
      }
    }))
  };
}

export function createSsrHandlers(service: PublicReadService, menuService?: MenuService): Record<SsrRoute, OperationHandler> {
  const loadMenus = async () => (menuService ? menuService.listTree(false).catch(() => []) : []);
  return {
    '/': async c => {
      const nonce = generateCspNonce();
      const url = new URL(c.req.url);
      const category = url.searchParams.get('category') || undefined;
      const serviceFilter = url.searchParams.get('service') || undefined;
      const showAll = url.searchParams.get('xem') === 'tat-ca';
      const [hp, cats, list, all, menus] = await Promise.all([
        service.getHomepage(),
        service.listCategories(),
        service.listPublicProjects({ limit: showAll ? 100 : 12, ...(category ? { category } : {}), ...(serviceFilter ? { service: serviceFilter } : {}) }),
        service.listPublicProjects({ limit: 100 }),
        loadMenus()
      ]);
      const secs = sectionMap(hp.sections);
      const hero = secs.hero ?? {};
      const services = secs.services ?? {};
      const about = secs.about ?? {};
      const factory = secs.factory ?? {};
      const contact = secs.contact ?? {};

      const heroProjects = hp.featuredProjects.length > 0 ? hp.featuredProjects.slice(0, 4) : all.items.slice(0, 4);
      const rawPillars = Array.isArray(hero.pillars)
        ? (hero.pillars as { label?: string; value?: string; sub?: string }[])
        : [];
      const pillars = rawPillars.length > 0
        ? rawPillars.slice(0, 3)
        : [
            { label: 'Khu vực', value: 'Nha Trang', sub: 'Khánh Hòa' },
            { label: 'Phạm vi', value: 'Trọn gói', sub: 'Thiết kế, giám sát, thi công' },
            { label: 'Nghiệm thu', value: '3 lớp', sub: 'Thợ, kỹ sư, giám sát trưởng' }
          ];

      const heroMediaHtml = heroProjects.length > 0
        ? heroProjects.map((p, idx) =>
            `<div class="hero-slide-panel" data-hero-slide-panel="${idx}"${idx === 0 ? '' : ' hidden'}>${mediaImg(p.cover, idx === 0, '', '100vw', idx === 0 ? 'high' : undefined) || placeholderPlate(p.title)}</div>`
          ).join('')
        : placeholderPlate('Không Gian Xanh — Hồ sơ công trình tiêu biểu');

      const heroCaptionHtml = heroProjects.length > 0
        ? heroProjects.map((p, idx) => {
            const svcs = p.services.map(s => SERVICE_LABELS[s] ?? s).join(' · ');
            return `<div class="hero-caption-text" data-hero-caption-panel="${idx}"${idx === 0 ? '' : ' hidden'}>
              <div class="hero-caption-meta">
                <span class="hero-caption-code">${esc(p.category.label)}</span>${svcs ? `
                <span aria-hidden="true">—</span>
                <span>${esc(svcs)}</span>` : ''}
              </div>
              <a class="hero-caption-title" href="/du-an/${esc(p.slug)}">${esc(p.title)}</a>
            </div>`;
          }).join('')
        : `<div class="hero-caption-text">
            <div class="hero-caption-meta"><span class="hero-caption-code">KHÔNG GIAN XANH</span><span aria-hidden="true">—</span><span>HỒ SƠ CÔNG TRÌNH</span></div>
            <a class="hero-caption-title" href="/#cong-trinh">Khám phá tuyển tập công trình thiết kế &amp; thi công</a>
          </div>`;

      const switcherHtml = heroProjects.length > 1
        ? `<div class="slide-switcher" role="group" aria-label="Chuyển ảnh công trình tiêu biểu">
            ${heroProjects.map((p, idx) =>
              `<button type="button" class="slide-idx-btn tabular-nums" data-hero-slide-btn="${idx}" aria-pressed="${idx === 0 ? 'true' : 'false'}" aria-label="Xem công trình ${idx + 1}: ${esc(p.title)}">${idx + 1}</button>`
            ).join('')}
          </div>`
        : '';

      const filterChips = [
        `<a class="filter-chip" href="/#cong-trinh"${!category && !serviceFilter ? ' aria-current="true"' : ''}>Tất cả</a>`,
        ...cats.items.filter(cat => all.nextCursor || cat.code === category || all.items.some(p => p.category.code === cat.code)).map(cat =>
          `<a class="filter-chip" href="/?category=${encodeURIComponent(cat.code)}#cong-trinh"${category === cat.code ? ' aria-current="true"' : ''}>${esc(cat.label)}</a>`
        )
      ].join('');

      const cardsHtml = list.items.length > 0
        ? `<div class="projects-grid">${list.items.map((p, idx) => renderProjectCard(p, idx, false, 'h3')).join('')}</div>`
        : `<div class="empty-state"><p>Chưa có hồ sơ công trình nào đăng trong mục này. Bạn có thể xem toàn bộ công trình hoặc nhắn Zalo để nhận thêm mẫu phù hợp khu đất.</p><div style="display:flex;flex-wrap:wrap;gap:12px;"><a class="btn-secondary" href="/#cong-trinh">Xem tất cả công trình</a><a class="btn-editorial-link" href="${COMPANY.zaloUrl}" target="_blank" rel="noopener noreferrer">Nhắn qua Zalo &rarr;</a></div></div>`;

      const allParams = new URLSearchParams({ ...(category ? { category } : {}), ...(serviceFilter ? { service: serviceFilter } : {}), xem: 'tat-ca' });
      const showAllHtml = list.nextCursor && !showAll
        ? `<div class="show-all-row"><a class="btn-secondary" href="/?${esc(allParams.toString())}#cong-trinh">Xem tất cả công trình</a></div>`
        : '';
      const serviceLabel = serviceFilter ? (SERVICE_LABELS as Record<string, string>)[serviceFilter] : undefined;
      const listHeading = serviceLabel ? `Công trình: ${serviceLabel}` : 'Công trình thiết kế & thi công';

      const heroTitle = String(hero.title ?? 'Thiết kế và xây nhà phù hợp với khí hậu Nha Trang');
      const heroDesc = String(hero.description ?? 'Không Gian Xanh (KGX) trực tiếp thiết kế kiến trúc, nội thất và thi công nhà ở tại Nha Trang — một đầu mối rõ ràng từ bản vẽ đầu tiên đến ngày bàn giao.');

      if (wantsMarkdown(c.req.raw)) {
        return markdownResponse(renderHomeMarkdown(url.origin, secs, all.items, menus), `${url.origin}/`, true);
      }

      const body = `
        <section class="hero-section">
          <div class="hero-grid">
            <div class="hero-manifesto">
              <div>
                <div class="eyebrow-row">
                  <span>Thiết kế &amp; Xây dựng nhà ở</span>
                  <span>Nha Trang • Khánh Hòa</span>
                </div>
                <h1 class="hero-title">${esc(heroTitle)}</h1>
                <p class="hero-lead">${esc(heroDesc)}</p>
                <div class="hero-cta-group">
                  <a class="btn-primary" href="/#cong-trinh">Khám phá công trình &rarr;</a>
                  <a class="btn-editorial-link" href="/lien-he">Đặt lịch trao đổi miễn phí &rarr;</a>
                </div>
              </div>
              <div class="hero-pillars" aria-label="Năng lực cốt lõi Không Gian Xanh">
                ${pillars.map(pl => `<div class="hero-pillar-item">
                  <span class="pillar-label">${esc(pl.label ?? '')}</span>
                  <span class="pillar-val tabular-nums">${esc(pl.value ?? '')}</span>
                  ${pl.sub ? `<span class="pillar-sub">${esc(pl.sub)}</span>` : ''}
                </div>`).join('')}
              </div>
            </div>
            <div class="hero-plate-col">
              <div class="hero-img-frame">${heroMediaHtml}</div>
              <div class="hero-caption-bar">
                <div class="hero-caption-live" aria-live="polite" aria-atomic="true">${heroCaptionHtml}</div>
                ${switcherHtml}
              </div>
            </div>
          </div>
        </section>
        <section id="cong-trinh" class="section-block">
          <div class="container">
            <div class="portfolio-toolbar">
              <div>
                <span class="section-eyebrow">Công trình</span>
                <h2 class="section-heading">${esc(listHeading)}</h2>
              </div>
              <div class="filter-bar" role="navigation" aria-label="Lọc công trình theo danh mục">${filterChips}</div>
            </div>
            ${cardsHtml}
            ${showAllHtml}
          </div>
        </section>
        ${renderServicesSection(services, false, all.items)}
        ${renderAboutSection(about, false)}
        ${renderFactorySection(factory, false)}
        ${renderContactSection(contact, false, url.searchParams.get('service') ?? undefined)}`;

      const rawHomeTitle = String(hero.title ?? 'Không Gian Xanh — Kiến trúc, Xây dựng & Nội thất');
      const homeTitle = /không gian xanh/i.test(rawHomeTitle) ? rawHomeTitle : `${rawHomeTitle} — Không Gian Xanh`;
      c.header('Content-Security-Policy', buildSsrCsp(nonce));
      c.header('Vary', 'Accept');
      return c.html(renderShell({
        title: homeTitle,
        description: heroDesc,
        canonicalPath: '/',
        image: heroProjects[0]?.cover ?? undefined,
        origin: url.origin,
        activePath: '/',
        body,
        nonce,
        menus
      }), 200);
    },

    '/gioi-thieu': async c => {
      const nonce = generateCspNonce();
      const url = new URL(c.req.url);
      const [hp, menus, list] = await Promise.all([
        service.getHomepage(),
        loadMenus(),
        service.listPublicProjects({ limit: 1 }).catch(() => ({ items: [] as ProjectCardDto[], nextCursor: null }))
      ]);
      const secs = sectionMap(hp.sections);
      const about = secs.about ?? {};
      const factory = secs.factory ?? {};
      const aboutDesc = String(about.description ?? 'Không Gian Xanh (KGX): công ty tư vấn thiết kế, giám sát và xây dựng nhà ở tại Nha Trang, Khánh Hòa.');
      if (wantsMarkdown(c.req.raw)) {
        return markdownResponse(renderAboutMarkdown(url.origin, secs), `${url.origin}/gioi-thieu`, true);
      }
      const body = `${renderAboutSection(about, true)}${renderFactorySection(factory, true, true)}`;
      c.header('Content-Security-Policy', buildSsrCsp(nonce));
      c.header('Vary', 'Accept');
      return c.html(renderShell({
        title: 'Giới thiệu — Không Gian Xanh',
        description: aboutDesc,
        canonicalPath: '/gioi-thieu',
        image: list.items[0]?.cover ?? undefined,
        origin: url.origin,
        activePath: '/gioi-thieu',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${url.origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Giới thiệu', item: `${url.origin}/gioi-thieu` }
            ]
          },
          {
            '@context': 'https://schema.org',
            '@type': 'AboutPage',
            name: 'Giới thiệu — Không Gian Xanh',
            description: aboutDesc,
            url: `${url.origin}/gioi-thieu`,
            about: { '@id': `${url.origin}/#organization` }
          }
        ],
        body,
        nonce,
        menus
      }), 200);
    },

    '/dich-vu': async c => {
      const nonce = generateCspNonce();
      const url = new URL(c.req.url);
      const [hp, menus, list] = await Promise.all([service.getHomepage(), loadMenus(), service.listPublicProjects({ limit: 100 })]);
      const secs = sectionMap(hp.sections);
      const services = secs.services ?? {};
      const svcDesc = String(services.description ?? 'Dịch vụ thiết kế kiến trúc, thiết kế nội thất, giám sát và thi công xây dựng trọn gói nhà ở tại Nha Trang, Khánh Hòa của Không Gian Xanh (KGX).');
      if (wantsMarkdown(c.req.raw)) {
        return markdownResponse(renderServicesMarkdown(url.origin, secs), `${url.origin}/dich-vu`, true);
      }
      const body = `${renderServicesSection(services, true, list.items)}${renderFactorySection(secs.factory ?? {}, true, true)}`;
      c.header('Content-Security-Policy', buildSsrCsp(nonce));
      c.header('Vary', 'Accept');
      return c.html(renderShell({
        title: 'Dịch vụ — Không Gian Xanh',
        description: svcDesc,
        canonicalPath: '/dich-vu',
        image: list.items[0]?.cover ?? undefined,
        origin: url.origin,
        activePath: '/dich-vu',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${url.origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Dịch vụ', item: `${url.origin}/dich-vu` }
            ]
          },
          serviceCatalogJsonLd(url.origin)
        ],
        body,
        nonce,
        menus
      }), 200);
    },

    '/lien-he': async c => {
      const nonce = generateCspNonce();
      const url = new URL(c.req.url);
      const [hp, menus, list] = await Promise.all([
        service.getHomepage(),
        loadMenus(),
        service.listPublicProjects({ limit: 1 }).catch(() => ({ items: [] as ProjectCardDto[], nextCursor: null }))
      ]);
      const secs = sectionMap(hp.sections);
      const contact = secs.contact ?? {};
      const contactDesc = String(contact.description ?? 'Liên hệ đặt lịch tư vấn kiến trúc cùng Không Gian Xanh.');
      if (wantsMarkdown(c.req.raw)) {
        return markdownResponse(renderContactMarkdown(url.origin, secs), `${url.origin}/lien-he`, true);
      }
      const body = renderContactSection(contact, true, url.searchParams.get('service') ?? undefined);
      c.header('Content-Security-Policy', buildSsrCsp(nonce));
      c.header('Vary', 'Accept');
      return c.html(renderShell({
        title: 'Liên hệ — Không Gian Xanh',
        description: contactDesc,
        canonicalPath: '/lien-he',
        image: list.items[0]?.cover ?? undefined,
        origin: url.origin,
        activePath: '/lien-he',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${url.origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Liên hệ', item: `${url.origin}/lien-he` }
            ]
          },
          {
            '@context': 'https://schema.org',
            '@type': 'ContactPage',
            name: 'Liên hệ — Không Gian Xanh',
            description: contactDesc,
            url: `${url.origin}/lien-he`,
            mainEntity: { '@id': `${url.origin}/#organization` }
          }
        ],
        body,
        nonce,
        menus
      }), 200);
    },

    '/du-an/:slug': async c => {
      const nonce = generateCspNonce();
      const url = new URL(c.req.url);
      const rawSlug = c.req.param('slug') ?? '';
      const isMdRoute = rawSlug.endsWith('.md');
      const slug = isMdRoute ? rawSlug.slice(0, -3) : rawSlug;
      const [project, menus] = await Promise.all([service.getPublicProjectBySlug(slug), loadMenus()]);
      if (!project) throw new AppError('NOT_FOUND');
      const projectPath = `/du-an/${encodeURIComponent(project.slug)}`;
      const projectMdPath = `${projectPath}.md`;
      if (isMdRoute || wantsMarkdown(c.req.raw)) {
        return markdownResponse(renderProjectMarkdown(url.origin, project), `${url.origin}${projectPath}`, !isMdRoute);
      }

      const blocks = (project.body as { blocks?: { type?: string; text?: string }[] } | undefined)?.blocks ?? [];
      const bodyHtml = renderBlocks(blocks);
      const cover = project.media.find(m => m.usage === 'COVER') ?? project.media[0];
      // Dự án chỉ có một ảnh dùng lại ảnh bìa làm GALLERY (điều kiện xuất bản): không hiển thị trùng.
      const gallery = project.media.filter(m =>
        m.usage === 'GALLERY' &&
        m.asset.variants.length > 0 &&
        m.asset.id !== cover?.asset.id &&
        !(cover?.asset.alt && m.asset.alt === cover.asset.alt)
      );
      const before = project.media.find(m => m.usage === 'BEFORE');
      const after = project.media.find(m => m.usage === 'AFTER');
      const servicesText = project.services.map(s => SERVICE_LABELS[s] ?? s).join(' · ');
      const specCells = ([
        ['Loại hình', project.category.label],
        ['Địa điểm', project.location],
        ['Diện tích', project.areaM2 ? `${project.areaM2} m²` : null],
        ['Phạm vi', servicesText],
        ['Tình trạng', project.conditionLabel],
        ['Năm hoàn thành', project.completionYear]
      ] as [string, unknown][]).filter(([, value]) => Boolean(value));

      const comparatorHtml = before && after
        ? `<section class="subpage-body section-dark" data-comparator="true">
            <div class="container">
              <span class="section-eyebrow">So sánh hiện trạng</span>
              <h2 class="section-heading" style="margin-bottom:28px;">Trước &amp; Sau cải tạo</h2>
              <div class="comparator-frame-wrap">
                <div class="comparator-top-caption">
                  <span>Hình ảnh đối chiếu thực tế</span>
                  <span>Kéo thanh trượt hoặc dùng phím mũi tên</span>
                </div>
                <div class="comparator-stage">
                  ${mediaImg(after.asset, false, 'comparator-after-img', '100vw')}
                  <span class="comparator-badge after">Sau: Hoàn thiện</span>
                  <div class="comparator-before-clip">${mediaImg(before.asset, false, '', '100vw')}</div>
                  <span class="comparator-badge before">Trước: Hiện trạng</span>
                  <div class="comparator-divider" aria-hidden="true"></div>
                  <button type="button" class="comparator-handle" role="slider" aria-label="Thanh trượt đối chiếu Trước và Sau" aria-valuemin="5" aria-valuemax="95" aria-valuenow="50">
                    <span class="comparator-knob" aria-hidden="true">&harr;</span>
                  </button>
                </div>
                <div class="comparator-scale-bar" aria-hidden="true">
                  <span>Hiện trạng thô</span>
                  <span>Mặt cắt đối chiếu</span>
                  <span>Bàn giao hoàn thiện</span>
                </div>
              </div>
            </div>
          </section>`
        : '';

      const materialsArr = Array.isArray(project.materials)
        ? (project.materials as unknown[]).map(m => String(m)).filter(Boolean)
        : typeof project.materials === 'string' && project.materials.trim()
          ? [project.materials.trim()]
          : [];

      const body = `
        <div class="subpage-folio-bar">
          <div class="container subpage-folio-inner">
            <a class="subpage-back-btn" href="/#cong-trinh">&larr; Quay lại Danh mục Công trình</a>
            <span class="subpage-breadcrumb">${esc(project.category.label)}</span>
          </div>
        </div>
        <section class="subpage-body">
          <div class="container">
            <div class="monograph-header">
              <div>
                <span class="section-eyebrow">${esc(project.category.label)}${servicesText ? ` · ${esc(servicesText)}` : ''}</span>
                <h1 class="monograph-title">${esc(project.title)}</h1>
              </div>
              <p class="monograph-summary-lead">${esc(project.summary)}</p>
            </div>
            <div class="monograph-spec-strip">
              ${specCells.map(([label, value]) => `<div class="monograph-spec-cell"><span class="monograph-spec-label">${esc(label)}</span><span class="monograph-spec-val tabular-nums">${esc(value)}</span></div>`).join('')}
            </div>
            <div class="monograph-hero-plate">
              ${cover ? mediaImg(cover.asset, true, '', '100vw', 'high') : placeholderPlate(project.title)}
            </div>
            ${gallery.length > 0 ? `<div class="detail-gallery-grid">${gallery.map((g, idx) => `<figure class="detail-gallery-figure"><a class="detail-gallery-item" href="${esc(largestVariantUrl(g.asset))}" target="_blank" rel="noopener" aria-label="${g.asset.alt ? `Xem ảnh đầy đủ: ${esc(g.asset.alt)}` : `Xem ảnh đầy đủ ${esc(project.title)} (${idx + 1})`}">${mediaImg(g.asset, false)}</a>${g.asset.alt ? `<figcaption>${esc(g.asset.alt)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
            <div class="monograph-essay-grid">
              <article>${bodyHtml || `<p class="essay-p">${esc(project.summary)}</p>`}</article>
              <aside class="monograph-aside-card">
                <span class="section-eyebrow" style="margin-bottom:0;">Tư vấn công trình</span>
                <p class="essay-p" style="margin:0;">Thích bố cục hoặc phong cách của ${esc(project.title)}? Chia sẻ diện tích khu đất, số tầng dự kiến và nhu cầu của gia đình để Không Gian Xanh gợi ý phương án phù hợp.</p>
                ${project.climateConcept ? `<div><strong>Giải pháp khí hậu:</strong><p class="essay-p" style="margin:4px 0 0;">${esc(project.climateConcept)}</p></div>` : ''}
                ${materialsArr.length > 0 ? `<div><strong>Vật liệu chủ đạo:</strong><ul class="essay-list" style="margin-top:6px;">${materialsArr.map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
                <a class="btn-primary" href="${project.services[0] ? `/lien-he?service=${encodeURIComponent(project.services[0])}` : '/lien-he'}">Tư vấn phương án tương tự</a>
                <p class="essay-p" style="margin:0;">Hoặc gọi <a class="aside-phone tabular-nums" href="tel:${COMPANY.phone.replace(/\s+/g, '')}">${esc(COMPANY.phone)}</a> · <a class="aside-phone" href="${COMPANY.zaloUrl}" target="_blank" rel="noopener noreferrer">Nhắn Zalo</a></p>
                <div class="aside-utility-row">
                  <button type="button" class="btn-editorial-link aside-utility-btn" data-copy-link>Sao chép liên kết</button>
                  <button type="button" class="btn-editorial-link aside-utility-btn" data-copy-md="${esc(projectMdPath)}">Sao chép Markdown</button>
                  <a class="btn-editorial-link aside-utility-btn" href="${esc(projectMdPath)}">Xem bản Markdown</a>
                  <span class="sr-only" aria-live="polite" data-copy-status></span>
                </div>
              </aside>
            </div>
          </div>
        </section>
        ${comparatorHtml}
        ${project.related.length > 0 ? `<section class="subpage-body section-limestone"><div class="container"><span class="section-eyebrow">Hồ sơ khác</span><h2 class="section-heading">Công trình liên quan</h2><div class="projects-grid">${project.related.map((r, idx) => renderProjectCard(r, idx, false, 'h3')).join('')}</div></div></section>` : ''}`;

      c.header('Content-Security-Policy', buildSsrCsp(nonce));
      c.header('Vary', 'Accept');
      const coverVariant = preferredVariant(cover?.asset);
      return c.html(renderShell({
        title: project.seoTitle ?? `${project.title} — Không Gian Xanh`,
        description: project.seoDescription ?? project.summary,
        canonicalPath: projectPath,
        image: cover?.asset,
        origin: url.origin,
        activePath: projectPath,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${url.origin}/` },
              { '@type': 'ListItem', position: 2, name: project.title, item: `${url.origin}${projectPath}` }
            ]
          },
          {
            '@context': 'https://schema.org',
            '@type': 'CreativeWork',
            name: project.title,
            description: project.summary,
            url: `${url.origin}${projectPath}`,
            inLanguage: 'vi',
            creator: { '@id': `${url.origin}/#organization` },
            keywords: [project.category.label, ...project.services.map(s => SERVICE_LABELS[s] ?? s)].join(', '),
            ...(coverVariant ? { image: new URL(coverVariant.url, url.origin).href } : {}),
            ...(project.location ? { locationCreated: { '@type': 'Place', name: project.location } } : {})
          }
        ],
        body,
        nonce,
        menus
      }), 200);
    }
  };
}

export function createMenuArticleHandler(menuService: MenuService, publicService?: PublicReadService): OperationHandler {
  return async c => {
    const nonce = generateCspNonce();
    const url = new URL(c.req.url);
    const rawSlug = c.req.param('slug') ?? '';
    const isMdRoute = rawSlug.endsWith('.md');
    const slug = isMdRoute ? rawSlug.slice(0, -3) : rawSlug;
    const [detail, menus, fallbackList] = await Promise.all([
      menuService.getBySlug(slug),
      menuService.listTree(false).catch(() => []),
      publicService ? publicService.listPublicProjects({ limit: 1 }).catch(() => ({ items: [] as ProjectCardDto[], nextCursor: null })) : Promise.resolve({ items: [] as ProjectCardDto[], nextCursor: null })
    ]);
    if (!detail) throw new AppError('NOT_FOUND');

    const { item, parent, siblings } = detail;
    const articlePath = `/chuyen-muc/${encodeURIComponent(item.slug)}`;
    const articleMdPath = `${articlePath}.md`;
    if (isMdRoute || wantsMarkdown(c.req.raw)) {
      return markdownResponse(renderMenuArticleMarkdown(url.origin, detail), `${url.origin}${articlePath}`, !isMdRoute);
    }
    const isIndex = !parent && !item.articleBody.trim() && siblings.length > 0;
    const articleHtml = isIndex
      ? `<ul class="guide-list">${siblings.map(s => `<li><h2 class="essay-h3"><a href="${esc(menuHref(s))}">${esc(s.title)}</a></h2><p class="essay-p">${esc(s.summary)}</p></li>`).join('')}</ul>`
      : renderMarkdownArticle(item.articleBody) || `<p class="essay-p">${esc(item.summary || 'Nội dung chuyên mục đang được cập nhật.')}</p>`;
    const siblingListHtml = siblings.length > 0 && !isIndex
      ? `<ul class="sibling-nav-list">${siblings.map(s => {
          const href = menuHref(s);
          const current = s.slug === item.slug ? ' aria-current="page"' : '';
          return `<li><a href="${esc(href)}"${current}>${esc(s.title)}</a></li>`;
        }).join('')}</ul>`
      : '';

    const body = `
      <div class="subpage-folio-bar">
        <div class="container subpage-folio-inner">
          ${parent ? `<a class="subpage-back-btn" href="${esc(menuHref(parent))}">&larr; ${esc(parent.title)}</a>` : '<a class="subpage-back-btn" href="/">&larr; Quay lại Trang chủ</a>'}
          <span class="subpage-breadcrumb">${esc(parent?.title ?? item.title)}</span>
        </div>
      </div>
      <section class="subpage-body">
        <div class="container">
          <div class="monograph-header">
            <div>
              <span class="section-eyebrow">${esc(parent?.title ?? 'Chuyên mục Không Gian Xanh')}</span>
              <h1 class="monograph-title">${esc(item.title)}</h1>
            </div>
            <p class="monograph-summary-lead">${esc(item.summary || 'Chuyên mục tư vấn & kiến thức kiến trúc từ Không Gian Xanh.')}</p>
          </div>
          <div class="monograph-essay-grid">
            <article>${articleHtml}</article>
            <aside class="monograph-aside-card">
              <span class="section-eyebrow" style="margin-bottom:0;">${esc(siblingListHtml ? (parent?.title ?? 'Danh mục liên quan') : 'Tư vấn xây nhà')}</span>
              ${siblingListHtml || '<p class="essay-p" style="margin:0;">Cần trao đổi cụ thể cho khu đất hoặc kế hoạch xây nhà của gia đình?</p>'}
              <a class="btn-primary" href="/lien-he">Đặt lịch tư vấn</a>
              <p class="essay-p" style="margin:0;">Hoặc gọi <a class="aside-phone tabular-nums" href="tel:${COMPANY.phone.replace(/\s+/g, '')}">${esc(COMPANY.phone)}</a> · <a class="aside-phone" href="${COMPANY.zaloUrl}" target="_blank" rel="noopener noreferrer">Nhắn Zalo</a></p>
              <div class="aside-utility-row">
                <button type="button" class="btn-editorial-link aside-utility-btn" data-copy-link>Sao chép liên kết</button>
                <button type="button" class="btn-editorial-link aside-utility-btn" data-copy-md="${esc(articleMdPath)}">Sao chép Markdown</button>
                <a class="btn-editorial-link aside-utility-btn" href="${esc(articleMdPath)}">Xem bản Markdown</a>
                <span class="sr-only" aria-live="polite" data-copy-status></span>
              </div>
            </aside>
          </div>
        </div>
      </section>`;

    c.header('Content-Security-Policy', buildSsrCsp(nonce));
    c.header('Vary', 'Accept');
    const fallbackCover = preferredVariant(fallbackList.items[0]?.cover);
    const breadcrumbs: Record<string, unknown>[] = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${url.origin}/` },
          ...(parent ? [{ '@type': 'ListItem', position: 2, name: parent.title, item: `${url.origin}${menuHref(parent)}` }] : []),
          { '@type': 'ListItem', position: parent ? 3 : 2, name: item.title, item: `${url.origin}${articlePath}` }
        ]
      }
    ];
    if (!isIndex) {
      breadcrumbs.push({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: item.title,
        description: item.summary || item.title,
        url: `${url.origin}${articlePath}`,
        mainEntityOfPage: `${url.origin}${articlePath}`,
        inLanguage: 'vi',
        ...(item.updatedAt > 946684800000 ? { dateModified: new Date(item.updatedAt).toISOString().slice(0, 10) } : {}),
        ...(fallbackCover ? { image: new URL(fallbackCover.url, url.origin).href } : {}),
        author: { '@type': 'Organization', name: 'Không Gian Xanh' },
        publisher: {
          '@type': 'Organization',
          name: 'Không Gian Xanh',
          logo: {
            '@type': 'ImageObject',
            url: `${url.origin}/logo.svg`,
            width: 736,
            height: 320
          }
        }
      });
    }
    return c.html(renderShell({
      title: `${item.title} — Không Gian Xanh`,
      description: item.summary || item.title,
      canonicalPath: articlePath,
      image: fallbackList.items[0]?.cover ?? undefined,
      origin: url.origin,
      activePath: articlePath,
      ogType: isIndex ? 'website' : 'article',
      jsonLd: breadcrumbs,
      body,
      nonce,
      menus
    }), 200);
  };
}

export function createBrandLogoHandler(): OperationHandler {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${brandLogoSvg('light', true)}`;
  return async () => new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}

export function createSeoHandlers(service: PublicReadService, menuService?: MenuService): {
  robots: OperationHandler;
  sitemap: OperationHandler;
  logo: OperationHandler;
  llmsTxt: OperationHandler;
  llmsFullTxt: OperationHandler;
  markdownTwin: OperationHandler;
} {
  async function loadAllPublishedProjects(): Promise<ProjectCardDto[]> {
    const items: ProjectCardDto[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 20; i++) {
      const page = await service.listPublicProjects({ limit: 100, ...(cursor ? { cursor } : {}) });
      items.push(...page.items);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return items;
  }

  return {
    logo: createBrandLogoHandler(),
    robots: async c => {
      const origin = new URL(c.req.url).origin;
      const text = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n# LLMs index: ${origin}/llms.txt\n`;
      return new Response(text, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
      });
    },
    sitemap: async c => {
      const origin = new URL(c.req.url).origin;
      const entries = new Map<string, string | undefined>([
        ['/', undefined],
        ['/gioi-thieu', undefined],
        ['/dich-vu', undefined],
        ['/lien-he', undefined]
      ]);
      const projects = await loadAllPublishedProjects();
      for (const p of projects) {
        entries.set(`/du-an/${encodeURIComponent(p.slug)}`, undefined);
      }
      if (menuService) {
        const tree = await menuService.listTree(false).catch(() => []);
        for (const g of tree) {
          const gHref = menuHref(g);
          const gMod = g.updatedAt > 946684800000 ? new Date(g.updatedAt).toISOString().slice(0, 10) : undefined;
          if (gHref.startsWith('/chuyen-muc/')) entries.set(gHref, gMod);
          for (const ch of g.children) {
            const cHref = menuHref(ch);
            const cMod = ch.updatedAt > 946684800000 ? new Date(ch.updatedAt).toISOString().slice(0, 10) : undefined;
            if (cHref.startsWith('/chuyen-muc/')) entries.set(cHref, cMod);
          }
        }
      }
      const urls = [...entries.entries()]
        .map(([p, mod]) => `<url><loc>${esc(`${origin}${p}`)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}</url>`)
        .join('');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
      return new Response(xml, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
      });
    },
    llmsTxt: async c => {
      const origin = new URL(c.req.url).origin;
      const [projects, tree] = await Promise.all([
        loadAllPublishedProjects(),
        menuService ? menuService.listTree(false).catch(() => []) : Promise.resolve([])
      ]);
      const lines = [
        '# Không Gian Xanh (KGX)',
        '',
        '> Công ty TNHH Tư vấn Thiết kế Giám sát & Xây dựng Không Gian Xanh — thiết kế kiến trúc, nội thất, giám sát và thi công nhà ở trọn gói tại Nha Trang, Khánh Hòa.',
        '',
        `Mã số doanh nghiệp: ${COMPANY.taxCode}. Văn phòng giao dịch: ${COMPANY.officeAddress}. Điện thoại / Zalo: ${COMPANY.phone}. Email: ${COMPANY.email}.`,
        '',
        '## Trang chính',
        `- [Trang chủ](${origin}/index.md): Tổng quan dịch vụ, công trình tiêu biểu và quy trình thi công.`,
        `- [Giới thiệu](${origin}/gioi-thieu.md): Thông tin pháp lý, nguyên tắc thiết kế và giám sát 3 lớp.`,
        `- [Dịch vụ](${origin}/dich-vu.md): Thiết kế kiến trúc, thiết kế nội thất và thi công xây dựng trọn gói.`,
        `- [Liên hệ](${origin}/lien-he.md): Địa chỉ văn phòng, số điện thoại, Zalo và phiếu đặt lịch tư vấn.`,
        ''
      ];
      if (projects.length > 0) {
        lines.push('## Công trình tiêu biểu');
        for (const p of projects) {
          lines.push(`- [${p.title}](${origin}/du-an/${encodeURIComponent(p.slug)}.md): ${p.summary}`);
        }
        lines.push('');
      }
      const guideItems = tree.flatMap(g => [g, ...g.children]).filter(i => menuHref(i).startsWith('/chuyen-muc/'));
      if (guideItems.length > 0) {
        lines.push('## Cẩm nang xây nhà');
        for (const g of guideItems) {
          lines.push(`- [${g.title}](${origin}${menuHref(g)}.md)${g.summary ? `: ${g.summary}` : ''}`);
        }
        lines.push('');
      }
      lines.push('## Toàn văn', `- [llms-full.txt](${origin}/llms-full.txt): Bản tổng hợp đầy đủ nội dung công khai theo định dạng Markdown.`, '');
      return new Response(lines.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Robots-Tag': 'noindex',
          'Cache-Control': 'public, max-age=300'
        }
      });
    },
    llmsFullTxt: async c => {
      const origin = new URL(c.req.url).origin;
      const [hp, projects, tree] = await Promise.all([
        service.getHomepage(),
        loadAllPublishedProjects(),
        menuService ? menuService.listTree(false).catch(() => []) : Promise.resolve([])
      ]);
      const secs = sectionMap(hp.sections);
      const chunks = [
        renderHomeMarkdown(origin, secs, projects, tree),
        '---',
        renderAboutMarkdown(origin, secs),
        '---',
        renderServicesMarkdown(origin, secs),
        '---',
        renderContactMarkdown(origin, secs)
      ];
      const guideItems = tree.flatMap(g => [g, ...g.children]).filter(i => menuHref(i).startsWith('/chuyen-muc/'));
      for (const g of guideItems) {
        if (!g.articleBody.trim()) continue;
        chunks.push('---', `# ${g.title}`, '', `Canonical: ${origin}${menuHref(g)}`, '', ...(g.summary ? [g.summary, ''] : []), g.articleBody.trim(), '');
      }
      return new Response(chunks.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'X-Robots-Tag': 'noindex',
          'Cache-Control': 'public, max-age=300'
        }
      });
    },
    markdownTwin: async c => {
      const url = new URL(c.req.url);
      const [hp, projects, tree] = await Promise.all([
        service.getHomepage(),
        loadAllPublishedProjects(),
        menuService ? menuService.listTree(false).catch(() => []) : Promise.resolve([])
      ]);
      const secs = sectionMap(hp.sections);
      if (url.pathname === '/index.md' || url.pathname === '/index.html.md') {
        return markdownResponse(renderHomeMarkdown(url.origin, secs, projects, tree), `${url.origin}/`);
      }
      if (url.pathname === '/gioi-thieu.md') {
        return markdownResponse(renderAboutMarkdown(url.origin, secs), `${url.origin}/gioi-thieu`);
      }
      if (url.pathname === '/dich-vu.md') {
        return markdownResponse(renderServicesMarkdown(url.origin, secs), `${url.origin}/dich-vu`);
      }
      if (url.pathname === '/lien-he.md') {
        return markdownResponse(renderContactMarkdown(url.origin, secs), `${url.origin}/lien-he`);
      }
      throw new AppError('NOT_FOUND');
    }
  };
}

const ERROR_COPY: Record<number, { title: string; text: string }> = {
  404: { title: 'Không tìm thấy trang này', text: 'Đường dẫn có thể đã thay đổi hoặc nội dung không còn được đăng.' },
  429: { title: 'Hệ thống đang nhận nhiều yêu cầu', text: 'Vui lòng đợi vài giây rồi tải lại trang.' }
};

// Trang lỗi cho người xem bằng trình duyệt; API vẫn trả về JSON theo hợp đồng.
export function renderErrorPage(status: number, origin: string, requestId: string): { html: string; csp: string } {
  const nonce = generateCspNonce();
  const copy = ERROR_COPY[status] ?? { title: 'Trang đang gặp sự cố', text: 'Vui lòng thử lại sau ít phút.' };
  const html = renderShell({
    title: `${copy.title} — Không Gian Xanh`,
    description: copy.text,
    canonicalPath: '/',
    origin,
    activePath: '',
    noindex: true,
    nonce,
    body: `<section class="subpage-body"><div class="container">
      <h1 class="monograph-title">${esc(copy.title)}</h1>
      <p class="section-lead">${esc(copy.text)} Nếu cần hỗ trợ, bạn gọi <a class="aside-phone tabular-nums" href="tel:${COMPANY.phone.replace(/\s+/g, '')}">${esc(COMPANY.phone)}</a> hoặc <a class="aside-phone" href="${COMPANY.zaloUrl}" target="_blank" rel="noopener noreferrer">nhắn Zalo</a>.</p>
      <div class="hero-cta-group"><a class="btn-primary" href="/">Về trang chủ</a><a class="btn-secondary" href="/?xem=tat-ca#cong-trinh">Xem công trình</a><a class="btn-editorial-link" href="/lien-he">Liên hệ tư vấn &rarr;</a></div>
      <p class="form-privacy-note" style="margin-top:28px;">Mã hỗ trợ: ${esc(requestId)}</p>
    </div></section>`
  });
  return { html, csp: buildSsrCsp(nonce) };
}
