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
