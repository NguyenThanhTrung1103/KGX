// WP-04 Public SSR Pages (/, /gioi-thieu, /dich-vu, /lien-he, /du-an/:slug) + /robots.txt + /sitemap.xml.
// Strictly follows DESIGN.md (Be Vietnam Pro, 0px radius, 82px header, 1420px max, 96px/64px padding,
// zero numeric prefixes, zero Khái toán, zero forbidden fonts), WCAG 2.2 AA, and CSP/href XSS hardening.
import { AppError, type PublicMediaDto, type PublicReadService } from '../../../core-ts/src/index.ts';
import type { OperationHandler, SSR_ROUTES } from '../app.ts';

type SsrRoute = (typeof SSR_ROUTES)[number];

const SERVICE_LABELS: Record<string, string> = {
  'thiet-ke-kien-truc': 'Thiết kế kiến trúc',
  'thiet-ke-noi-that': 'Thiết kế nội thất',
  'thi-cong': 'Thi công trọn gói'
};

const SSR_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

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
    if (b.type === 'list-item') {
      if (!inList) { parts.push('<ul>'); inList = true; }
      parts.push(`<li>${txt}</li>`);
      continue;
    }
    if (inList) { parts.push('</ul>'); inList = false; }
    if (b.type === 'heading2') parts.push(`<h2>${txt}</h2>`);
    else if (b.type === 'heading3') parts.push(`<h3>${txt}</h3>`);
    else parts.push(`<p>${txt}</p>`);
  }
  if (inList) parts.push('</ul>');
  return parts.join('');
}

function mediaImg(media: PublicMediaDto | undefined, eager = false, cls = ''): string {
  if (!media || media.variants.length === 0) return '';
  const preferred = media.variants.find(v => v.profile === 'w960') ?? media.variants[0]!;
  const srcset = media.variants
    .map(v => `${esc(v.url)} ${v.width}w`)
    .join(', ');
  return `<img src="${esc(preferred.url)}" srcset="${srcset}" sizes="(max-width: 768px) 100vw, 50vw" width="${preferred.width}" height="${preferred.height}" alt="${esc(media.alt)}"${eager ? ' decoding="async"' : ' loading="lazy" decoding="async"'}${cls ? ` class="${cls}"` : ''} />`;
}

