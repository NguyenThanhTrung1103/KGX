// WP-05 HTTP handlers for Media Pipeline (8 ops) with streaming 20,000,000B multipart limit.
import { AppError, MAX_IMAGE_FILE_BYTES, type MediaAssetDto, type MediaService } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

const MAX_ENVELOPE_BYTES = MAX_IMAGE_FILE_BYTES + 256 * 1024;

async function readStreamCapped(req: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new AppError('PAYLOAD_TOO_LARGE');
  if (!req.body) throw new AppError('VALIDATION_FAILED');

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new AppError('PAYLOAD_TOO_LARGE');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array, start = 0): number {
  outer: for (let i = start; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

async function parseMultipartFile(req: Request): Promise<{ filename: string; bytes: Uint8Array }> {
  const ct = req.headers.get('content-type') ?? '';
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(ct);
  if (!m) throw new AppError('UNSUPPORTED_MEDIA_TYPE');
  const boundary = m[1] ?? m[2]!;
  const raw = await readStreamCapped(req, MAX_ENVELOPE_BYTES);

  const enc = new TextEncoder();
  const sep = enc.encode(`--${boundary}`);
  const headerEnd = enc.encode('\r\n\r\n');
  let pos = indexOfBytes(raw, sep, 0);
  while (pos !== -1) {
    pos += sep.length;
    if (raw[pos] === 0x2d && raw[pos + 1] === 0x2d) break; // --
    if (raw[pos] === 0x0d && raw[pos + 1] === 0x0a) pos += 2;
    const hdrStop = indexOfBytes(raw, headerEnd, pos);
    if (hdrStop === -1) break;
    const hdrText = new TextDecoder().decode(raw.subarray(pos, hdrStop));
    const bodyStart = hdrStop + 4;
    const nextBoundary = indexOfBytes(raw, sep, bodyStart);
    if (nextBoundary === -1) break;
    const bodyEnd = raw[nextBoundary - 2] === 0x0d && raw[nextBoundary - 1] === 0x0a
      ? nextBoundary - 2
      : nextBoundary;

    if (/name="file"/i.test(hdrText)) {
      const fnMatch = /filename="([^"]*)"/i.exec(hdrText);
      const fileBytes = raw.subarray(bodyStart, bodyEnd);
      if (fileBytes.byteLength > MAX_IMAGE_FILE_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');
      return { filename: fnMatch?.[1] ?? 'upload', bytes: fileBytes };
    }
    pos = nextBoundary;
  }
  throw new AppError('VALIDATION_FAILED');
}

export function createMediaHandlers(service: MediaService): Record<string, OperationHandler> {
  return {
    listMedia: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limitRaw = typeof q.limit === 'number' ? q.limit : typeof q.limit === 'string' ? Number(q.limit) : undefined;
      const status = typeof q.status === 'string' ? (q.status as MediaAssetDto['status']) : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const page = await service.listMedia({
        ...(limitRaw !== undefined && Number.isFinite(limitRaw) ? { limit: limitRaw } : {}),
        ...(status ? { status } : {}),
        ...(cursor ? { cursor } : {})
      });
      return c.json(page, 200);
    },

    uploadMedia: async c => {
      const { filename, bytes } = await parseMultipartFile(c.req.raw);
      const asset = await service.uploadMedia({
        filename,
        bytes,
        requestId: c.get('requestId')
      });
      return c.json(asset, 202);
    },

    getMedia: async c => {
      const asset = await service.getMedia(c.req.param('id') ?? '');
      return c.json(asset, 200);
    },

    updateMediaMetadata: async c => {
      const body = c.get('body') as { expectedRevision: number; defaultAlt: string };
      const asset = await service.updateMetadata({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        defaultAlt: body.defaultAlt,
        requestId: c.get('requestId')
      });
      return c.json(asset, 200);
    },

    retryMedia: async c => {
      const body = c.get('body') as { expectedRevision: number };
      const asset = await service.retryMedia({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        requestId: c.get('requestId')
      });
      return c.json(asset, 202);
    },

    publicMediaMetadata: async c => {
      const meta = await service.getPublicMediaMetadata(c.req.param('id') ?? '');
      return c.json(meta, 200);
    },

    publicMediaVariant: async c => {
      const bytes = await service.getPublicMediaVariant(c.req.param('id') ?? '', c.req.param('profile') ?? '');
      return new Response(bytes as unknown as BodyInit, {
        status: 200,
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' }
      });
    },

    privateMediaVariant: async c => {
      const bytes = await service.getPrivateMediaVariant(c.req.param('id') ?? '', c.req.param('profile') ?? '');
      return new Response(bytes as unknown as BodyInit, {
        status: 200,
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' }
      });
    }
  };
}
