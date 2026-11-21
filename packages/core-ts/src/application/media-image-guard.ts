// WP-05 Media Image Guard (P05–P07, TDD §E.6):
// Validates static JPEG/PNG/WebP magic bytes, rejects SVG/HTML/animated APNG/WebP,
// and enforces <= 16,384px per side and <= 40,000,000 pixels (40MP).
import { AppError } from '../domain/errors.ts';

export const MAX_IMAGE_FILE_BYTES = 20_000_000;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_DIMENSION = 16_384;

export interface InspectedImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
  width: number;
  height: number;
}

function readU32BE(buf: Uint8Array, off: number): number {
  return ((buf[off]! << 24) | (buf[off + 1]! << 16) | (buf[off + 2]! << 8) | buf[off + 3]!) >>> 0;
}

function readU16BE(buf: Uint8Array, off: number): number {
  return (buf[off]! << 8) | buf[off + 1]!;
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (buf[off]! | (buf[off + 1]! << 8) | (buf[off + 2]! << 16) | (buf[off + 3]! << 24)) >>> 0;
}

function ascii(buf: Uint8Array, off: number, len: number): string {
  let s = '';
  for (let i = 0; i < len && off + i < buf.length; i++) s += String.fromCharCode(buf[off + i]!);
  return s;
}

function assertDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new AppError('INVALID_IMAGE_CONTENT');
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION || width * height > MAX_IMAGE_PIXELS) {
    throw new AppError('IMAGE_PIXEL_LIMIT');
  }
}

function inspectPng(buf: Uint8Array): InspectedImage {
  if (buf.length < 24 || ascii(buf, 12, 4) !== 'IHDR') throw new AppError('INVALID_IMAGE_CONTENT');
  const width = readU32BE(buf, 16);
  const height = readU32BE(buf, 20);
  // Scan PNG chunks for acTL (animated APNG)
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = readU32BE(buf, off);
    const type = ascii(buf, off + 4, 4);
    if (type === 'acTL') throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    if (type === 'IEND') break;
    if (len > buf.length - off - 12) break;
    off += 12 + len;
  }
  assertDimensions(width, height);
  return { mimeType: 'image/png', ext: 'png', width, height };
}

function inspectJpeg(buf: Uint8Array): InspectedImage {
  let off = 2;
  while (off + 4 <= buf.length) {
    if (buf[off] !== 0xff) throw new AppError('INVALID_IMAGE_CONTENT');
    while (off < buf.length && buf[off] === 0xff) off++;
    if (off >= buf.length) break;
    const marker = buf[off++]!;
    if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (off + 2 > buf.length) break;
    const segLen = readU16BE(buf, off);
    if (segLen < 2 || off + segLen > buf.length) throw new AppError('INVALID_IMAGE_CONTENT');
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (off + 7 > buf.length) throw new AppError('INVALID_IMAGE_CONTENT');
      const height = readU16BE(buf, off + 3);
      const width = readU16BE(buf, off + 5);
      assertDimensions(width, height);
      return { mimeType: 'image/jpeg', ext: 'jpg', width, height };
    }
    off += segLen;
  }
  throw new AppError('INVALID_IMAGE_CONTENT');
}

function inspectWebp(buf: Uint8Array): InspectedImage {
  if (buf.length < 30 || ascii(buf, 8, 4) !== 'WEBP') throw new AppError('INVALID_IMAGE_CONTENT');
  let off = 12;
  let width = 0;
  let height = 0;
  while (off + 8 <= buf.length) {
    const fourcc = ascii(buf, off, 4);
    const size = readU32LE(buf, off + 4);
    if (fourcc === 'ANIM' || fourcc === 'ANMF') throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    if (fourcc === 'VP8X' && off + 18 <= buf.length) {
      const flags = buf[off + 8]!;
      if ((flags & 0x02) !== 0) throw new AppError('UNSUPPORTED_MEDIA_TYPE'); // Animation flag
      width = 1 + (buf[off + 12]! | (buf[off + 13]! << 8) | (buf[off + 14]! << 16));
      height = 1 + (buf[off + 15]! | (buf[off + 16]! << 8) | (buf[off + 17]! << 16));
    } else if (fourcc === 'VP8 ' && off + 18 <= buf.length && width === 0) {
      width = (buf[off + 14]! | (buf[off + 15]! << 8)) & 0x3fff;
      height = (buf[off + 16]! | (buf[off + 17]! << 8)) & 0x3fff;
    } else if (fourcc === 'VP8L' && off + 13 <= buf.length && width === 0) {
      const b0 = buf[off + 9]!, b1 = buf[off + 10]!, b2 = buf[off + 11]!, b3 = buf[off + 12]!;
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    }
    off += 8 + size + (size & 1);
  }
  assertDimensions(width, height);
  return { mimeType: 'image/webp', ext: 'webp', width, height };
}

export function inspectStaticImage(buf: Uint8Array): InspectedImage {
  if (buf.byteLength === 0) throw new AppError('INVALID_IMAGE_CONTENT');
  if (buf.byteLength > MAX_IMAGE_FILE_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return inspectPng(buf);
  }

  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return inspectJpeg(buf);
  }

  // WebP: RIFF....WEBP
  if (buf.length >= 12 && ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 4) === 'WEBP') {
    return inspectWebp(buf);
  }

  throw new AppError('UNSUPPORTED_MEDIA_TYPE');
}
