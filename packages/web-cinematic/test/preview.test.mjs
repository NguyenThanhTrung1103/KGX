import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';

const host = 'https://stagingv2.khonggianxanh79.io.vn';
const html = '<html><head><style>body{}</style></head><body><button>Menu</button><img src="/media/test/w480"><script nonce="test">form()</script></body></html>';
const env = { STAGING: { fetch: async req => {
  assert.equal(new URL(req.url).origin, 'https://staging.khonggianxanh79.io.vn');
  assert.equal(req.headers.has('cookie'), false);
  assert.equal(req.headers.has('authorization'), false);
  if (req.method === 'POST') return new Response(await req.text(), { status: 201 });
  return new Response(html, { headers: { 'Content-Type':'text/html', 'Content-Security-Policy':"script-src 'nonce-test'" } });
} } };
for (const theme of ['a','b']) test('Preserve SSR, CSP and controls for '+theme, async () => {
  const r = await worker.fetch(new Request(host+'/?theme='+theme, { headers: {cookie:'theme=old',authorization:'test'} }), env);
  assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal(r.headers.get('content-security-policy'),"script-src 'nonce-test'");
  const body = await r.text();
  assert.ok(body.includes('data-cinematic="'+theme+'"'));
  assert.equal(body.replace(' data-cinematic="'+theme+'"','').replace(/<style data-v2>[^]*?<\/style>/,''), html);
});
test('Block non-public requests before reaching the binding', async () => {
  for (const path of ['/admin','/api/v1/admin/imports','/media/../admin','/api/v1/public/leads']) {
    assert.equal((await worker.fetch(new Request(host+path), {})).status,404);
  }
  assert.equal((await worker.fetch(new Request(host+'/',{method:'POST'}),{})).status,404);
});
test('Only forward same-origin form posts once', async () => {
  const post = origin => worker.fetch(new Request(host+'/api/v1/public/leads',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'}),env);
  assert.equal((await post('https://example.com')).status,403);
  assert.equal((await post(host)).status,201);
});
for (const path of ['/gioi-thieu','/dich-vu','/lien-he','/du-an/mau-nha-pho-hien-dai-mat-tien-vom','/chuyen-muc/bai-viet']) {
  test('A uses the shared dark theme, B keeps original SSR at '+path, async () => {
    for (const cookie of ['', 'kgx_preview=a','kgx_preview=b']) {
      const response = await worker.fetch(new Request(host+path,{headers:{cookie}}),env);
      const body = await response.text();
      if (cookie === 'kgx_preview=b') {
        assert.equal(body,html);
      } else {
        assert.match(body, /data-cinematic="a"/);
        assert.ok(body.includes('.monograph-hero-plate'));
        assert.ok(body.includes('.nav-dropdown'));
        assert.equal(body.replace(' data-cinematic="a"','').replace(/<style data-v2>[^]*?<\/style>/,''),html);
      }
    }
  });
}
test('Explicit theme on a deep link wins over the last preview choice',async()=>{
  for (const theme of ['a','b']) {
    const r=await worker.fetch(new Request(host+'/lien-he?theme='+theme,{headers:{cookie:'kgx_preview='+(theme==='a'?'b':'a')}}),env);
    assert.ok(r.headers.get('set-cookie')?.startsWith('kgx_preview='+theme+';'));
    assert.equal((await r.text()).includes('data-cinematic="a"'),theme==='a');
  }
});
test('Preserve Cloudflare client metadata required by the staging rate limiter', async () => {
  const request = new Request(host, {headers:{'CF-Connecting-IP':'192.0.2.1','X-Forwarded-For':'192.0.2.5'}});
  await worker.fetch(request,{STAGING:{async fetch(req) {
    assert.equal(req.headers.get('CF-Connecting-IP'),'192.0.2.1');
    assert.equal(req.headers.get('X-Forwarded-For'),null);
    return new Response('');
  }}});
});
test('Mobile caption links retain a usable touch target', async () => {
  const { styles } = await import('../src/styles.mjs');
  assert.match(styles, /\.hero-caption-title\s*\{[^}]*min-height: 40px/);
});
test('Theme selection persists on filters, only hero sizing changes', async () => {
  const image = '<img src="/media/test/w1600" sizes="50vw" alt="Công trình">';
  const page = '<html><head></head><body><div class="hero-slide-panel" data-hero-slide-panel="0">'+image+'</div>'+image+'</body></html>';
  let query;
  const service = {STAGING:{async fetch(req) {
    query = new URL(req.url).search;
    return new Response(page,{headers:{'content-type':'text/html'}});
  }}};
  const b = await worker.fetch(new Request(host+'/?theme=b'),service);
  const cookie = b.headers.get('set-cookie').split(';')[0];
  const next = await worker.fetch(new Request(host+'/?category=can-ho',{headers:{cookie}}),service);
  assert.equal(query,'?category=can-ho');
  const body = await next.text();
  assert.ok(body.includes('data-cinematic="b"'));
  assert.ok(body.includes(image.replace('50vw','100vw')+'</div>'+image));
});

test('Only A receives the immersive layout, including sections beyond the hero', async () => {
  for (const theme of ['a','b']) {
    const body = await (await worker.fetch(new Request(host+'/?theme='+theme), env)).text();
    for (const selector of ['.site-header', '.services-layout', '.about-grid', '.materials-strip', '.contact-split', '.site-footer']) {
      assert.equal(body.includes(selector), theme === 'a', selector);
    }
    assert.match(body,/prefers-reduced-motion/);
  }
});

test('Decorative panes follow the active slide and reuse only supplied media paths', async () => {
  const { immersive } = await import('../src/immersive.mjs');
  const images = ['aa','bb','cc','dd'].map((id,i) =>
    `<div data-hero-slide-panel="${i}"${i ? ' hidden' : ''}><img src="/media/${id}/w1600"></div>`);
  const css = immersive(images.join(''));
  assert.match(css,/panel="3"[^}]*--next: url\("\/media\/aa\/w1600"\)/);
  assert.doesNotMatch(immersive(images[0]), /--primary:/);
  assert.doesNotMatch(immersive('<img src="https://example.com/image">'), /example.com/);
});

test('Only A illustrates the four construction stages without changing their content', async () => {
  const cells = Array.from({length:4}, (_,i) => `<div class="material-cell"><strong>Stage ${i}</strong></div>`).join('');
  const page = html.replace('<body>', '<body><div class="materials-strip">'+cells+'</div>');
  for (const theme of ['a','b']) {
    const response = await worker.fetch(new Request(host+'/?theme='+theme), {
      STAGING: {fetch: async () => new Response(page,{headers:{'content-type':'text/html'}})}
    });
    const body = (await response.text()).split('<body>')[1];
    assert.equal(body.match(/<svg aria-hidden="true"/g)?.length ?? 0, theme==='a'?4:0);
    assert.equal(body.replace(/<svg[^]*?<\/svg>/g,''),page.split('<body>')[1]);
  }
});

test('The process anchor targets only the timeline and custom steps keep their text', async () => {
  const { illustrateStages } = await import('../src/construction.mjs');
  const custom = '<section class="section-block section-dark"><div class="container"><div class="factory-header-grid">Process</div><div class="material-cell">Custom</div></div></section>';
  assert.equal(illustrateStages(custom),custom.replace('<section ', '<section id="qua-trinh-thi-cong" '));
  assert.equal(illustrateStages('<section class="subpage-body section-dark" data-comparator="true">'),'<section class="subpage-body section-dark" data-comparator="true">');
});

test('Only A upgrades sizes for full-width cards, project covers and odd gallery plates', async () => {
  const makeCard = id => `<article class="project-card span-6"><a href="/du-an/${id}"><div class="project-card-media"><img src="/media/${id}/w1600" sizes="(max-width: 768px) 100vw, 50vw"></div></a><div class="project-card-body"><h3>${id}</h3></div></article>`;
  const makeFig = id => `<figure class="detail-gallery-figure"><a class="detail-gallery-item" href="/media/${id}/w2400"><img src="/media/${id}/w1600" sizes="(max-width: 768px) 100vw, 50vw"></a></figure>`;
  const fixture = (galleryCount) =>
    `<html><head></head><body>` +
    `<div class="monograph-hero-plate"><img src="/media/cover/w1600" sizes="(max-width: 768px) 100vw, 50vw"></div>` +
    `<div class="projects-grid">${[0, 1, 2, 3, 4].map(i => makeCard(`c${i}`)).join('')}</div>` +
    `<div class="detail-gallery-grid">${Array.from({ length: galleryCount }, (_, i) => makeFig(`g${i}`)).join('')}</div>` +
    `</body></html>`;

  const sizesFor = (body, id) => body.match(new RegExp(`src="/media/${id}/w1600" sizes="([^"]+)"`))?.[1];

  const oddA = await (await worker.fetch(new Request(host + '/?theme=a'), {
    STAGING: { fetch: async () => new Response(fixture(3), { headers: { 'content-type': 'text/html' } }) }
  })).text();
  assert.equal(sizesFor(oddA, 'cover'), '100vw');
  assert.equal(sizesFor(oddA, 'c0'), '100vw');
  assert.equal(sizesFor(oddA, 'c1'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(oddA, 'c2'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(oddA, 'c3'), '100vw');
  assert.equal(sizesFor(oddA, 'c4'), '100vw');
  assert.equal(sizesFor(oddA, 'g0'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(oddA, 'g1'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(oddA, 'g2'), '100vw');

  const evenA = await (await worker.fetch(new Request(host + '/?theme=a'), {
    STAGING: { fetch: async () => new Response(fixture(4), { headers: { 'content-type': 'text/html' } }) }
  })).text();
  assert.equal(sizesFor(evenA, 'g3'), '(max-width: 768px) 100vw, 50vw');

  const b = await (await worker.fetch(new Request(host + '/?theme=b'), {
    STAGING: { fetch: async () => new Response(fixture(3), { headers: { 'content-type': 'text/html' } }) }
  })).text();
  assert.equal(sizesFor(b, 'cover'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(b, 'c0'), '(max-width: 768px) 100vw, 50vw');
  assert.equal(sizesFor(b, 'g2'), '(max-width: 768px) 100vw, 50vw');
});

test('Header stays opaque without scroll-timeline motion, mobile hero drops seam, odd gallery uses 16/9 on desktop', async () => {
  const { immersive } = await import('../src/immersive.mjs');
  const css = immersive(html);
  assert.match(css, /\.site-header\s*\{[^}]*background:\s*var\(--kgx-dark-bg\)/);
  assert.doesNotMatch(css, /\.site-header\s*\{[^}]*var\(--kgx-dark-scrim\)/);
  const motionStart = css.indexOf('@media (prefers-reduced-motion: no-preference)');
  const scrollAnimStart = css.indexOf('@supports (animation-timeline: scroll())');
  assert.ok(motionStart !== -1 && scrollAnimStart > motionStart, 'scroll-timeline header animation must be inside prefers-reduced-motion: no-preference');
  assert.match(css, /@media \(max-width: 768px\)[\s\S]*?\.hero-img-frame::before,\.hero-grid::after\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css, /@media \(min-width: 769px\)[\s\S]*?\.detail-gallery-figure:last-child:nth-child\(odd\)\s+\.detail-gallery-item\s*\{\s*aspect-ratio:\s*16\s*\/\s*9;\s*\}/);
  assert.match(immersive(html, { processPhoto: 'https://evil.example/x.jpg' }), /--process-photo:\s*none/);
});

test('Subpages with construction timeline share the second homepage slide as --process-photo', async () => {
  const { resetProcessPhotoCache } = await import('../src/worker.mjs');
  resetProcessPhotoCache();
  const homePage = '<html><head></head><body>' +
    '<div data-hero-slide-panel="0"><img src="/media/aaaa1111/w1600"></div>' +
    '<div data-hero-slide-panel="1" hidden><img src="/media/bbbb2222/w1600"></div>' +
    '</body></html>';
  const aboutPage = '<html><head></head><body><section class="subpage-body section-dark"><div class="container"><div class="factory-header-grid">Process</div></div></section></body></html>';
  const servicesPage = '<html><head></head><body><img src="/media/cccc3333/w1600"><section class="subpage-body section-dark"><div class="container"><div class="factory-header-grid">Process</div></div></section></body></html>';

  let homeFetches = 0;
  const subEnv = {
    STAGING: {
      fetch: async req => {
        const p = new URL(req.url).pathname;
        if (p === '/') {
          homeFetches += 1;
          if (req.headers.get('cf-connecting-ip') !== '192.0.2.9') return new Response('', { status: 503 });
          return new Response(homePage, { headers: { 'content-type': 'text/html' } });
        }
        if (p === '/gioi-thieu') return new Response(aboutPage, { headers: { 'content-type': 'text/html' } });
        if (p === '/dich-vu') return new Response(servicesPage, { headers: { 'content-type': 'text/html' } });
        return new Response('', { status: 404 });
      }
    }
  };

  const aboutBody = await (await worker.fetch(new Request(host + '/gioi-thieu?theme=a', { headers: { 'CF-Connecting-IP': '192.0.2.9' } }), subEnv)).text();
  assert.match(aboutBody, /--process-photo:\s*url\("\/media\/bbbb2222\/w1600"\)/);
  assert.equal(homeFetches, 1);

  const servicesBody = await (await worker.fetch(new Request(host + '/dich-vu?theme=a', { headers: { 'CF-Connecting-IP': '192.0.2.9' } }), subEnv)).text();
  assert.match(servicesBody, /--process-photo:\s*url\("\/media\/bbbb2222\/w1600"\)/);
  assert.equal(homeFetches, 1, 'should reuse cached process photo without refetching homepage');
});

test('Theme A enforces high-contrast focus, secondary hover, banners, dropdown hidden and aligned gutter', async () => {
  const { immersive } = await import('../src/immersive.mjs');
  const css = immersive(html);
  assert.match(css, /:is\(a,button,input,select,textarea,\[tabindex\]\):focus-visible\s*\{[^}]*--kgx-dark-accent/);
  assert.match(css, /\.btn-secondary:hover\s*\{\s*color:\s*var\(--kgx-dark-deep\)/);
  assert.match(css, /\.aside-phone\s*\{\s*color:\s*var\(--kgx-dark-accent\)/);
  assert.match(css, /\.status-banner\.visible\.error\s*\{[^}]*#E07A74/);
  assert.match(css, /\.nav-dropdown\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /--gutter:\s*max\(44px,\s*\(100vw - var\(--container-max\)\) \/ 2 \+ 44px\)/);
  assert.match(css, /@media \(max-height: 760px\)/);
  assert.match(css, /\.hero-grid:has\(\[data-hero-slide-panel="2"\]\)::after/);
  assert.match(css, /\.about-grid::before\s*\{\s*display:\s*none;\s*\}/);
});

test('Theme B removes dead Theme A selectors and keeps mobile pillar lines visible', async () => {
  const { styles } = await import('../src/styles.mjs');
  assert.doesNotMatch(styles, /\[data-cinematic=a\]/);
  assert.match(styles, /\[data-cinematic=b\] \.hero-pillars\s*\{[^}]*--kgx-line-subtle:\s*var\(--kgx-dark-line\)/);
});

test('Worker supports HEAD, trailing-slash 301, 304 passthrough and single check when home lacks 2 slides', async () => {
  const { resetProcessPhotoCache } = await import('../src/worker.mjs');
  resetProcessPhotoCache();

  const headRes = await worker.fetch(new Request(host + '/?theme=a', { method: 'HEAD' }), env);
  assert.equal(headRes.status, 200);

  const slashRes = await worker.fetch(new Request(host + '/gioi-thieu/?theme=a'), env);
  assert.equal(slashRes.status, 301);
  assert.equal(slashRes.headers.get('location'), '/gioi-thieu?theme=a');

  const notMod = await worker.fetch(new Request(host + '/?theme=a'), {
    STAGING: { fetch: async () => new Response(null, { status: 304, headers: { 'content-type': 'text/html' } }) }
  });
  assert.equal(notMod.status, 304);

  let homeCalls = 0;
  const oneSlideEnv = {
    STAGING: {
      fetch: async req => {
        const p = new URL(req.url).pathname;
        if (p === '/') {
          homeCalls += 1;
          return new Response('<html><head></head><body><div data-hero-slide-panel="0"><img src="/media/aaaa1111/w1600"></div></body></html>', { headers: { 'content-type': 'text/html' } });
        }
        return new Response('<html><head></head><body><div class="factory-header-grid"></div></body></html>', { headers: { 'content-type': 'text/html' } });
      }
    }
  };
  await worker.fetch(new Request(host + '/gioi-thieu?theme=a'), oneSlideEnv);
  await worker.fetch(new Request(host + '/dich-vu?theme=a'), oneSlideEnv);
  assert.equal(homeCalls, 1, 'must stop retrying homepage when fewer than 2 slides exist');
});
