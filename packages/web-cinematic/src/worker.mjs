import { illustrateStages } from './construction.mjs';
import { immersive } from './immersive.mjs';
import { styles } from './styles.mjs';

const upstream = 'https://staging.khonggianxanh79.io.vn';
const publicPath = /^\/(?:gioi-thieu|dich-vu|lien-he|(?:du-an|chuyen-muc)\/[a-z0-9-]+|media\/[a-z0-9-]+\/w\d+)?$/;
const robots = { 'X-Robots-Tag': 'noindex, nofollow' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const lead = request.method === 'POST' && url.pathname === '/api/v1/public/leads';
    if (!lead && (request.method !== 'GET' || !publicPath.test(url.pathname))) {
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
    if (publicHtml && (theme === 'a' || (home && response.ok))) {
      const html = await response.text();
      const page = theme === 'a' ? illustrateStages(html) : html;
      // The hero now fills the screen. Keep the original asset URLs and srcset.
      const sizes = theme === 'a' ? 'max(100vw, 155svh)' : '100vw';
      body = page.replace(/(<div class="hero-slide-panel"[^>]*><img [^>]*?sizes=")[^"]*"/g,
        (_, prefix) => prefix + sizes + '"')
        .replace('<html', '<html data-cinematic="' + theme + '"')
        .replace('</head>', () => '<style data-v2>' + (theme === 'a' ? immersive(page) : styles) + '</style></head>');
      for (const key of ['content-length','content-encoding','etag','last-modified']) out.delete(key);
      out.set('cache-control','private, no-store');
    }
    return new Response(body, {status: response.status, headers: out});
  }
};
