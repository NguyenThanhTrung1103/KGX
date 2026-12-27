// The public renderer owns the controls, captions, content and active slide.
// Derive only decorative backgrounds from its existing, same-origin assets.
const MEDIA_PATH = /^\/media\/[a-f0-9-]+\/w\d+$/;
const SLIDE_IMG_RE = /data-hero-slide-panel="\d+"[^>]*><img src="(\/media\/[a-f0-9-]+\/w\d+)"/g;

export function extractProcessPhoto(page) {
  const slides = [...page.matchAll(SLIDE_IMG_RE)];
  return slides[1]?.[1] || null;
}

export function immersive(page, options = {}) {
  const fallback = page.match(/<img src="(\/media\/[a-f0-9-]+\/w\d+)"/)?.[1];
  const slides = [...page.matchAll(SLIDE_IMG_RE)];
  const panes = slides.length < 3 ? '' : slides.map((_, index) => `
    .hero-img-frame:has([data-hero-slide-panel="${index}"]:not([hidden])) {
      --next: url("${slides[(index + 1) % slides.length][1]}");
      --last: url("${slides[(index + 2) % slides.length][1]}");
      --primary: 56%;
    }`).join('');
  const feature = slides.at(-1)?.[1] || fallback;
  const override = typeof options.processPhoto === 'string' && MEDIA_PATH.test(options.processPhoto)
    ? options.processPhoto
    : null;
  const processPhoto = slides[1]?.[1] || override || fallback;
  const noDetail = feature ? '' : '.about-grid::before { display: none; }';
  return `:root { --process-photo: ${processPhoto ? 'url("' + processPhoto + '")' : 'none'}; --detail: ${feature ? 'url("' + feature + '")' : 'none'}; }` + noDetail + panes + layout;
}