const SHARED_CSS = `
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
  --font-sans: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --header-height: 82px;
  --container-max: 1420px;
  --container-padding-x: 44px;
  --section-padding-y: 96px;
  --section-padding-y-mobile: 64px;
  --radius-editorial: 0px;
}
*, *::before, *::after { box-sizing: border-box; border-radius: var(--radius-editorial); }
body { margin: 0; background: var(--kgx-paper); color: var(--kgx-ink); font-family: var(--font-sans); font-size: 15.5px; line-height: 1.72; }
a { color: inherit; text-decoration: none; }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--kgx-green); outline-offset: 2px; }
.skip-link { position: absolute; left: -9999px; top: 0; background: var(--kgx-green); color: #FFFFFF; padding: 10px 18px; z-index: 100; font-size: 13px; font-weight: 600; }
.skip-link:focus { left: 16px; top: 16px; }
img { display: block; max-width: 100%; height: auto; }
.container { max-width: var(--container-max); margin: 0 auto; padding: 0 var(--container-padding-x); }
.site-header { position: sticky; top: 0; z-index: 50; min-height: var(--header-height); background: color-mix(in srgb, var(--kgx-paper) 96%, transparent); border-bottom: 1px solid var(--kgx-line); display: flex; align-items: center; }
.header-inner { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; width: 100%; gap: 16px 24px; padding: 12px 0; }
.brand-mark { font-weight: 600; font-size: 14px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--kgx-ink); }
.desktop-nav { display: flex; align-items: center; flex-wrap: wrap; gap: 16px 24px; }
.nav-link { font-size: 12.5px; font-weight: 500; line-height: 1.4; letter-spacing: 0.07em; text-transform: uppercase; padding: 6px 0; border-bottom: 1.5px solid transparent; }
.nav-link[aria-current="page"], .nav-link:hover { color: var(--kgx-green); border-bottom-color: var(--kgx-green); }
.section-block, .subpage-body { padding: var(--section-padding-y) 0; border-bottom: 1px solid var(--kgx-line); scroll-margin-top: var(--header-height); }
.section-dark { background: var(--kgx-charcoal); color: var(--kgx-dark-ink); }
.section-limestone { background: var(--kgx-limestone); }
.section-eyebrow { display: block; font-size: 11.5px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: var(--kgx-green); margin-bottom: 12px; }
.section-dark .section-eyebrow { color: var(--kgx-dark-accent); }
.hero-title, .monograph-title { font-size: clamp(2.4rem, 4.05vw, 3.7rem); font-weight: 500; line-height: 1.12; letter-spacing: -0.015em; margin: 0 0 20px; }
.section-heading { font-size: clamp(2.1rem, 3.3vw, 3.15rem); font-weight: 500; line-height: 1.14; letter-spacing: -0.01em; margin: 0 0 20px; }
.grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 32px; }
.project-card { background: var(--kgx-vellum); border: 1px solid var(--kgx-line); display: flex; flex-direction: column; }
.project-card-media { aspect-ratio: 16 / 10.4; overflow: hidden; border-bottom: 1px solid var(--kgx-line); background: var(--kgx-limestone); }
.project-card-media img { width: 100%; height: 100%; object-fit: cover; transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1); }
.project-card:hover .project-card-media img { transform: scale(1.028); }
.project-card-body { padding: 24px; }
.project-card-title { font-size: 23px; font-weight: 500; line-height: 1.25; margin: 8px 0; }
.project-card-title a:hover { color: var(--kgx-green); text-decoration: underline; }
.project-meta-line { font-size: 11.5px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--kgx-muted); }
.btn-primary { display: inline-flex; align-items: center; justify-content: center; background: var(--kgx-green); color: #FFFFFF; border: 1px solid var(--kgx-green); min-height: 46px; padding: 12px 24px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; }
.btn-primary:hover { background: var(--kgx-green-deep); }
.btn-secondary { display: inline-flex; align-items: center; justify-content: center; background: transparent; color: var(--kgx-ink); border: 1px solid var(--kgx-line-strong); min-height: 46px; padding: 12px 24px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; }
.site-footer { background: var(--kgx-charcoal); color: var(--kgx-dark-ink); padding: 64px 0; }
.footer-muted { color: var(--kgx-dark-muted); font-size: 13px; }
.filter-bar { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 32px; }
.filter-chip { border: 1px solid var(--kgx-line-strong); padding: 8px 16px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
.filter-chip[aria-current="true"] { background: var(--kgx-green); color: #FFFFFF; border-color: var(--kgx-green); }
.empty-state { padding: 32px; border: 1px solid var(--kgx-line); background: var(--kgx-vellum); color: var(--kgx-muted); }
@media (max-width: 1024px) { .container { padding: 0 28px; } }
@media (max-width: 768px) {
  .container { padding: 0 18px; }
  .section-block, .subpage-body { padding: var(--section-padding-y-mobile) 0; }
  .desktop-nav { gap: 10px 14px; }
}
`;

function renderShell(params: {
  title: string;
  description: string;
  canonicalPath: string;
  origin: string;
  activePath: string;
  body: string;
}): string {
  const nav = [
    { href: '/', label: 'Trang chủ' },
    { href: '/gioi-thieu', label: 'Giới thiệu' },
    { href: '/dich-vu', label: 'Dịch vụ' },
    { href: '/#cong-trinh', label: 'Công trình' },
    { href: '/lien-he', label: 'Liên hệ' }
  ];
  const navHtml = nav
    .map(item => {
      const active = item.href === params.activePath ? ' aria-current="page"' : '';
      return `<a class="nav-link" href="${item.href}"${active}>${item.label}</a>`;
    })
    .join('');

  const canonicalUrl = `${params.origin}${params.canonicalPath}`;
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(params.title)}</title>
  <meta name="description" content="${esc(params.description)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(params.title)}" />
  <meta property="og:description" content="${esc(params.description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" />
  <style>${SHARED_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main-content">Bỏ qua điều hướng</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand-mark" href="/">Không Gian Xanh</a>
      <nav class="desktop-nav" aria-label="Điều hướng chính">${navHtml}</nav>
    </div>
  </header>
  <main id="main-content">${params.body}</main>
  <footer class="site-footer">
    <div class="container">
      <p>Không Gian Xanh — Kiến trúc &amp; Nội thất</p>
      <p class="footer-muted">Bản quyền thuộc về Không Gian Xanh.</p>
    </div>
  </footer>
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
  p: Awaited<ReturnType<PublicReadService['listPublicProjects']>>['items'][number],
  eager = false,
  headingTag: 'h2' | 'h3' = 'h3'
): string {
  const servicesText = p.services.map(s => SERVICE_LABELS[s] ?? s).join(' · ');
  const href = `/du-an/${esc(p.slug)}`;
  return `<article class="project-card">
    <a href="${href}" tabindex="-1" aria-hidden="true"><div class="project-card-media">${mediaImg(p.cover, eager)}</div></a>
    <div class="project-card-body">
      <div class="project-meta-line">${esc(p.category.label)}${servicesText ? ` · ${esc(servicesText)}` : ''}</div>
      <${headingTag} class="project-card-title"><a href="${href}">${esc(p.title)}</a></${headingTag}>
      <p>${esc(p.summary)}</p>
    </div>
  </article>`;
}

