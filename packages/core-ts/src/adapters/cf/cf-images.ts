// Cloudflare Images Binding Adapter implementing ImageTransformPort (WP-05 / Phase 2).
import { AppError } from '../../domain/errors.ts';
import type { ImageTransformPort } from '../../ports/index.ts';

export interface CfImagesTransformBuilder {
  transform(opts: { width: number }): CfImagesTransformBuilder;
  output(opts: { format: 'image/webp'; quality: number }): Promise<{ response(): Response }>;
}

export interface CfImagesBinding {
  input(stream: ReadableStream<Uint8Array>): CfImagesTransformBuilder;
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (buf[off]! | (buf[off + 1]! << 8) | (buf[off + 2]! << 16) | (buf[off + 3]! << 24)) >>> 0;
}

function readWebpDimensions(buf: Uint8Array): { width: number; height: number } {
  if (buf.length < 30) throw new AppError('INVALID_IMAGE_CONTENT');
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = String.fromCharCode(buf[off]!, buf[off + 1]!, buf[off + 2]!, buf[off + 3]!);
    const size = readU32LE(buf, off + 4);
    if (fourcc === 'VP8X' && off + 18 <= buf.length) {
      return {
        width: 1 + (buf[off + 12]! | (buf[off + 13]! << 8) | (buf[off + 14]! << 16)),
        height: 1 + (buf[off + 15]! | (buf[off + 16]! << 8) | (buf[off + 17]! << 16))
      };
    }
    if (fourcc === 'VP8 ' && off + 18 <= buf.length) {
      return {
        width: (buf[off + 14]! | (buf[off + 15]! << 8)) & 0x3fff,
        height: (buf[off + 16]! | (buf[off + 17]! << 8)) & 0x3fff
      };
    }
    if (fourcc === 'VP8L' && off + 13 <= buf.length) {
      const b0 = buf[off + 9]!, b1 = buf[off + 10]!, b2 = buf[off + 11]!, b3 = buf[off + 12]!;
      return {
        width: 1 + (((b1 & 0x3f) << 8) | b0),
        height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))
      };
    }
    off += 8 + size + (size & 1);
  }
  throw new AppError('INVALID_IMAGE_CONTENT');
}

export function createCloudflareImagesAdapter(binding: CfImagesBinding): ImageTransformPort {
  return {
    async transformToWebp(source, { width, quality }) {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(source);
          controller.close();
        }
      });
      let res: Response;
      try {
        const out = await binding.input(stream).transform({ width }).output({ format: 'image/webp', quality });
        res = out.response();
      } catch {
        throw new AppError('STORAGE_UNAVAILABLE');
      }
      if (!res.ok) throw new AppError('STORAGE_UNAVAILABLE');
      const bytes = new Uint8Array(await res.arrayBuffer());
      const dims = readWebpDimensions(bytes);
      return { bytes, width: dims.width, height: dims.height };
    }
  };
}