const layout = `
/* Full-screen gallery. Keep the sticky bar and the original drawer geometry. */
:root { --kgx-dark-grid-line: rgba(244,241,234,.04); --gutter: max(44px, (100vw - var(--container-max)) / 2 + 44px); }
.site-header {
  margin-bottom: calc(-1 * var(--header-height));
  background: var(--kgx-dark-bg); backdrop-filter: none;
}
.header-inner { border-color: var(--kgx-dark-line); }
.brand-logo { filter: brightness(0) invert(1); }
.header-inner .nav-link, .header-inner .mobile-menu-btn { color: var(--kgx-paper); }
.header-inner .mobile-menu-btn { border-color: var(--kgx-dark-border-soft); }
.header-inner .nav-link:is(:hover,[aria-current=page],[aria-expanded=true]) { border-color: var(--kgx-dark-accent); }
.hero-section, #cong-trinh, .section-limestone {
  background: var(--kgx-dark-deep); color: var(--kgx-paper);
  border-color: var(--kgx-dark-line);
}
.hero-grid {
  display: grid; grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(100svh,auto) auto; max-width: none; isolation: isolate;
}
.hero-manifesto,.hero-plate-col { display: contents; }
.hero-img-frame,.hero-manifesto > div:first-child,.hero-caption-bar { grid-area: 1/1; min-width: 0; }
.hero-img-frame { isolation: isolate; display: flex; aspect-ratio: auto; min-height: 0; background: var(--kgx-dark-bg); }
.hero-slide-panel { position: absolute; inset: 0; width: var(--primary,100%); }
.hero-img-frame::before,.hero-img-frame::after {
  content: ""; position: absolute; inset-block: 0; width: 22%; right: 22%;
  background: var(--next,none) center / cover; opacity: .72;
}
.hero-img-frame::after { right: 0; background-image: var(--last,none); opacity: .58; }
.hero-grid::before {
  content: ""; grid-area: 1/1; z-index: 1; pointer-events: none;
  background: linear-gradient(180deg,rgba(15,18,16,.85),transparent 28%,rgba(15,18,16,.32) 55%,var(--kgx-dark-deep)),
    linear-gradient(90deg,rgba(15,18,16,.65),rgba(15,18,16,.14) 65%);
}
.hero-grid:has([data-hero-slide-panel="2"])::after {
  content: ""; grid-area: 1/1; pointer-events: none; z-index: 1;
  margin-inline: 56% 22%; border-inline: 1px solid var(--kgx-dark-border-soft);
}
.hero-manifesto > div:first-child {
  z-index: 2; align-self: end; width: 64%; padding: 152px 0 8svh var(--gutter);
}
.eyebrow-row,.section-eyebrow {
  color: var(--kgx-dark-accent); display: flex; align-items: center; flex-wrap: wrap;
  gap: 14px; justify-content: flex-start; border: 0; margin: 0 0 24px; padding: 0;
}
.eyebrow-row { color: var(--kgx-paper); }
.eyebrow-row::before,.section-eyebrow::before { content: ""; width: 32px; height: 1px; background: currentColor; }
.hero-title,.section-heading,.project-card-title {
  font-weight: 400; line-height: 1.07; letter-spacing: -.045em; text-wrap: balance;
}
.hero-title { font-size: clamp(3.5rem,6.1vw,6.8rem); max-width: 16ch; color: var(--kgx-white); }
.hero-lead { color: var(--kgx-paper); max-width: 53ch; }
.hero-cta-group .btn-editorial-link,.service-panel .btn-editorial-link {
  color: var(--kgx-paper); border-color: var(--kgx-dark-border-soft);
}
.hero-cta-group .btn-editorial-link:hover,.service-panel .btn-editorial-link:hover {
  color: var(--kgx-dark-accent); border-color: var(--kgx-dark-accent);
}
.hero-caption-bar {
  z-index: 2; place-self: end; margin: 0 var(--gutter) 8svh 0; width: min(30%,430px);
  padding: 26px; background: var(--kgx-dark-scrim); border: 1px solid var(--kgx-dark-border-soft);
  align-items: flex-start; flex-direction: column; gap: 18px;
}
.hero-caption-code,.hero-caption-title:hover { color: var(--kgx-dark-accent); }
.hero-caption-meta { color: var(--kgx-dark-muted-soft); }
.hero-caption-title { color: var(--kgx-paper); display: flex; align-items: center; min-height: 40px; }
.slide-idx-btn { color: var(--kgx-paper); border-color: var(--kgx-dark-border-soft); }
.slide-idx-btn:hover { border-color: var(--kgx-paper); }
.slide-idx-btn[aria-pressed=true] { background: var(--kgx-paper); color: var(--kgx-dark-deep); }
.hero-pillars { grid-area: 2/1; padding: 44px var(--gutter); border-color: var(--kgx-dark-line); }
.hero-pillar-item { border-color: var(--kgx-dark-line); padding-inline: 3vw; }
.pillar-label { color: var(--kgx-dark-accent); }
.pillar-val { font-weight: 400; color: var(--kgx-paper); font-size: clamp(28px,3vw,54px); letter-spacing: -.04em; }
.pillar-sub { color: var(--kgx-dark-muted-soft); }

/* Project plates alternate between panoramic spreads and paired portraits. */
.section-heading { font-size: clamp(2.6rem,5.1vw,5.8rem); }
#cong-trinh,.section-limestone,.section-dark,.site-footer {
  background-image: linear-gradient(90deg,var(--kgx-dark-grid-line) 1px,transparent 1px);
  background-size: 22% 100%; background-position: center;
}
.portfolio-toolbar { border-color: var(--kgx-dark-line); align-items: start; flex-direction: column; }
.portfolio-toolbar .section-heading,.section-limestone .section-heading { color: var(--kgx-paper); max-width: 19ch; }
.filter-chip { color: var(--kgx-dark-muted-soft); }
.filter-chip:hover,.filter-chip[aria-current=true] { color: var(--kgx-paper); border-color: var(--kgx-dark-accent); }
.projects-grid { gap: 42px 24px; }
.projects-grid .project-card { grid-column: span 6; position: relative; isolation: isolate; display: grid; align-content: end; min-height: clamp(520px,45vw,730px); }
.project-card:nth-child(3n+1),.project-card:last-child:nth-child(3n+2) { grid-column: 1/-1; min-height: 76svh; }
.project-card > a:first-child { position: absolute; inset: 0; z-index: -1; }
.project-card-media { height: 100%; width: 100%; border: 0; aspect-ratio: auto; }
.project-card-media::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 18%,rgba(15,18,16,.68) 54%,rgba(15,18,16,.98)); }
.project-status-badge { top: 24px; left: 24px; }
.project-card-body { border: 0; margin: 0; padding: clamp(24px,3.2vw,64px); gap: 14px; }
.project-card-body a:focus-visible { outline: 2px solid var(--kgx-paper); }
.project-card-title { color: var(--kgx-white); font-size: clamp(2rem,3.2vw,3.8rem); max-width: 23ch; }
.project-card:nth-child(3n+1) .project-card-title { font-size: clamp(2.5rem,5vw,5.8rem); }
.project-card-title a:hover,.project-detail-trigger,.project-detail-trigger:hover { color: var(--kgx-dark-accent); }
.project-detail-trigger:hover { border-bottom-color: var(--kgx-dark-accent); }
.project-card-summary,.project-meta-line { color: var(--kgx-paper); max-width: 62ch; }
#cong-trinh .btn-editorial-link { color: var(--kgx-paper); border-color: var(--kgx-dark-border-soft); }

/* Live service photography with the original accordion. */
.section-limestone { background-color: var(--kgx-dark-bg); }
.services-layout { display: grid; grid-template-columns: 1.1fr 1fr; gap: 0 6vw; }
.services-layout > div:first-child { display: contents; }
.services-layout .section-eyebrow,.services-layout .section-heading,.services-layout .section-lead { grid-column: 1/-1; }
.services-layout .section-lead { color: var(--kgx-dark-muted-soft); margin-bottom: 48px; }
.services-sticky-card { padding: 0; border: 0; background: none; }
.services-preview-frame { aspect-ratio: 5/4; margin: 0; }
.services-preview-caption { padding: 22px 0; }
.services-list,.service-item { border-color: var(--kgx-dark-line); }
.services-preview-code,.service-item.expanded .service-name,.service-trigger:hover .service-name,.service-icon { color: var(--kgx-dark-accent); }
.service-trigger { color: var(--kgx-paper); }
.service-name { font-size: clamp(1.55rem,2.4vw,3rem); font-weight: 400; letter-spacing: -.035em; }
.services-preview-caption p,.service-panel p { color: var(--kgx-dark-muted-soft); }

/* Studio profile and construction timeline. */
.about-grid { grid-template-columns: 1.15fr 1fr; align-items: center; gap: 32px 7vw; }
.about-grid::before { content: ""; grid-area: 1/1/3/2; height: clamp(440px,48vw,720px); background: var(--detail) center / cover; }
.about-grid .section-eyebrow,#lien-he .section-eyebrow { color: var(--kgx-dark-accent); }
.about-grid > div { align-self: end; }
.about-essay { align-self: start; }
.philosophy-ledger { display: grid; grid-template-columns: 1fr; border: 0; }
.philosophy-cell,.philosophy-cell:first-child { display: grid; grid-template-columns: 1fr 2fr 2fr; gap: 22px; padding: 32px 0; border: 0; border-top: 1px solid var(--kgx-line); }
.philosophy-cell :is(h2,h3) { font-size: clamp(24px,2.4vw,42px); letter-spacing: -.035em; }
/* One column axis carries the drawings, consultation sheet and footer links. */
.section-dark:has(.factory-header-grid),#lien-he,.site-footer {
  --column: 37.2%;
  --spread: var(--column) minmax(0,1fr);
  --seam: 7%;
  background-color: var(--kgx-dark-deep);
  border-color: var(--kgx-dark-line);
}
.section-dark:has(.factory-header-grid) {
  position: relative; isolation: isolate;
}
.section-dark:has(.factory-header-grid)::before {
  content: ""; position: absolute; inset: 0 49% 0 0; z-index: -1;
  background: var(--process-photo,none) center 45% / cover;
  mask-image: linear-gradient(to right,black 20%,transparent 100%);
  opacity: .3;
}
.section-dark:has(.factory-header-grid)::after {
  content: ""; position: absolute; inset: 0; z-index: -1;
  background: linear-gradient(0deg,var(--kgx-dark-deep),transparent 42%,var(--kgx-dark-scrim));
}
.section-dark .container:has(.factory-header-grid),.contact-split {
  display: grid; grid-template-columns: var(--spread); column-gap: var(--seam); align-items: start;
}
.factory-header-grid { display: block; margin: 0; padding-top: 24px; }
.factory-header-grid .section-heading,.contact-split :is(.section-heading,.monograph-title) {
  max-width: 17ch; font-size: clamp(2.1rem,3.7vw,3.6rem); line-height: 1.12; text-wrap: balance;
}
.factory-lead,.contact-split .section-lead { margin: 24px 0 0; max-width: 43ch; font-size: 15.5px; color: var(--kgx-dark-muted-soft); }
.materials-strip { display: block; margin: 0; border: 0; border-bottom: 1px solid var(--kgx-dark-line); }
.materials-strip .material-cell {
  display: grid; grid-template-columns: clamp(72px,7vw,104px) minmax(0,1fr); align-items: center;
  column-gap: 2vw; border: 0; border-top: 1px solid var(--kgx-dark-line); padding: 24px 0;
}
.material-cell:not(:has(.stage-drawing)) { grid-template-columns: minmax(0,1fr); }
.stage-drawing { width: 100%; grid-row: 1/4; color: var(--kgx-dark-accent); }
.material-cell-label { letter-spacing: .14em; }
.material-cell strong { font-size: clamp(20px,1.8vw,26px); line-height: 1.28; font-weight: 400; letter-spacing: -.02em; text-wrap: balance; }
.material-cell p { font-size: 14.5px; text-wrap: pretty; color: var(--kgx-dark-muted-soft); }

/* The form sits on the same surface as the contact details. */
#lien-he { background-image: linear-gradient(90deg,var(--kgx-dark-grid-line) 1px,transparent 1px); background-size: 22% 100%; background-position: center; }
.contact-split > div:first-child { position: sticky; top: calc(var(--header-height) + 24px); }
.form-box { min-width: 0; padding: 0; border: 0; background: transparent; }
.form-sheet-header { border-top: 1px solid var(--kgx-dark-line); padding-block: 24px; }
.form-box-title { font-size: clamp(24px,2.2vw,42px); letter-spacing: -.035em; font-weight: 400; }
.field-input,.field-select,.field-textarea { border: 0; border-bottom: 1px solid var(--kgx-line-strong); font-size: 16px; padding-inline: 0; }
.footer-grid {
  grid-template-columns: calc(var(--column) + var(--seam) - 3%) 1fr 1.5fr 1fr; column-gap: 3%; align-items: start;
}
.footer-grid > * { min-width: 0; }
.footer-logo { width: min(68%,240px); margin: 0 0 20px; }
.footer-logo svg { width: 100%; height: auto; }
.footer-desc { max-width: 38ch; }
.footer-links { font-size: 14px; overflow-wrap: anywhere; }
.footer-col-title { letter-spacing: .14em; }
.show-all-row .btn-secondary,.btn-secondary { color: var(--kgx-paper); border-color: var(--kgx-dark-border-soft); }
.service-item.expanded .service-icon { color: var(--kgx-dark-accent); }
@media (max-width: 1024px) {
  :root { --gutter: 28px; }
}
@media (max-height: 760px) {
  .contact-split > div:first-child { position: static; }
}
@media (max-width: 960px) {
  .hero-grid { grid-template-rows: minmax(100svh,auto) auto auto; }
  .hero-manifesto > div:first-child { width: 100%; padding: 36svh var(--gutter) 36px; }
  .hero-caption-bar { grid-area: 2/1; width: 100%; margin: 0; flex-direction: row; align-items: center; justify-content: space-between; padding-inline: var(--gutter); }
  .hero-pillars { grid-area: 3/1; }
  .hero-grid::before { background: linear-gradient(0deg,var(--kgx-dark-deep) 3%,rgba(15,18,16,.72) 56%,transparent 77%,rgba(15,18,16,.9)); }
  .hero-grid::after { margin-inline: 68% 0; border-right: 0; height: 40%; }
  .hero-slide-panel { width: 100%; }
  .hero-img-frame:has([hidden])::before { width: 32%; right: 0; z-index: 1; opacity: 1; mask-image: linear-gradient(black 30%,transparent 55%); }
  .hero-img-frame::after { display: none; }
  .services-layout,.about-grid { grid-template-columns: minmax(0,1fr); }
  .contact-split > div:first-child { position: static; }
  .services-list { margin-top: 22px; }
  .services-preview-frame { aspect-ratio: 16/10; }
  .about-grid::before { grid-area: 2/1; height: 56vw; }
  .section-dark .container:has(.factory-header-grid),.contact-split { grid-template-columns: minmax(0,1fr); row-gap: 40px; }
  .factory-header-grid { padding: 0; }
  .section-dark:has(.factory-header-grid)::before { inset: 0 0 auto; height: 390px; mask-image: linear-gradient(black,transparent); }
  .factory-lead,.contact-split .section-lead { margin-top: 16px; max-width: 58ch; }
  .footer-grid { grid-template-columns: 1fr 1fr; gap: 28px; }
  .footer-grid > :last-child { grid-column: 1/-1; }
  .footer-grid > :first-child { grid-column: 1/-1; }
  .footer-logo { width: min(55%,220px); margin-bottom: 22px; }
}
@media (max-width: 768px) {
  :root { --gutter: 18px; }
  .hero-img-frame::before,.hero-grid::after { display: none; }
  .hero-title { font-size: clamp(2.45rem,11vw,4rem); line-height: 1.08; }
  .hero-lead { margin-top: 18px; line-height: 1.6; }
  .hero-cta-group { gap: 8px 18px; margin-top: 22px; }
  .eyebrow-row { flex-direction: column; align-items: start; gap: 4px; margin-bottom: 16px; }
  .eyebrow-row::before { margin-bottom: 10px; }
  .hero-caption-bar { flex-direction: column; align-items: start; gap: 12px; padding-block: 22px; border-inline: none; }
  .hero-caption-title { font-size: 18px; }
  .hero-pillars { padding-block: 18px; gap: 0; }
  .hero-pillar-item,.hero-pillar-item:first-child { display: grid; grid-template-columns: 34% 1fr; align-items: center; padding: 16px 0; }
  .pillar-label { grid-row: 1/3; }
  .pillar-val { font-size: 24px; margin: 0; }
  .section-heading { font-size: clamp(2.25rem,9vw,3.8rem); }
  .projects-grid { margin-inline: calc(-1 * var(--gutter)); gap: 14px; }
  .projects-grid .project-card:nth-child(n) { grid-column: 1/-1; min-height: clamp(480px,74svh,700px); }
  .project-card-body { padding: 84px var(--gutter) 28px; gap: 10px; }
  .project-card:nth-child(n) .project-card-title { font-size: clamp(1.85rem,8.4vw,3.2rem); line-height: 1.14; }
  .project-status-badge { top: 18px; left: var(--gutter); }
  .services-preview-frame { aspect-ratio: 1.15; }
  .philosophy-cell,.philosophy-cell:first-child { grid-template-columns: 1fr; gap: 8px; padding-block: 24px; }
  .about-grid::before { height: 90vw; }
  .factory-header-grid .section-heading,.contact-split :is(.section-heading,.monograph-title) { font-size: clamp(2rem,8.35vw,3rem); }
  .materials-strip .material-cell:has(.stage-drawing) { grid-template-columns: 58px minmax(0,1fr); column-gap: 14px; }
  .stage-drawing { grid-row: 1/3; }
  .material-cell p { grid-column: 1/-1; margin-top: 10px; }
  .material-cell strong { font-size: clamp(17px,5vw,20px); margin: 0; }
  .form-sheet-header { gap: 8px; }
  .footer-grid { gap: 26px 14px; }
  .footer-links { font-size: 14px; }
  .footer-grid > :nth-child(3) { grid-column: 1/-1; grid-row: 3; }
  .footer-grid > :last-child { grid-column: 2; grid-row: 2; }
}
@media (max-width: 360px) {
  .hero-title { font-size: 2.15rem; }
  .hero-manifesto > div:first-child { padding-top: 32svh; }
  .hero-lead { font-size: 14.5px; }
}
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: scroll()) {
    .site-header { animation: bar linear both; animation-timeline: scroll(root); animation-range: 0px 120px; }
    @keyframes bar { from { background-color: transparent; } to { background-color: var(--kgx-dark-bg); } }
  }
  .hero-slide-panel:not([hidden]) img,.services-preview-frame:not([hidden]) img { animation: settle 1.45s var(--ease-architectural) both; }
  .hero-title,.hero-caption-text:not([hidden]) { animation: arrive .75s var(--ease-architectural) both; }
  @supports (animation-timeline: view()) {
    .stage-drawing path:last-child {
      stroke-dasharray: 1;
      animation: trace-stage linear both; animation-timeline: view(); animation-range: entry 0% entry 100%;
    }
    .project-card-media img { animation: approach linear both; animation-timeline: view(); animation-range: entry 0% exit 100%; }
    .project-card-body,.about-grid::before,.philosophy-cell,.material-cell,.section-heading,.footer-logo {
      animation: arrive linear both; animation-timeline: view(); animation-range: entry 0% entry 32%;
    }
  }
}
@keyframes trace-stage { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes settle { from { transform: scale(1.07); } to { transform: scale(1); } }
@keyframes approach { from { scale: 1.08; } to { scale: 1; } }
@keyframes arrive { from { opacity: .32; transform: translateY(24px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .site-header { animation: none; }
  .project-card:hover .project-card-media img { transform: none; }
}

/* Shared dark surfaces. Keep paper as a text color and green for primary buttons. */
:root {
  color-scheme: dark;
  --primary-fill: var(--kgx-green);
  --kgx-ink: var(--kgx-dark-ink);
  --kgx-muted: var(--kgx-dark-muted-soft);
  --kgx-line: var(--kgx-dark-line);
  --kgx-line-subtle: var(--kgx-dark-line);
  --kgx-line-strong: var(--kgx-dark-border-soft);
  --kgx-vellum: var(--kgx-dark-bg);
  --kgx-limestone: var(--kgx-dark-bg);
  --kgx-limestone-deep: var(--kgx-dark-deep);
}
body { background: var(--kgx-dark-deep); color: var(--kgx-dark-ink); }
body:not(:has(.hero-section)) .site-header {
  margin-bottom: 0; animation: none; background: var(--kgx-dark-bg);
}
.nav-dropdown[hidden] { display: none !important; }
.nav-dropdown,.mobile-drawer,.subpage-folio-bar { background: var(--kgx-dark-bg); }
.nav-dropdown,.mobile-drawer,.subpage-folio-bar,.monograph-essay-grid,
.philosophy-ledger,.contact-split,.form-box,.monograph-spec-strip,.guide-list {
  --kgx-green: var(--kgx-dark-accent);
  --kgx-green-tint: var(--kgx-dark-accent-tint);
}
.aside-phone { color: var(--kgx-dark-accent); }
.btn-primary { --kgx-green: var(--primary-fill); }
.comparator-badge.before,.comparator-knob,.arch-placeholder-label,.btn-secondary:hover { color: var(--kgx-dark-deep); }
.italic-accent { color: var(--kgx-dark-accent); }
.nav-dropdown a:is(:hover,:focus-visible),.mobile-drawer-links a:focus-visible {
  background: var(--kgx-dark-accent-tint); color: var(--kgx-dark-accent);
}
:is(a,button,input,select,textarea,[tabindex]):focus-visible { outline: 2px solid var(--kgx-dark-accent); outline-offset: 3px; }
.project-status-badge { background: var(--kgx-dark-scrim); color: var(--kgx-paper); }
.form-box :is(input,textarea,select) {
  color: var(--kgx-paper); background: var(--kgx-dark-deep); border-color: var(--kgx-dark-border-soft);
}
.form-box select option { background: var(--kgx-dark-bg); color: var(--kgx-paper); }
.form-box :is(input,textarea)::placeholder { color: var(--kgx-dark-muted); opacity: 1; }
.form-box :is(input,textarea,select):focus {
  border-color: var(--kgx-dark-accent); background: var(--kgx-dark-bg); padding-inline: 8px;
}
.status-banner.visible.success { background: var(--kgx-dark-bg); border-color: var(--kgx-dark-accent); color: var(--kgx-paper); }
.status-banner.visible.error { background: var(--kgx-dark-bg); border-color: #E07A74; color: #FAD8D5; }
.channel-row a { overflow-wrap: anywhere; }
.monograph-title {
  font-size: clamp(2.45rem,5vw,5.8rem); letter-spacing: -.045em;
  line-height: 1.1; font-weight: 400; text-wrap: balance; overflow-wrap: anywhere;
}
.services-layout .monograph-title { grid-column: 1/-1; max-width: 20ch; }
.subpage-body:has(.services-layout),.subpage-body:has(.about-grid),.subpage-body:has(.monograph-header) {
  background-image: linear-gradient(90deg,var(--kgx-dark-grid-line) 1px,transparent 1px);
  background-size: 22% 100%; background-position: center;
}
.subpage-body .about-grid::before { content: none; }
.subpage-body .about-grid { align-items: end; }
.subpage-body .about-essay { align-self: end; }
.subpage-body .about-grid + .philosophy-ledger { margin-top: 64px; }
.monograph-essay-grid > * { min-width: 0; overflow-wrap: anywhere; }
.monograph-essay-grid article { max-width: 68ch; }
.monograph-essay-grid :is(.essay-p,.essay-list) { color: var(--kgx-dark-muted-soft); font-size: 17px; line-height: 1.85; }
.monograph-essay-grid :is(.essay-h2,.essay-h3) { font-weight: 500; line-height: 1.3; letter-spacing: -.025em; }
.monograph-aside-card { border-top: 2px solid var(--kgx-dark-accent); }
.sibling-nav-list a,.guide-list a { min-height: 40px; }

/* Use the actual cover as the first spread. Only projects have this plate. */
.subpage-body:has(.monograph-hero-plate) { padding-top: 0; }
.container:has(> .monograph-hero-plate) {
  display: grid; grid-template-columns: minmax(0,1fr); isolation: isolate;
}
.monograph-hero-plate,.container:has(> .monograph-hero-plate) > .monograph-header {
  grid-area: 1/1; aspect-ratio: auto; border: 0; position: relative;
}
.monograph-hero-plate { overflow: hidden; }
.monograph-hero-plate img { position: absolute; inset: 0; }
.monograph-hero-plate::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(0deg,var(--kgx-dark-deep),rgba(15,18,16,.66) 38%,transparent 85%),
              linear-gradient(90deg,rgba(15,18,16,.38),transparent 80%);
}
.container:has(> .monograph-hero-plate) > .monograph-header {
  display: flex; flex-direction: column; align-items: start; justify-content: end;
  gap: 20px; z-index: 1; min-height: clamp(520px,76svh,900px); padding: 16svh 4vw 4vw;
}
.monograph-header:has(~ .monograph-hero-plate) .monograph-title {
  color: var(--kgx-white); max-width: 22ch; font-size: clamp(2.6rem,5.6vw,6.2rem);
}
.monograph-header:has(~ .monograph-hero-plate) .monograph-summary-lead {
  color: var(--kgx-paper); max-width: 64ch;
}
.monograph-header:has(~ .monograph-hero-plate) .section-eyebrow { color: var(--kgx-paper); }
.monograph-spec-strip { border-top: 1px solid var(--kgx-dark-line); }
.monograph-spec-label { color: var(--kgx-dark-accent); }
.detail-gallery-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 36px 24px; }
.detail-gallery-figure:last-child:nth-child(odd) { grid-column: 1/-1; }
@media (min-width: 769px) {
  .detail-gallery-figure:last-child:nth-child(odd) .detail-gallery-item { aspect-ratio: 16 / 9; }
}
.detail-gallery-item img { transition: transform .7s var(--ease-architectural); }
@media (prefers-reduced-motion:no-preference) {
  .monograph-hero-plate img { animation: settle 1.45s var(--ease-architectural) both; }
  .monograph-header { animation: arrive .75s var(--ease-architectural) both; }
  .detail-gallery-item:hover img { transform: scale(1.03); }
}
@media (max-width: 768px) {
  .monograph-title,.monograph-header:has(~ .monograph-hero-plate) .monograph-title {
    font-size: clamp(2.15rem,9.5vw,3.6rem);
  }
  .monograph-hero-plate { margin-inline: -18px; }
  .monograph-hero-plate img { object-position: 53% center; }
  .container:has(> .monograph-hero-plate) > .monograph-header {
    min-height: max(490px,72svh); padding: 24svh 0 28px; gap: 14px;
  }
  .monograph-hero-plate::after {
    background: linear-gradient(0deg,var(--kgx-dark-deep),rgba(15,18,16,.72) 50%,transparent 94%);
  }
  .monograph-header,.monograph-essay-grid { gap: 24px; }
  .detail-gallery-grid { grid-template-columns: minmax(0,1fr); gap: 24px; }
  .monograph-aside-card { padding: 24px 18px; }
  .monograph-essay-grid :is(.essay-p,.essay-list) { font-size: 16px; }
  .subpage-folio-inner { padding-block: 12px; }
  .subpage-back-btn { min-height: 40px; }
  .subpage-breadcrumb { overflow-wrap: anywhere; }
}
`;
