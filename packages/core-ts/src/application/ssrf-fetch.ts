// WP-06 SSRF-Safe Remote Image Fetcher (TDD §E.2, §OWASP #8):
// HTTPS only, blocks private/loopback/link-local/metadata/IPv6-ULA hosts, <= 3 manual redirects,
// 20s timeout, 20,000,000B cap, and static image magic-bytes check.
import { AppError } from '../domain/errors.ts';
import { inspectStaticImage, MAX_IMAGE_FILE_BYTES } from './media-image-guard.ts';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const PRIVATE_V4 = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./
];

function isBlockedHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^\d+$/.test(host) || /^0x/i.test(host)) return true; // decimal/hex IP obfuscation
  if (PRIVATE_V4.some(r => r.test(host))) return true;
  if (
    host === '::1' || host === '::' ||
    /^fe[89ab][0-9a-f]:/i.test(host) ||
    host.startsWith('fc') || host.startsWith('fd') ||
    host.includes('::ffff:') || host.startsWith('64:ff9b:') || /^::[0-9a-f.:]+$/i.test(host)
  ) {
    return true;
  }
  return false;
}

export function assertSafeRemoteUrl(rawUrl: string): URL {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new AppError('REMOTE_SOURCE_FORBIDDEN');
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port !== '' && u.port !== '443')) {
    throw new AppError('REMOTE_SOURCE_FORBIDDEN');
  }
  if (isBlockedHost(u.hostname)) {
    throw new AppError('REMOTE_SOURCE_FORBIDDEN');
  }
  return u;
}

export async function fetchSafeRemoteImage(
  rawUrl: string,
  fetcher: FetchLike = (url, init) => fetch(url, init)
): Promise<Uint8Array> {
  let current = assertSafeRemoteUrl(rawUrl).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    for (let hop = 0; hop <= 3; hop++) {
      const res = await fetcher(current, { redirect: 'manual', signal: controller.signal });
      if (res.status >= 300 && res.status < 400) {
        if (hop === 3) throw new AppError('REMOTE_SOURCE_FORBIDDEN');
        const loc = res.headers.get('location');
        if (!loc) throw new AppError('REMOTE_SOURCE_FORBIDDEN');
        current = assertSafeRemoteUrl(new URL(loc, current).toString()).toString();
        continue;
      }
      if (res.status >= 500 || res.status === 429) throw new AppError('STORAGE_UNAVAILABLE');
      if (!res.ok) throw new AppError('REMOTE_SOURCE_FORBIDDEN');
      const len = Number(res.headers.get('content-length'));
      if (Number.isFinite(len) && len > MAX_IMAGE_FILE_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');

      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > MAX_IMAGE_FILE_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');
      inspectStaticImage(buf);
      return buf;
    }
    throw new AppError('REMOTE_SOURCE_FORBIDDEN');
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError('STORAGE_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
}
