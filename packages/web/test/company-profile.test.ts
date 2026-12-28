// Nội dung công ty mặc định phải khớp giấy đăng ký doanh nghiệp, không chứa tuyên bố chưa có căn cứ hay dữ liệu cá nhân.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { createMenuArticleHandler, createSeoHandlers, createSsrHandlers } from '../src/ssr/public-pages.ts';

const img = (id: string, alt: string) => ({ id, alt, variants: [{ profile: 'w960', url: `/media/${id}`, width: 960, height: 640 }] });
const card = {
  id: 'p1', projectCode: 'KGX-1', slug: 'nha-pho', title: 'Nhà phố', summary: 'Tóm tắt',
  category: { code: 'nha-pho', label: 'Nhà phố' }, services: ['thi-cong'], cover: img('a', 'Mặt tiền')
};
const service = {
  async listCategories() { return { items: [] }; },
  async getHomepage() { return { sections: [], featuredProjects: [], estimatorEnabled: false }; },
  async listPublicProjects() { return { items: [card], nextCursor: null }; },
  async getPublicProjectBySlug() {
    return {
      ...card, location: null, areaM2: null, completionYear: null, conditionLabel: 'Đang thi công',
      body: { schemaVersion: 1, blocks: [{ type: 'heading2', text: 'Phần móng' }, { type: 'paragraph', text: 'Nội dung' }] },
      climateConcept: null, materials: null, seoTitle: null, seoDescription: null, related: [],
      media: [
        { usage: 'COVER', sortOrder: 0, asset: img('a', 'Mặt tiền') },
        { usage: 'GALLERY', sortOrder: 0, asset: img('b', 'Mặt tiền') },
        { usage: 'GALLERY', sortOrder: 1, asset: img('c', 'Hố móng') }
      ]
    };
  }
};
const app = createApp({ logSink: { write: () => {} }, ssrHandlers: createSsrHandlers(service as never) });
const get = async (path: string) => {
  const res = await app.request(path);
  assert.equal(res.status, 200, path);
  return res.text();
};

test('public pages show registered company facts and no unsupported claims or owner personal data', async () => {
  for (const path of ['/', '/gioi-thieu', '/dich-vu', '/lien-he']) {
    const html = await get(path);
    assert.ok(html.includes('4201976007'), `${path} shows the business code`);
    assert.ok(html.includes('Công ty TNHH Tư vấn Thiết kế Giám sát &amp; Xây dựng Không Gian Xanh'), path);
    assert.doesNotMatch(html, /2\.500|2011|Cổ phần|Vũng Tàu|Đà Nẵng|Hồ Chí Minh|chuẩn E0|<blockquote/i, path);
    assert.doesNotMatch(html, /căn cước|vốn điều lệ|chủ sở hữu/i, path);
  }
  const about = await get('/gioi-thieu');
  assert.ok(about.includes('4201976007') && about.includes('147 Hương Lộ Ngọc Hiệp') && about.includes('KTĐC Đất Lành'));
  assert.ok(!about.includes('đăng ký lần đầu'));
  assert.ok(about.includes('section-process-light'));
  assert.ok((await get('/dich-vu')).includes('section-process-light'));
  assert.ok((await get('/')).includes('section-block section-dark'));
  assert.ok((await get('/lien-he')).includes('tel:0937177792'));
});

test('project page hides empty facts, shows status and captions, and does not repeat the cover photo', async () => {
  const html = await get('/du-an/nha-pho');
  assert.ok(!html.includes('Đang cập nhật'));
  assert.ok(html.includes('Đang thi công'));
  assert.ok(html.includes('<figcaption>Hố móng</figcaption>'));
  assert.ok(!html.includes('<figcaption>Mặt tiền</figcaption>'));
  assert.ok(html.includes('<h2 class="essay-h2">Phần móng</h2>'));
});

