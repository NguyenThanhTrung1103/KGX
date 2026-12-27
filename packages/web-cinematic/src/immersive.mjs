// The public renderer owns the controls, captions, content and active slide.
// Derive only decorative backgrounds from its existing, same-origin assets.
export function immersive(page) {
  const fallback = page.match(/<img src="(\/media\/[a-f0-9-]+\/w\d+)"/)?.[1];
  const slides = [...page.matchAll(/data-hero-slide-panel="\d+"[^>]*><img src="(\/media\/[a-f0-9-]+\/w\d+)"/g)];
  const panes = slides.length < 3 ? '' : slides.map((_, index) => `
    .hero-img-frame:has([data-hero-slide-panel="${index}"]:not([hidden])) {
      --next: url("${slides[(index + 1) % slides.length][1]}");
      --last: url("${slides[(index + 2) % slides.length][1]}");
      --primary: 56%;
    }`).join('');
  const feature = slides.at(-1)?.[1] || fallback;
  return `:root { --detail: ${feature ? 'url("' + feature + '")' : 'none'}; }` + panes + layout;
}

const layout = `
/* Full-screen gallery. Keep the sticky bar and the original drawer geometry. */
:root { --kgx-dark-grid-line: rgba(244,241,234,.04); --gutter: max(5vw, (100vw - var(--container-max)) / 2 + 44px); }
.site-header {
  margin-bottom: calc(-1 * var(--header-height));
  background: var(--kgx-dark-scrim); backdrop-filter: none;
}
.header-inner { border-color: var(--kgx-dark-line); }
.brand-logo { filter: brightness(0) invert(1); }
.header-inner .nav-link, .header-inner .mobile-menu-btn { color: var(--kgx-paper); }
.header-inner .mobile-menu-btn { border-color: var(--kgx-dark-border-soft); }
.header-inner .nav-link:is(:hover,[aria-current=page],[aria-expanded=true]) { border-color: var(--kgx-dark-accent); }
@supports (animation-timeline: scroll()) {
  .site-header { animation: bar linear both; animation-timeline: scroll(root); animation-range: 0px 120px; }
  @keyframes bar { from { background-color: transparent; } to { background-color: var(--kgx-dark-bg); } }
}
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
.hero-grid::after {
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

/* A light interlude, then a construction timeline. */
.about-grid { grid-template-columns: 1.15fr 1fr; align-items: center; gap: 32px 7vw; }
.about-grid::before { content: ""; grid-area: 1/1/3/2; height: clamp(440px,48vw,720px); background: var(--detail) center / cover; }
.about-grid .section-eyebrow,#lien-he .section-eyebrow { color: var(--kgx-green); }
.about-grid > div { align-self: end; }
.about-essay { align-self: start; }
.philosophy-ledger { display: grid; grid-template-columns: 1fr; border: 0; }
.philosophy-cell,.philosophy-cell:first-child { display: grid; grid-template-columns: 1fr 2fr 2fr; gap: 22px; padding: 32px 0; border: 0; border-top: 1px solid var(--kgx-line); }
.philosophy-cell h3 { font-size: clamp(24px,2.4vw,42px); letter-spacing: -.035em; }
.section-dark { background-color: var(--kgx-green-deep); }
.factory-header-grid { grid-template-columns: 1.6fr 1fr; }
.materials-strip { gap: 24px; border: 0; }
.material-cell,.material-cell:first-child { padding: 28px 0 0; position: relative; border: 0; border-top: 1px solid var(--kgx-dark-border-soft); }
.material-cell::before { content: ""; position: absolute; top: -4px; width: 8px; height: 8px; background: var(--kgx-dark-accent); }
.material-cell strong { font-size: clamp(20px,1.8vw,32px); font-weight: 400; }
.material-cell p,.factory-lead { color: var(--kgx-dark-muted-soft); }

/* Consultation sheet and colophon. */
#lien-he { background: var(--kgx-limestone); }
.contact-split { grid-template-columns: 1fr 1.15fr; gap: 6vw; }
.contact-split > div:first-child { position: sticky; top: calc(var(--header-height) + 24px); }
.form-box { border: 0; border-top: 4px solid var(--kgx-green); background: var(--kgx-paper); }
.form-box-title { font-size: clamp(24px,2.2vw,42px); letter-spacing: -.035em; font-weight: 400; }
.field-input,.field-select,.field-textarea { border: 0; border-bottom: 1px solid var(--kgx-line-strong); font-size: 16px; padding-inline: 0; }
.site-footer { background-color: var(--kgx-dark-deep); }
.footer-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }
.footer-grid > :first-child { grid-column: 1/-1; display: flex; gap: 6vw; align-items: center; padding-bottom: 40px; border-bottom: 1px solid var(--kgx-dark-line); }
.footer-logo { width: min(44vw,560px); margin: 0; }
.footer-logo svg { width: 100%; height: auto; }
.footer-links { font-size: 16px; overflow-wrap: anywhere; }
.show-all-row .btn-secondary { color: var(--kgx-paper); border-color: var(--kgx-dark-border-soft); }
.service-item.expanded .service-icon { color: var(--kgx-dark-accent); }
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
  .contact-split,.services-layout,.factory-header-grid,.about-grid { grid-template-columns: minmax(0,1fr); }
  .contact-split > div:first-child { position: static; }
  .services-list { margin-top: 22px; }
  .services-preview-frame { aspect-ratio: 16/10; }
  .about-grid::before { grid-area: 2/1; height: 56vw; }
  .materials-strip { grid-template-columns: 1fr 1fr; }
  .footer-grid { grid-template-columns: 1fr 1fr; }
  .footer-grid > :last-child { grid-column: 1/-1; }
  .footer-grid > :first-child { display: block; }
  .footer-logo { margin-bottom: 22px; }
}
@media (max-width: 768px) {
  :root { --gutter: 18px; }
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
  .materials-strip { grid-template-columns: 1fr; border-left: 1px solid var(--kgx-dark-border-soft); gap: 0; }
  .material-cell,.material-cell:first-child { border: 0; padding: 0 0 26px 24px; }
  .material-cell::before { left: -4px; top: 6px; }
  .contact-split { gap: 40px; }
  .form-box { margin-inline: -18px; padding: 32px 18px; }
  .footer-logo { width: 78%; }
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
  .hero-slide-panel:not([hidden]) img,.services-preview-frame:not([hidden]) img { animation: settle 1.45s var(--ease-architectural) both; }
  .hero-title,.hero-caption-text:not([hidden]) { animation: arrive .75s var(--ease-architectural) both; }
  @supports (animation-timeline: view()) {
    .project-card-media img { animation: approach linear both; animation-timeline: view(); animation-range: entry 0% exit 100%; }
    .project-card-body,.about-grid::before,.philosophy-cell,.material-cell,.section-heading,.footer-logo {
      animation: arrive linear both; animation-timeline: view(); animation-range: entry 0% entry 32%;
    }
  }
}
@keyframes settle { from { transform: scale(1.07); } to { transform: scale(1); } }
@keyframes approach { from { scale: 1.08; } to { scale: 1; } }
@keyframes arrive { from { opacity: .32; transform: translateY(24px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .site-header { animation: none; }
  .project-card:hover .project-card-media img { transform: none; }
}
`;
