// Layered after the public SSR styles. Keep the original controls and slide markup.
export const styles = `
.hero-section { --edge: max(44px, (100vw - var(--container-max)) / 2 + 44px); }
.hero-grid {
  grid-template-columns: minmax(0,1fr);
  max-width: none;
  isolation: isolate;
}
.hero-manifesto, .hero-plate-col { display: contents; }
.hero-manifesto > div:first-child { grid-area: copy; min-width: 0; }
.hero-img-frame { grid-area: photo; min-height: 0; aspect-ratio: auto; }
.hero-img-frame > * { position: absolute; inset: 0; }
.hero-img-frame img { object-position: 56% 50%; }
.hero-caption-bar { grid-area: legend; padding: 22px var(--edge); }
.hero-pillars { grid-area: facts; padding: 32px var(--edge); }
.hero-pillar-item:not(:first-child) { padding-left: 3vw; }
.hero-title { text-wrap: balance; line-height: 1.06; letter-spacing: -.045em; }
.hero-lead { text-wrap: pretty; }
.eyebrow-row { align-items: center; gap: 12px; justify-content: flex-start; border: 0; padding: 0; }
.eyebrow-row::before { content: ''; width: 36px; height: 1px; background: currentColor; }
.eyebrow-row span + span { border-left: 1px solid currentColor; padding-left: 12px; }

/* B — a broad photograph under a two-column editorial masthead. */
[data-cinematic=b] .hero-grid {
  grid-template-areas: 'copy' 'photo' 'legend' 'facts';
  grid-template-rows: auto clamp(400px,54svh,760px) auto auto;
}
[data-cinematic=b] .hero-manifesto > div:first-child {
  display: grid; grid-template-columns: 1.5fr 1fr; align-items: end;
  column-gap: 6vw; padding: 48px var(--edge);
}
[data-cinematic=b] .hero-title {
  grid-area: 2 / 1 / 4 / 2; color: var(--kgx-green-deep);
  font-size: clamp(3rem,4.6vw,5.6rem);
}
[data-cinematic=b] .eyebrow-row { color: var(--kgx-green); grid-column: 1 / -1; }
[data-cinematic=b] .hero-lead { margin: 0; }
[data-cinematic=b] .hero-img-frame { margin-inline: var(--edge); }
[data-cinematic=b] .hero-caption-bar { border: 0; }
[data-cinematic=b] .hero-pillars {
  background: var(--kgx-dark-bg); --kgx-ink: var(--kgx-paper);
  --kgx-muted: var(--kgx-dark-muted-soft); --kgx-line: var(--kgx-dark-line);
  --kgx-line-subtle: var(--kgx-dark-line);
}
[data-cinematic=b] .pillar-label { color: var(--kgx-dark-accent); }
.section-heading { letter-spacing: -.035em; text-wrap: balance; }
@media (min-width: 961px) {
  [data-cinematic=b] .project-card { grid-column: span 6; }
  [data-cinematic=b] .project-card:nth-child(even) { margin-top: 64px; }
}
@media (max-width: 1024px) {
  .hero-section { --edge: 28px; }
}
@media (max-width: 960px) {
  [data-cinematic=b] .hero-manifesto > div:first-child { display: block; padding-block: 32px; }
  [data-cinematic=b] .hero-lead { margin-top: 18px; }
  [data-cinematic=b] .hero-grid {
    grid-template-areas: 'photo' 'copy' 'legend' 'facts';
    grid-template-rows: clamp(200px,32svh,420px) auto auto auto;
  }
  [data-cinematic=b] .hero-img-frame { margin: 0; }
}
@media (max-width: 768px) {
  .hero-section { --edge: 18px; }
  .hero-pillar-item:not(:first-child) { padding-left: 0; }
  .hero-caption-bar { gap: 16px; }
  .hero-caption-title { font-size: 18px; display: flex; align-items: center; min-height: 40px; }
  .hero-cta-group { gap: 10px 18px; margin-top: 20px; }
  .hero-lead { margin-top: 16px; line-height: 1.6; }
  .eyebrow-row { display: block; margin-bottom: 16px; }
  .eyebrow-row span { display: block; }
  .eyebrow-row span + span { border: 0; padding: 0; margin-top: 4px; }
  .hero-section .hero-grid .hero-title { font-size: clamp(2.25rem,9.8vw,3.6rem); line-height: 1.1; }
  [data-cinematic=b] .hero-caption-bar { border-top: 1px solid var(--kgx-line); }
}
@media (prefers-reduced-motion: no-preference) {
  .hero-slide-panel:not([hidden]) img { animation: focus-in 1.5s var(--ease-architectural) both; }
  .hero-manifesto > div:first-child { animation: rise .75s var(--ease-architectural) both; }
  @supports (animation-timeline: view()) {
    .project-card, .section-heading { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% entry 25%; }
    .hero-img-frame .hero-slide-panel { animation: drift linear both; animation-timeline: view(); animation-range: exit 0% exit 100%; }
  }
}
@keyframes focus-in { from { transform: scale(1.055); } to { transform: scale(1); } }
@keyframes rise { from { opacity: .2; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes drift { to { transform: scale(1.09) translateY(4%); } }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .project-card:hover .project-card-media img { transform: none; }
}
`;
