// Decorative axonometric drawings follow the four stages in the public renderer.
const plot = 'M6 57 47 37 111 60 71 82 Z';
const plan = 'M20 54 50 40 96 57 66 71 Z';
const roof = 'M20 21 50 7 96 24 66 38 Z';
const frame = 'M20 21V54M66 38V71M96 24V57M43 30V63M81 31V64M20 38 66 55 96 41';
const facade = 'M24 27V36L39 42V33ZM48 36V45L61 50V41ZM25 56V45L38 50V61M49 65V53L60 57V69M72 51V42L90 33V42Z';
const finish = 'M16 36 66 54 100 38V42L66 58 16 40ZM70 69V60L92 50V59M18 59V49M14 51Q9 50 14 39Q18 31 21 43Q25 53 14 51M100 60V47M99 50Q94 48 98 39Q103 33 105 44Q107 51 99 50';
const stages = [
  'M12 48 61 66M54 35 37 43M34 48 80 65M66 46 36 60M6 57V39M111 60V42M71 82V64M47 37V25',
  frame, frame + facade, frame + facade + finish
].map((lines, i) => `<svg aria-hidden="true" class="stage-drawing" viewBox="0 0 118 88" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-width="1.35">
  <path d="${plot}" opacity=".6"/>
  <path d="${i ? roof + plan : plan}" fill="currentColor" fill-opacity=".1"/>
  <path d="${lines}" pathLength="1"/>
</svg>`);

export function illustrateStages(page) {
  page = page.replace(
    /<section (?=class="(?:section-block|subpage-body) section-dark">\s*<div class="container">\s*<div class="factory-header-grid">)/,
    '<section id="qua-trinh-thi-cong" '
  );
  const cell = '<div class="material-cell">';
  const parts = page.split(cell);
  // Custom CMS sequences keep their text layout without mismatched illustrations.
  if (parts.length !== stages.length + 1) return page;
  return parts.map((part, i) => i ? cell + stages[i - 1] + part : part).join('');
}