test('default navigation follows DESIGN.md, has no dead links and no public admin link', async () => {
  const html = await get('/');
  for (const label of ['Trang chủ', 'Giới thiệu', 'Dịch vụ', 'Công trình', 'Liên hệ']) assert.ok(html.includes(`>${label}<`), label);
  assert.ok(!html.includes('/chuyen-muc/'), 'default menu must not link to articles that do not exist');
  assert.ok(!html.includes('href="/admin"'));
  assert.ok(html.includes('rel="icon"') && html.includes('property="og:image"'));
  assert.ok(!html.includes('KGX-1'), 'internal project code stays internal');
  const links = new Set([...html.matchAll(/href="(\/[^"#]*)/g)].map(m => m[1]!.replaceAll('&amp;', '&')));
  for (const link of links) await get(link);
});

test('browsers get a friendly error page while API clients keep the JSON envelope', async () => {
  const page = await app.request('/khong-co', { headers: { Accept: 'text/html' } });
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type') ?? '', /text\/html/);
  assert.match(page.headers.get('content-security-policy') ?? '', /script-src 'self' 'nonce-/);
  assert.ok((await page.text()).includes('Không tìm thấy trang này'));
  for (const path of ['/khong-co', '/api/v1/khong-co']) {
    const res = await app.request(path, path.startsWith('/api') ? { headers: { Accept: 'text/html' } } : {});
    assert.equal(res.status, 404);
    assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'NOT_FOUND');
  }
});

test('staging host is kept out of search engines, other hosts are not', async () => {
  assert.equal((await app.request('https://staging.example.vn/')).headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await app.request('https://example.vn/')).headers.get('x-robots-tag'), null);
});

test('home offers every project when the first page is full', async () => {
  const many = createApp({ logSink: { write: () => {} }, ssrHandlers: createSsrHandlers({
    ...service,
    async listCategories() { return { items: [{ code: 'nha-pho', label: 'Nhà phố' }, { code: 'biet-thu', label: 'Biệt thự' }] }; },
    async listPublicProjects({ limit }: { limit: number }) { return { items: Array.from({ length: Math.min(limit, 24) }, () => card), nextCursor: limit < 24 ? 'next' : null }; }
  } as never) });
  const cards = (h: string) => h.split('<article class="project-card ').length - 1;
  const first = await (await many.request('/?service=thi-cong')).text();
  assert.equal(cards(first), 12);
  assert.ok(first.includes('href="/?service=thi-cong&amp;xem=tat-ca#cong-trinh"'));
  assert.ok(!first.includes('Biệt thự'), 'empty categories are hidden');
  const all = await (await many.request('/?service=thi-cong&xem=tat-ca')).text();
  assert.equal(cards(all), 24);
  assert.ok(!all.includes('Xem tất cả công trình</a></div>'));
});

test('published guide joins the main menu, has a working index and articles', async () => {
  const mk = (id: string, slug: string, title: string, parentId: string | null, articleBody = '') =>
    ({ id, slug, title, parentId, targetUrl: null, summary: `Tóm tắt ${title}`, articleBody, sortOrder: 1, visible: true, updatedAt: 1 });
  const parent = mk('g', 'cam-nang-xay-nha', 'Cẩm nang xây nhà', null);
  const child = mk('c', 'chong-tham', 'Chống thấm', 'g', '## Kiểm tra\nNội dung bài.');
  const menuService = {
    async listTree() { return [{ ...parent, children: [child] }]; },
    async getBySlug(slug: string) {
      if (slug === parent.slug) return { item: parent, parent: null, siblings: [child] };
      return slug === child.slug ? { item: child, parent, siblings: [child] } : null;
    }
  };
  const guide = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers(service as never, menuService as never),
    menuArticleHandler: createMenuArticleHandler(menuService as never)
  });
  const home = await (await guide.request('/')).text();
  for (const label of ['Giới thiệu', 'Dịch vụ', 'Chống thấm', 'Liên hệ']) assert.ok(home.includes(`>${label}<`), label);
  const index = await guide.request('/chuyen-muc/cam-nang-xay-nha');
  assert.equal(index.status, 200);
  assert.ok((await index.text()).includes('Tóm tắt Chống thấm'));
  const article = await guide.request('/chuyen-muc/chong-tham');
  assert.equal(article.status, 200);
  const html = await article.text();
  assert.ok(html.includes('Nội dung bài.') && html.includes('href="/chuyen-muc/cam-nang-xay-nha"'));
});