export function createSsrHandlers(service: PublicReadService): Record<SsrRoute, OperationHandler> {
  return {
    '/': async c => {
      const url = new URL(c.req.url);
      const category = url.searchParams.get('category') || undefined;
      const serviceFilter = url.searchParams.get('service') || undefined;
      const [hp, cats, list] = await Promise.all([
        service.getHomepage(),
        service.listCategories(),
        service.listPublicProjects({ limit: 12, ...(category ? { category } : {}), ...(serviceFilter ? { service: serviceFilter } : {}) })
      ]);
      const secs = sectionMap(hp.sections);
      const hero = secs.hero ?? {};
      const about = secs.about ?? {};
      const factory = secs.factory ?? {};
      const heroProject = hp.featuredProjects[0];

      const filterChips = [
        `<a class="filter-chip" href="/#cong-trinh"${!category && !serviceFilter ? ' aria-current="true"' : ''}>Tất cả</a>`,
        ...cats.items.map(cat =>
          `<a class="filter-chip" href="/?category=${encodeURIComponent(cat.code)}#cong-trinh"${category === cat.code ? ' aria-current="true"' : ''}>${esc(cat.label)}</a>`
        )
      ].join('');

      const cardsHtml = list.items.length > 0
        ? `<div class="grid-cards">${list.items.map(p => renderProjectCard(p, false, 'h3')).join('')}</div>`
        : `<div class="empty-state"><p>Chưa có công trình phù hợp bộ lọc hiện tại.</p><a class="btn-secondary" href="/#cong-trinh">Xem tất cả công trình</a></div>`;

      const heroDesc = String(hero.description ?? 'Kiến trúc, nội thất và thi công đồng bộ.');
      const body = `
        <section class="section-block">
          <div class="container">
            <span class="section-eyebrow">Studio Kiến trúc</span>
            <h1 class="hero-title">${esc(hero.title ?? 'Không Gian Xanh')}</h1>
            <p>${esc(heroDesc)}</p>
            ${heroProject ? `<div style="margin:32px 0;">${mediaImg(heroProject.cover, true)}</div>` : ''}
            <a class="btn-primary" href="/lien-he">Đặt lịch tư vấn</a>
          </div>
        </section>
        <section id="cong-trinh" class="section-block section-limestone">
          <div class="container">
            <span class="section-eyebrow">Hồ sơ công trình</span>
            <h2 class="section-heading">Công trình tiêu biểu</h2>
            <div class="filter-bar">${filterChips}</div>
            ${cardsHtml}
          </div>
        </section>
        <section class="section-block">
          <div class="container">
            <span class="section-eyebrow">Triết lý</span>
            <h2 class="section-heading">${esc(about.title ?? 'Về Không Gian Xanh')}</h2>
            <p>${esc(about.description ?? '')}</p>
          </div>
        </section>
        <section class="section-block section-dark">
          <div class="container">
            <span class="section-eyebrow">Năng lực sản xuất</span>
            <h2 class="section-heading">${esc(factory.title ?? 'Xưởng nội thất')}</h2>
            <p>${esc(factory.description ?? '')}</p>
          </div>
        </section>`;

      c.header('Content-Security-Policy', SSR_CSP);
      return c.html(renderShell({
        title: `${String(hero.title ?? 'Không Gian Xanh')}`,
        description: heroDesc,
        canonicalPath: '/',
        origin: url.origin,
        activePath: '/',
        body
      }), 200);
    },

    '/gioi-thieu': async c => {
      const url = new URL(c.req.url);
      const hp = await service.getHomepage();
      const secs = sectionMap(hp.sections);
      const about = secs.about ?? {};
      const factory = secs.factory ?? {};
      const aboutDesc = String(about.description ?? 'Giới thiệu về studio kiến trúc Không Gian Xanh.');
      const body = `
        <section class="subpage-body">
          <div class="container">
            <span class="section-eyebrow">Giới thiệu</span>
            <h1 class="monograph-title">${esc(about.title ?? 'Về Không Gian Xanh')}</h1>
            <p>${esc(aboutDesc)}</p>
          </div>
        </section>
        <section class="subpage-body section-dark">
          <div class="container">
            <span class="section-eyebrow">Xưởng sản xuất</span>
            <h2 class="section-heading">${esc(factory.title ?? 'Xưởng nội thất')}</h2>
            <p>${esc(factory.description ?? '')}</p>
          </div>
        </section>`;
      c.header('Content-Security-Policy', SSR_CSP);
      return c.html(renderShell({
        title: 'Giới thiệu — Không Gian Xanh',
        description: aboutDesc,
        canonicalPath: '/gioi-thieu',
        origin: url.origin,
        activePath: '/gioi-thieu',
        body
      }), 200);
    },

    '/dich-vu': async c => {
      const url = new URL(c.req.url);
      const hp = await service.getHomepage();
      const secs = sectionMap(hp.sections);
      const services = secs.services ?? {};
      const items = Array.isArray(services.items) ? (services.items as { title?: string; description?: string }[]) : [];
      const svcDesc = String(services.description ?? 'Dịch vụ thiết kế kiến trúc, nội thất và thi công.');
      const cardsHtml = items.length > 0
        ? `<div class="grid-cards" style="margin-top:32px;">${items.map(it => `<article class="project-card"><div class="project-card-body"><h2 class="project-card-title">${esc(it.title)}</h2><p>${esc(it.description)}</p></div></article>`).join('')}</div>`
        : `<div class="empty-state" style="margin-top:32px;"><p>Thông tin dịch vụ đang được cập nhật.</p></div>`;
      const body = `
        <section class="subpage-body">
          <div class="container">
            <span class="section-eyebrow">Dịch vụ</span>
            <h1 class="monograph-title">${esc(services.title ?? 'Dịch vụ thiết kế và thi công')}</h1>
            <p>${esc(svcDesc)}</p>
            ${cardsHtml}
            <div style="margin-top:32px;"><a class="btn-primary" href="/lien-he">Liên hệ tư vấn</a></div>
          </div>
        </section>`;
      c.header('Content-Security-Policy', SSR_CSP);
      return c.html(renderShell({
        title: 'Dịch vụ — Không Gian Xanh',
        description: svcDesc,
        canonicalPath: '/dich-vu',
        origin: url.origin,
        activePath: '/dich-vu',
        body
      }), 200);
    },

    '/lien-he': async c => {
      const url = new URL(c.req.url);
      const hp = await service.getHomepage();
      const secs = sectionMap(hp.sections);
      const contact = secs.contact ?? {};
      const contactDesc = String(contact.description ?? 'Liên hệ đặt lịch tư vấn kiến trúc cùng Không Gian Xanh.');
      const zaloSafe = safeHref(contact.zaloUrl, true);
      const offices = Array.isArray(contact.offices) ? (contact.offices as { name?: string; address?: string; phone?: string; mapUrl?: string | null }[]) : [];
      const officesHtml = offices.length > 0
        ? `<div class="grid-cards" style="margin-top:32px;">${offices.map(o => {
            const mapSafe = safeHref(o.mapUrl);
            const officeName = String(o.name ?? 'Văn phòng');
            return `<div class="project-card"><div class="project-card-body"><h2>${esc(officeName)}</h2><p>${esc(o.address)}</p><p>${esc(o.phone)}</p>${mapSafe ? `<a class="btn-secondary" href="${esc(mapSafe)}" rel="noopener noreferrer" aria-label="Xem bản đồ ${esc(officeName)}">Xem bản đồ</a>` : ''}</div></div>`;
          }).join('')}</div>`
        : `<div class="empty-state" style="margin-top:32px;"><p>Thông tin văn phòng đang được cập nhật.</p></div>`;

      const contactLine = [
        contact.hotline ? `Hotline: ${esc(contact.hotline)}` : '',
        contact.email ? `Email: ${esc(contact.email)}` : ''
      ].filter(Boolean).join(' · ');

      const body = `
        <section class="subpage-body">
          <div class="container">
            <span class="section-eyebrow">Liên hệ</span>
            <h1 class="monograph-title">${esc(contact.title ?? 'Liên hệ tư vấn')}</h1>
            <p>${esc(contactDesc)}</p>
            ${contactLine ? `<p>${contactLine}</p>` : ''}
            ${zaloSafe ? `<p><a class="btn-primary" href="${esc(zaloSafe)}" rel="noopener noreferrer">Nhắn qua Zalo</a></p>` : ''}
            ${officesHtml}
            ${contact.privacyNotice ? `<p style="margin-top:24px;color:var(--kgx-muted);">${esc(contact.privacyNotice)}</p>` : ''}
          </div>
        </section>`;
      c.header('Content-Security-Policy', SSR_CSP);
      return c.html(renderShell({
        title: 'Liên hệ — Không Gian Xanh',
        description: contactDesc,
        canonicalPath: '/lien-he',
        origin: url.origin,
        activePath: '/lien-he',
        body
      }), 200);
    },

    '/du-an/:slug': async c => {
      const url = new URL(c.req.url);
      const slug = c.req.param('slug') ?? '';
      const project = await service.getPublicProjectBySlug(slug);
      if (!project) throw new AppError('NOT_FOUND');

      const blocks = (project.body as { blocks?: { type?: string; text?: string }[] } | undefined)?.blocks ?? [];
      const bodyHtml = renderBlocks(blocks);

      const before = project.media.find(m => m.usage === 'BEFORE');
      const after = project.media.find(m => m.usage === 'AFTER');
      const comparatorHtml = before && after
        ? `<section class="subpage-body section-limestone" data-comparator="true"><div class="container"><span class="section-eyebrow">So sánh hiện trạng</span><h2>Trước &amp; Sau cải tạo</h2><div class="grid-cards"><div>${mediaImg(before.asset)}</div><div>${mediaImg(after.asset)}</div></div></div></section>`
        : '';

      const body = `
        <section class="subpage-body">
          <div class="container">
            <span class="section-eyebrow">${esc(project.category.label)} · ${esc(project.projectCode)}</span>
            <h1 class="monograph-title">${esc(project.title)}</h1>
            <p>${esc(project.summary)}</p>
            <article>${bodyHtml}</article>
            ${project.climateConcept ? `<p><strong>Giải pháp khí hậu:</strong> ${esc(project.climateConcept)}</p>` : ''}
          </div>
        </section>
        ${comparatorHtml}
        ${project.related.length > 0 ? `<section class="subpage-body"><div class="container"><span class="section-eyebrow">Hồ sơ khác</span><h2>Công trình liên quan</h2><div class="grid-cards">${project.related.map(r => renderProjectCard(r, false, 'h3')).join('')}</div></div></section>` : ''}`;

      c.header('Content-Security-Policy', SSR_CSP);
      return c.html(renderShell({
        title: project.seoTitle ?? `${project.title} — Không Gian Xanh`,
        description: project.seoDescription ?? project.summary,
        canonicalPath: `/du-an/${encodeURIComponent(project.slug)}`,
        origin: url.origin,
        activePath: '/#cong-trinh',
        body
      }), 200);
    }
  };
}

export function createSeoHandlers(service: PublicReadService): { robots: OperationHandler; sitemap: OperationHandler } {
  return {
    robots: async c => {
      const origin = new URL(c.req.url).origin;
      const text = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;
      return new Response(text, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    },
    sitemap: async c => {
      const origin = new URL(c.req.url).origin;
      const staticPaths = ['/', '/gioi-thieu', '/dich-vu', '/lien-he'];
      const projectSlugs: string[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 20; i++) {
        const page = await service.listPublicProjects({ limit: 100, ...(cursor ? { cursor } : {}) });
        for (const p of page.items) projectSlugs.push(`/du-an/${encodeURIComponent(p.slug)}`);
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      const urls = [...staticPaths, ...projectSlugs]
        .map(p => `<url><loc>${esc(`${origin}${p}`)}</loc></url>`)
        .join('');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
      return new Response(xml, { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    }
  };
}
