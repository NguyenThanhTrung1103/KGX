import { illustrateStages } from './construction.mjs';
import { extractProcessPhoto, immersive } from './immersive.mjs';
import { styles } from './styles.mjs';

const upstream = 'https://staging.khonggianxanh79.io.vn';
const publicPath = /^\/(?:gioi-thieu|dich-vu|lien-he|(?:du-an|chuyen-muc)\/[a-z0-9-]+|media\/[a-z0-9-]+\/w\d+)?$/;
const robots = { 'X-Robots-Tag': 'noindex, nofollow' };

let cachedProcessPhoto = null;
let processPhotoChecked = false;
export function resetProcessPhotoCache() {
  cachedProcessPhoto = null;
  processPhotoChecked = false;
}

function upgradeFirstImgSizes(fragment, sizes) {
  return fragment.replace(/(<img\b[^>]*?\bsizes=")[^"]*"/, (_, prefix) => prefix + sizes + '"');
}

function transformDivBlock(page, openTag, transform) {
  let out = '';
  let cursor = 0;
  const tagRe = /<\/?div\b[^>]*>/gi;
  while (true) {
    const start = page.indexOf(openTag, cursor);
    if (start === -1) return out + page.slice(cursor);
    out += page.slice(cursor, start);
    tagRe.lastIndex = start;
    let depth = 0;
    let end = -1;
    let match;
    while ((match = tagRe.exec(page)) !== null) {
      if (match[0].startsWith('</')) depth -= 1;
      else depth += 1;
      if (depth === 0) {
        end = tagRe.lastIndex;
        break;
      }
    }
    if (end === -1) return out + page.slice(start);
    out += transform(page.slice(start, end));
    cursor = end;
  }
}

function upgradeV2AImageSizes(page) {
  if (!page.includes('monograph-hero-plate') && !page.includes('projects-grid') && !page.includes('detail-gallery-grid')) {
    return page;
  }
  let next = transformDivBlock(page, '<div class="monograph-hero-plate">', block => upgradeFirstImgSizes(block, '100vw'));
  next = transformDivBlock(next, '<div class="projects-grid">', block => {
    const marker = '<article class="project-card';
    const parts = block.split(marker);
    if (parts.length < 2) return block;
    const cards = parts.slice(1);
    return parts[0] + cards.map((card, index) => {
      const panoramic = index % 3 === 0 || (index === cards.length - 1 && cards.length % 3 === 2);
      return marker + (panoramic ? upgradeFirstImgSizes(card, '100vw') : card);
    }).join('');
  });
  next = transformDivBlock(next, '<div class="detail-gallery-grid">', block => {
    const marker = '<figure class="detail-gallery-figure">';
    const parts = block.split(marker);
    if (parts.length < 2) return block;
    const figures = parts.slice(1);
    if (figures.length % 2 === 1) {
      figures[figures.length - 1] = upgradeFirstImgSizes(figures[figures.length - 1], '100vw');
    }
    return parts[0] + figures.map(fig => marker + fig).join('');
  });
  return next;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const lead = request.method === 'POST' && url.pathname === '/api/v1/public/leads';
    if (isRead && url.pathname.length > 1 && url.pathname.endsWith('/')) {
      const trimmed = url.pathname.replace(/\/+$/, '') || '/';
      if (publicPath.test(trimmed)) {
        return new Response(null, { status: 301, headers: { Location: trimmed + url.search, ...robots } });
      }
    }
    if (!lead && (!isRead || !publicPath.test(url.pathname))) {
      return new Response(null, {status: 404, headers: robots});
    }
    if (lead && request.headers.get('Origin') !== url.origin) {
      return new Response(null, {status: 403, headers: robots});
    }

    const home = url.pathname === '/';
    const choice = url.searchParams.get('theme');
    const savedB = /(?:^|;\s*)kgx_preview=b(?:;|$)/.test(request.headers.get('cookie') || '');
    const theme = choice === 'b' || (!choice && savedB) ? 'b' : 'a';
    url.searchParams.delete('theme');

    // Keep the user's origin and idempotency key. No admin credentials or retries.
    const headers = new Headers();
    for (const key of ['cf-connecting-ip', 'accept', 'accept-language', 'if-none-match', 'origin', 'content-type', 'idempotency-key']) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }
    const response = await env.STAGING.fetch(new Request(upstream + url.pathname + url.search, {
      method: request.method, headers, body: lead ? request.body : null, duplex: 'half', redirect: 'manual'
    }));
    const out = new Headers(response.headers);
    out.delete('set-cookie');
    out.set('X-Robots-Tag', robots['X-Robots-Tag']);
    let body = response.body;
    const publicHtml = !lead && !url.pathname.startsWith('/media/') &&
      out.get('content-type')?.includes('text/html');
    if (publicHtml && (choice === 'a' || choice === 'b')) {
      out.set('set-cookie', 'kgx_preview=' + theme + '; Path=/; HttpOnly; Secure; SameSite=Lax');
      out.set('cache-control', 'private, no-store');
    }
    // Only B is a homepage-only preview. A follows every public SSR navigation.
    if (publicHtml && request.method === 'GET' && response.status !== 204 && response.status !== 304 && (theme === 'a' || (home && response.ok))) {
      const html = await response.text();
      if (theme === 'a' && home && response.ok) {
        const extracted = extractProcessPhoto(html);
        if (extracted) cachedProcessPhoto = extracted;
        processPhotoChecked = true;
      }
      if (theme === 'a' && !home && response.ok && html.includes('factory-header-grid') && !cachedProcessPhoto && !processPhotoChecked) {
        try {
          const homeHeaders = new Headers({ accept: 'text/html' });
          const clientIp = request.headers.get('cf-connecting-ip');
          if (clientIp) homeHeaders.set('cf-connecting-ip', clientIp);
          const homeRes = await env.STAGING.fetch(new Request(upstream + '/', { headers: homeHeaders }));
          if (homeRes.ok) {
            const extracted = extractProcessPhoto(await homeRes.text());
            if (extracted) cachedProcessPhoto = extracted;
            processPhotoChecked = true;
          }
        } catch {
          // Keep rendering the page if the decorative background lookup fails.
        }
      }
      const page = theme === 'a' ? upgradeV2AImageSizes(illustrateStages(html)) : html;
      // The hero now fills the screen. Keep the original asset URLs and srcset.
      const sizes = theme === 'a' ? 'max(100vw, 155svh)' : '100vw';
      body = page.replace(/(<div class="hero-slide-panel"[^>]*><img [^>]*?sizes=")[^"]*"/g,
        (_, prefix) => prefix + sizes + '"')
        .replace('<html', '<html data-cinematic="' + theme + '"')
        .replace('</head>', () => '<style data-v2>' + (theme === 'a' ? immersive(page, { processPhoto: cachedProcessPhoto }) : styles) + '</style></head>');
      for (const key of ['content-length','content-encoding','etag','last-modified']) out.delete(key);
      out.set('cache-control','private, no-store');
    }
    return new Response(body, {status: response.status, headers: out});
  }
};