test('visitors can message on Zalo and open gallery photos uncropped', async () => {
  const zalo = 'href="https://zalo.me/0937177792" target="_blank" rel="noopener noreferrer"';
  assert.ok((await get('/lien-he')).includes('Nhắn qua Zalo &rarr;'));
  for (const path of ['/', '/lien-he', '/du-an/nha-pho']) assert.ok((await get(path)).includes(zalo), path);
  assert.ok((await get('/du-an/nha-pho')).includes('<a class="detail-gallery-item" href="/media/c" target="_blank" rel="noopener" aria-label="Xem ảnh đầy đủ: Hố móng">'));
});

test('desktop dropdown script closes open submenu on Escape and restores focus', async () => {
  const html = await get('/');
  assert.match(html, /document\.addEventListener\('keydown',\s*function\(event\)\{\s*if \(event\.key !== 'Escape'\) return;\s*var openToggle = document\.querySelector\('\.nav-toggle\[aria-expanded="true"\]'\);/);
  assert.match(html, /panel\.setAttribute\('hidden', ''\);\s*openToggle\.setAttribute\('aria-expanded', 'false'\);\s*openToggle\.focus\(\);/);
  assert.doesNotMatch(html, /\.nav-group:focus-within > \.nav-dropdown/);
  assert.match(html, /\.nav-dropdown\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
});

test('SEO/AX metadata, JSON-LD, 404 noindex, sitemap guides, accordion semantics and gallery dedup work', async () => {
  const home = await get('/');
  assert.match(home, /<script type="application\/ld\+json">[^<]*HomeAndConstructionBusiness/);
  assert.match(home, /<script type="application\/ld\+json">[^<]*WebSite/);
  assert.match(home, /property="og:image:alt"/);
  assert.match(home, /fetchpriority="high"/);
  assert.doesNotMatch(home, /<button[^>]*>\s*<h3/);

  for (const route of ['/gioi-thieu', '/lien-he']) {
    const html = await get(route);
    assert.match(html, /property="og:image"/, route);
    assert.match(html, /name="twitter:card"/, route);
  }

  const notFound = await (await app.request('/khong-co', { headers: { Accept: 'text/html' } })).text();
  assert.match(notFound, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.doesNotMatch(notFound, /<link rel="canonical"/);

  const { createSeoHandlers } = await import('../src/ssr/public-pages.ts');
  const menuService = {
    async listTree() {
      return [{
        id: 'g', slug: 'cam-nang-xay-nha', title: 'Cẩm nang xây nhà', parentId: null,
        targetUrl: null, summary: '', articleBody: '', sortOrder: 1, visible: true, updatedAt: 1,
        children: [{
          id: 'c', slug: 'chong-tham', title: 'Chống thấm', parentId: 'g',
          targetUrl: null, summary: '', articleBody: 'Nội dung', sortOrder: 1, visible: true, updatedAt: 1
        }]
      }];
    }
  };
  const seoApp = createApp({
    logSink: { write: () => {} },
    seoHandlers: createSeoHandlers(service as never, menuService as never)
  });
  const xml = await (await seoApp.request('https://example.vn/sitemap.xml')).text();
  assert.ok(xml.includes('https://example.vn/chuyen-muc/cam-nang-xay-nha'));
  assert.ok(xml.includes('https://example.vn/chuyen-muc/chong-tham'));

  // Distinct gallery image with empty alt must NOT be dropped even if cover also has empty alt.
  const emptyAltApp = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers({
      ...service,
      async getPublicProjectBySlug() {
        return {
          ...card, location: null, areaM2: null, completionYear: null, conditionLabel: null,
          body: { schemaVersion: 1, blocks: [] },
          climateConcept: null, materials: null, seoTitle: null, seoDescription: null, related: [],
          media: [
            { usage: 'COVER', sortOrder: 0, asset: img('cover-id', '') },
            { usage: 'GALLERY', sortOrder: 0, asset: img('cover-id', '') },
            { usage: 'GALLERY', sortOrder: 1, asset: img('gal-id', '') }
          ]
        };
      }
    } as never)
  });
  const projHtml = await (await emptyAltApp.request('/du-an/nha-pho')).text();
  assert.ok(projHtml.includes('href="/media/gal-id"'));
  assert.ok(!projHtml.includes('class="detail-gallery-item" href="/media/cover-id"'));
});

test('enlarged KGX logo, sharp V1 hero/span-7 sizes, eager /dich-vu image, tablet spec polish and safe markdown', async () => {
  const home = await get('/');
  assert.ok(home.includes('viewBox="12 2 368 160"'));
  assert.ok(home.includes('textLength="363"'));
  assert.match(home, /\.brand-logo\s*\{\s*display:\s*block;\s*width:\s*180px;/);
  assert.match(home, /\.footer-logo\s*\{\s*width:\s*236px;/);
  assert.ok(home.includes('"logo":{"@type":"ImageObject","url":"http://localhost/logo.svg","width":736,"height":320}'));
  assert.match(home, /\.monograph-spec-cell:last-child:nth-child\(odd\)\s*\{\s*grid-column:\s*1 \/ -1;/);
  assert.match(home, /\.material-cell:nth-child\(even\)\s*\{\s*border-right:\s*none;/);
  assert.match(home, /<div class="hero-slide-panel" data-hero-slide-panel="0"><img[^>]*sizes="100vw"[^>]*fetchpriority="high"/);
  assert.match(home, /<article class="project-card span-7">[\s\S]*?sizes="100vw"/);

  const seoApp = createApp({
    logSink: { write: () => {} },
    seoHandlers: createSeoHandlers(service as never)
  });
  const logoRes = await seoApp.request('https://example.vn/logo.svg');
  assert.equal(logoRes.status, 200);
  assert.match(logoRes.headers.get('content-type') ?? '', /^image\/svg\+xml/);
  const logoBody = await logoRes.text();
  assert.ok(logoBody.includes('<?xml version="1.0"'));
  assert.ok(logoBody.includes('viewBox="12 2 368 160"'));
  assert.ok(logoBody.includes('KHÔNG GIAN XANH'));

  const svcApp = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers({
      ...service,
      async listPublicProjects() { return { items: [{ ...card, services: ['thiet-ke-kien-truc'] }], nextCursor: null }; }
    } as never)
  });
  const servicesHtml = await (await svcApp.request('/dich-vu')).text();
  assert.match(servicesHtml, /data-svc-photo="0"><img[^>]*fetchpriority="high"/);
  assert.doesNotMatch(servicesHtml, /data-svc-photo="0"><img[^>]*loading="lazy"/);

  const menuService = {
    async listTree() { return []; },
    async getBySlug(slug: string) {
      if (slug !== 'md-test') return null;
      return {
        item: {
          id: 'm1', slug: 'md-test', title: 'Test Markdown', parentId: null,
          targetUrl: null, summary: 'Tóm tắt',
          articleBody: 'Đoạn có **in đậm** và <script>xss()</script>\n\n1. Bước **một**\n2. Bước hai',
          sortOrder: 1, visible: true, updatedAt: 1
        },
        parent: null,
        siblings: []
      };
    }
  };
  const mdApp = createApp({
    logSink: { write: () => {} },
    menuArticleHandler: createMenuArticleHandler(menuService as never)
  });
  const mdHtml = await (await mdApp.request('/chuyen-muc/md-test')).text();
  assert.ok(mdHtml.includes('<strong>in đậm</strong>'));
  assert.ok(mdHtml.includes('<ol class="essay-list"><li>Bước <strong>một</strong></li><li>Bước hai</li></ol>'));
  assert.ok(!mdHtml.includes('<script>xss()</script>'));
});

test('UX/A11y polish, AX llms/markdown twins, enriched JSON-LD, sitemap lastmod and copywriting invariants', async () => {
  const home = await get('/');
  assert.ok(home.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(home.includes('.section-dark a:focus-visible'));
  assert.ok(home.includes('.field-input[aria-invalid="true"]'));
  assert.ok(home.includes('aria-required="true"'));
  assert.ok(home.includes('aria-controls="svc-panel-0"'));
  assert.ok(home.includes('aria-haspopup="true"'));
  assert.ok(home.includes('<meta name="theme-color" content="#FFFFFF" />'));
  assert.ok(home.includes('--kgx-paper: #FFFFFF;'));
  assert.ok(home.includes('--kgx-dark-bg: #236130;'));
  assert.ok(home.includes('--kgx-charcoal: #1B4D26;'));
  assert.ok(home.includes('© 2023–2026 KHÔNG GIAN XANH (KGX).'));
  assert.ok(!home.includes('khonggianxanh79.io.vn'));
  assert.ok(!home.includes('MÃ SỐ DOANH NGHIỆP'));
  assert.ok(home.includes('Mã số thuế:'));
  assert.ok(home.includes('Phòng Đăng ký kinh doanh — Sở Kế hoạch và Đầu tư tỉnh Khánh Hòa'));
  assert.doesNotMatch(home, /054092009874|19\/12\/1992|Thạch Tuân|vốn điều lệ|100\+/i);
  const aboutHtml = await get('/gioi-thieu');
  assert.ok(aboutHtml.includes('Về Không Gian Xanh'));
  assert.ok(aboutHtml.includes('Phòng Đăng ký kinh doanh — Sở Kế hoạch và Đầu tư tỉnh Khánh Hòa'));
  assert.doesNotMatch(aboutHtml, /054092009874|19\/12\/1992|Thạch Tuân|vốn điều lệ|100\+/i);
  assert.ok(home.includes('target="_blank" rel="noopener noreferrer" aria-label="Xem bản đồ'));
  assert.ok(home.includes('<link rel="alternate" type="text/markdown" href="http://localhost/index.md" />'));
  assert.ok(home.includes('<link rel="alternate" type="text/plain" title="LLMs Index" href="http://localhost/llms.txt" />'));
  assert.ok(home.includes('"foundingDate":"2023-03-31"'));
  assert.ok(home.includes('"areaServed"'));
  assert.ok(home.includes('"hasOfferCatalog"'));
  assert.ok(home.includes('form.addEventListener(\'input\''));
  assert.doesNotMatch(home, /\.nav-group:hover > \.nav-dropdown/);

  // ?service= pre-selection on /lien-he
  const contactHtml = await get('/lien-he?service=thiet-ke-noi-that');
  assert.match(contactHtml, /<option value="thiet-ke-noi-that" selected>/);
  assert.ok(contactHtml.includes('"@type":"ContactPage"'));

  // Enriched JSON-LD on /gioi-thieu and /dich-vu
  assert.ok((await get('/gioi-thieu')).includes('"@type":"AboutPage"'));
  assert.ok((await get('/dich-vu')).includes('"@type":"Service"'));

  // /du-an/:slug active parent highlight, copy actions, contextual CTA and enriched CreativeWork
  const projHtml = await get('/du-an/nha-pho');
  assert.ok(projHtml.includes('data-copy-link'));
  assert.ok(projHtml.includes('data-copy-md="/du-an/nha-pho.md"'));
  assert.ok(projHtml.includes('Tư vấn phương án tương tự'));
  assert.ok(projHtml.includes('href="/lien-he?service=thi-cong"'));
  assert.ok(projHtml.includes('"creator":{"@id":"http://localhost/#organization"}'));
  assert.match(projHtml, /class="nav-link nav-toggle"[^>]*aria-current="true"[^>]*>Công trình/);

  // Homepage <title> appends brand name when CMS hero.title omits it
  const customTitleApp = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers({
      ...service,
      async getHomepage() {
        return {
          sections: [{ key: 'hero', content: { title: 'Thiết kế nhà phố Nha Trang' } }],
          featuredProjects: [],
          estimatorEnabled: false
        };
      }
    } as never)
  });
  const customHome = await (await customTitleApp.request('/')).text();
  assert.ok(customHome.includes('<title>Thiết kế nhà phố Nha Trang — Không Gian Xanh</title>'));

  // AX endpoints: /llms.txt, /llms-full.txt, *.md twins, Accept: text/markdown, sitemap <lastmod>
  const realisticTs = Date.UTC(2026, 11, 20);
  const menuService = {
    async listTree() {
      return [{
        id: 'g', slug: 'cam-nang-xay-nha', title: 'Cẩm nang xây nhà', parentId: null,
        targetUrl: null, summary: 'Kinh nghiệm xây nhà', articleBody: '', sortOrder: 1, visible: true, updatedAt: realisticTs,
        children: [{
          id: 'c', slug: 'chong-tham', title: 'Chống thấm', parentId: 'g',
          targetUrl: null, summary: 'Lưu ý chống thấm', articleBody: '## Lưu ý\nKiểm tra cổ ống.', sortOrder: 1, visible: true, updatedAt: realisticTs
        }]
      }];
    },
    async getBySlug(slug: string) {
      if (slug !== 'chong-tham') return null;
      return {
        item: {
          id: 'c', slug: 'chong-tham', title: 'Chống thấm', parentId: 'g',
          targetUrl: null, summary: 'Lưu ý chống thấm', articleBody: '## Lưu ý\nKiểm tra cổ ống.', sortOrder: 1, visible: true, updatedAt: realisticTs
        },
        parent: {
          id: 'g', slug: 'cam-nang-xay-nha', title: 'Cẩm nang xây nhà', parentId: null,
          targetUrl: null, summary: 'Kinh nghiệm xây nhà', articleBody: '', sortOrder: 1, visible: true, updatedAt: realisticTs
        },
        siblings: []
      };
    }
  };
  const axApp = createApp({
    logSink: { write: () => {} },
    ssrHandlers: createSsrHandlers(service as never, menuService as never),
    menuArticleHandler: createMenuArticleHandler(menuService as never),
    seoHandlers: createSeoHandlers(service as never, menuService as never)
  });

  const llms = await axApp.request('https://example.vn/llms.txt');
  assert.equal(llms.status, 200);
  assert.equal(llms.headers.get('x-robots-tag'), 'noindex');
  const llmsText = await llms.text();
  assert.ok(llmsText.includes('# Không Gian Xanh (KGX)'));
  assert.ok(llmsText.includes('https://example.vn/index.md'));
  assert.ok(llmsText.includes('https://example.vn/du-an/nha-pho.md'));
  assert.ok(llmsText.includes('https://example.vn/chuyen-muc/chong-tham.md'));

  const llmsFull = await axApp.request('https://example.vn/llms-full.txt');
  assert.equal(llmsFull.status, 200);
  assert.equal(llmsFull.headers.get('x-robots-tag'), 'noindex');
  assert.match(llmsFull.headers.get('content-type') ?? '', /^text\/markdown/);
  const fullText = await llmsFull.text();
  assert.ok(fullText.includes('4201976007') && fullText.includes('Kiểm tra cổ ống.'));

  for (const mdPath of ['/index.md', '/gioi-thieu.md', '/dich-vu.md', '/lien-he.md', '/du-an/nha-pho.md', '/chuyen-muc/chong-tham.md']) {
    const r = await axApp.request(`https://example.vn${mdPath}`);
    assert.equal(r.status, 200, mdPath);
    assert.match(r.headers.get('content-type') ?? '', /^text\/markdown/, mdPath);
    assert.equal(r.headers.get('x-robots-tag'), 'noindex', mdPath);
    assert.ok(r.headers.get('link')?.includes('rel="canonical"'), mdPath);
  }

  const neg = await axApp.request('https://example.vn/', { headers: { Accept: 'text/markdown' } });
  assert.equal(neg.status, 200);
  assert.match(neg.headers.get('content-type') ?? '', /^text\/markdown/);
  assert.equal(neg.headers.get('vary'), 'Accept');

  const sm = await (await axApp.request('https://example.vn/sitemap.xml')).text();
  assert.ok(sm.includes('<lastmod>2026-12-20</lastmod>'));
});
