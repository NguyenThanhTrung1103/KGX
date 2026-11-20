// Pure Web-API streaming multipart parser (P05/P09) and binary image header guard (P06/P07).
import { DomainError } from './service.mjs';
import { readinessProfile } from './profile.mjs';

const L = readinessProfile.limits;
const DECODER = new TextDecoder('utf-8', { fatal: true });
const ENCODER = new TextEncoder();

function concatBytes(a, b) {
  if (!a.byteLength) return b;
  if (!b.byteLength) return a;
  const out = new Uint8Array(a.byteLength + b.byteLength);
  out.set(a, 0);
  out.set(b, a.byteLength);
  return out;
}

function indexOfBytes(haystack, needle, fromIndex = 0) {
  if (!needle.byteLength) return Math.max(0, fromIndex);
  const first = needle[0];
  const limit = haystack.byteLength - needle.byteLength;
  let pos = Math.max(0, fromIndex);
  while (pos <= limit) {
    pos = haystack.indexOf(first, pos);
    if (pos === -1 || pos > limit) return -1;
    let matched = true;
    for (let j = 1; j < needle.byteLength; j++) {
      if (haystack[pos + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return pos;
    pos++;
  }
  return -1;
}

function parseBoundary(contentType, maxBoundaryChars = L.boundaryChars) {
  if (typeof contentType !== 'string') throw new DomainError(400, 'MALFORMED_MULTIPART');
  const semi = contentType.indexOf(';');
  const mediaType = (semi === -1 ? contentType : contentType.slice(0, semi)).trim().toLowerCase();
  if (mediaType !== 'multipart/form-data' || semi === -1) throw new DomainError(400, 'MALFORMED_MULTIPART');
  const paramsStr = contentType.slice(semi + 1);
  let boundary = null;
  for (const rawPart of paramsStr.split(';')) {
    const eq = rawPart.indexOf('=');
    if (eq === -1) {
      if (rawPart.trim()) throw new DomainError(400, 'MALFORMED_MULTIPART');
      continue;
    }
    const key = rawPart.slice(0, eq).trim().toLowerCase();
    let val = rawPart.slice(eq + 1).trim();
    if (key === 'boundary') {
      if (boundary !== null) throw new DomainError(400, 'MALFORMED_MULTIPART');
      if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
        val = val.slice(1, -1);
      }
      boundary = val;
    }
  }
  if (
    typeof boundary !== 'string' ||
    boundary.length < 1 ||
    boundary.length > maxBoundaryChars ||
    boundary.endsWith(' ') ||
    !/^[0-9A-Za-z'()+_,\-./:=? ]+$/.test(boundary)
  ) {
    throw new DomainError(400, 'MALFORMED_MULTIPART');
  }
  return boundary;
}

function parsePartHeaders(headerBytes, maxFilenameBytes) {
  let text;
  try {
    text = DECODER.decode(headerBytes);
  } catch {
    throw new DomainError(400, 'MALFORMED_MULTIPART');
  }
  const lines = text.split('\r\n');
  const headers = new Map();
  for (const line of lines) {
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) throw new DomainError(400, 'MALFORMED_MULTIPART');
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (/[\x00-\x1f\x7f]/.test(value)) throw new DomainError(400, 'MALFORMED_MULTIPART');
    headers.set(name, headers.has(name) ? `${headers.get(name)}, ${value}` : value);
  }
  const disposition = headers.get('content-disposition');
  if (!disposition || !/^form-data\b/i.test(disposition)) {
    throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
  }
  const cte = headers.get('content-transfer-encoding');
  if (cte && !/^(binary|8bit|7bit)$/i.test(cte.trim())) {
    throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
  }
  const nameMatches = [...disposition.matchAll(/(?:^|;)\s*name="([^"]*)"/gi)];
  const fileMatches = [...disposition.matchAll(/(?:^|;)\s*filename="([^"]*)"/gi)];
  if (nameMatches.length > 1 || fileMatches.length > 1) {
    throw new DomainError(400, 'MALFORMED_MULTIPART');
  }
  const nameMatch = nameMatches[0];
  const fileMatch = fileMatches[0];
  if (!nameMatch || nameMatch[1] !== 'file' || !fileMatch) {
    throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
  }
  const rawFilename = fileMatch[1];
  const baseFilename = rawFilename.split(/[\\/]/).pop() ?? '';
  if (!baseFilename || /[\x00-\x1f\x7f]/.test(baseFilename)) {
    throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
  }
  const filenameByteLen = ENCODER.encode(baseFilename).byteLength;
  if (filenameByteLen < 1 || filenameByteLen > maxFilenameBytes) {
    throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
  }
  return {
    name: 'file',
    filename: baseFilename,
    contentType: headers.get('content-type') ?? null,
    headerBytes: headerBytes.byteLength
  };
}

export async function parseStreamingMultipartUpload(request, options = {}) {
  const {
    maxFileBytes = L.fileBytes,
    maxEnvelopeBytes = L.envelopeBytes,
    maxHeaderBytes = L.partHeaderBytes,
    maxFilenameBytes = L.filenameBytes,
    maxBoundaryChars = L.boundaryChars,
    idleTimeoutMs = L.idleMs,
    wallTimeoutMs = L.uploadMs,
    clock = { now: () => Date.now() },
    onChunk = null
  } = options;

  const boundary = parseBoundary(request.headers.get('content-type'), maxBoundaryChars);
  if (!request.body) throw new DomainError(400, 'MALFORMED_MULTIPART');

  const firstDelimiter = ENCODER.encode(`--${boundary}`);
  const nextDelimiter = ENCODER.encode(`\r\n--${boundary}`);
  const headerEndMarker = ENCODER.encode('\r\n\r\n');

  const reader = request.body.getReader();
  const startedAt = clock.now();
  let lastChunkAt = startedAt;
  let totalEnvelopeBytes = 0;
  let totalHeaderBytes = 0;
  let fileBytes = 0;
  let partCount = 0;
  let partMeta = null;
  let buffer = new Uint8Array(0);
  let state = 'PREAMBLE';
  const chunks = onChunk ? null : [];

  const emitBodyBytes = async slice => {
    if (!slice.byteLength) return;
    fileBytes += slice.byteLength;
    if (fileBytes > maxFileBytes) {
      throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
    }
    if (onChunk) await onChunk(slice);
    else chunks.push(slice);
  };

  async function readWithDeadlines() {
    const elapsedWall = clock.now() - startedAt;
    if (elapsedWall > wallTimeoutMs) throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
    const remainingWall = Math.max(1, wallTimeoutMs - elapsedWall);
    const waitMs = Math.min(idleTimeoutMs, remainingWall);
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new DomainError(503, 'DEPENDENCY_TIMEOUT')), waitMs);
    });
    const beforeRead = clock.now();
    try {
      const res = await Promise.race([reader.read(), timeoutPromise]);
      const now = clock.now();
      if (now - startedAt > wallTimeoutMs || now - lastChunkAt > idleTimeoutMs || now - beforeRead > idleTimeoutMs) {
        throw new DomainError(503, 'DEPENDENCY_TIMEOUT');
      }
      lastChunkAt = now;
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    let eof = false;
    while (!eof) {
      const { done, value } = await readWithDeadlines();
      if (done) {
        eof = true;
      } else if (value && value.byteLength) {
        totalEnvelopeBytes += value.byteLength;
        if (totalEnvelopeBytes > maxEnvelopeBytes) {
          throw new DomainError(413, 'PAYLOAD_TOO_LARGE');
        }
        buffer = concatBytes(buffer, value);
      }

      let progressed = true;
      while (progressed) {
        progressed = false;

        if (state === 'PREAMBLE') {
          let idx = -1;
          let delimiterLen = firstDelimiter.byteLength;
          const firstIdx = indexOfBytes(buffer, firstDelimiter, 0);
          if (firstIdx === 0) {
            idx = 0;
          } else if (firstIdx > 0) {
            const hasLeadingCrlf = firstIdx >= 2 && buffer[firstIdx - 2] === 13 && buffer[firstIdx - 1] === 10;
            if (!hasLeadingCrlf) throw new DomainError(400, 'MALFORMED_MULTIPART');
            idx = firstIdx - 2;
            delimiterLen = nextDelimiter.byteLength;
          }
          if (idx === -1) {
            if (buffer.byteLength > maxHeaderBytes) throw new DomainError(400, 'MALFORMED_MULTIPART');
            if (eof) throw new DomainError(400, 'MALFORMED_MULTIPART');
            break;
          }
          const afterPos = idx + delimiterLen;
          if (buffer.byteLength < afterPos + 2) {
            if (eof) throw new DomainError(400, 'MALFORMED_MULTIPART');
            break;
          }
          if (buffer[afterPos] === 45 && buffer[afterPos + 1] === 45) {
            // Empty multipart with immediate closing boundary -> missing file part.
            throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
          }
          if (buffer[afterPos] !== 13 || buffer[afterPos + 1] !== 10) {
            throw new DomainError(400, 'MALFORMED_MULTIPART');
          }
          partCount++;
          if (partCount > 1) throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
          buffer = buffer.slice(afterPos + 2);
          state = 'HEADERS';
          progressed = true;
        } else if (state === 'HEADERS') {
          const hEnd = indexOfBytes(buffer, headerEndMarker);
          if (hEnd === -1) {
            if (totalHeaderBytes + buffer.byteLength > maxHeaderBytes) {
              throw new DomainError(400, 'MALFORMED_MULTIPART');
            }
            if (eof) throw new DomainError(400, 'MALFORMED_MULTIPART');
            break;
          }
          const rawHeaderBytes = buffer.slice(0, hEnd);
          totalHeaderBytes += rawHeaderBytes.byteLength;
          if (totalHeaderBytes > maxHeaderBytes) {
            throw new DomainError(400, 'MALFORMED_MULTIPART');
          }
          partMeta = parsePartHeaders(rawHeaderBytes, maxFilenameBytes);
          buffer = buffer.slice(hEnd + 4);
          state = 'BODY';
          progressed = true;
        } else if (state === 'BODY') {
          const idx = indexOfBytes(buffer, nextDelimiter);
          if (idx === -1) {
            if (eof) throw new DomainError(400, 'MALFORMED_MULTIPART');
            const keepTail = nextDelimiter.byteLength + 2;
            if (buffer.byteLength > keepTail) {
              const safeLen = buffer.byteLength - keepTail;
              await emitBodyBytes(buffer.slice(0, safeLen));
              buffer = buffer.slice(safeLen);
            }
            break;
          }
          const afterPos = idx + nextDelimiter.byteLength;
          if (buffer.byteLength < afterPos + 2) {
            if (eof) throw new DomainError(400, 'MALFORMED_MULTIPART');
            if (idx > 0) {
              await emitBodyBytes(buffer.slice(0, idx));
              buffer = buffer.slice(idx);
            }
            break;
          }
          await emitBodyBytes(buffer.slice(0, idx));
          if (buffer[afterPos] === 45 && buffer[afterPos + 1] === 45) {
            // Closing boundary reached.
            buffer = buffer.slice(afterPos + 2);
            state = 'EPILOGUE';
            progressed = true;
          } else if (buffer[afterPos] === 13 && buffer[afterPos + 1] === 10) {
            // Another part begins immediately -> strictly 1 file part allowed.
            throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
          } else {
            throw new DomainError(400, 'MALFORMED_MULTIPART');
          }
        } else if (state === 'EPILOGUE') {
          // Only optional CRLF / whitespace allowed in final epilogue; disallow hidden second parts.
          if (buffer.byteLength > 256 || /[^\r\n \t]/.test(new TextDecoder().decode(buffer))) {
            throw new DomainError(400, 'MALFORMED_MULTIPART');
          }
          buffer = new Uint8Array(0);
        }
      }
    }

    if (state !== 'EPILOGUE' || !partMeta) {
      throw new DomainError(400, 'MALFORMED_MULTIPART');
    }
    if (fileBytes < 1) {
      throw new DomainError(422, 'VALIDATION_FAILED', { pointer: '/file' });
    }
    let assembled = null;
    if (!onChunk) {
      assembled = new Uint8Array(fileBytes);
      let off = 0;
      for (const c of chunks) {
        assembled.set(c, off);
        off += c.byteLength;
      }
    }
    return {
      filename: partMeta.filename,
      declaredContentType: partMeta.contentType,
      fileBytes,
      envelopeBytes: totalEnvelopeBytes,
      headerBytes: totalHeaderBytes,
      bytes: assembled
    };
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore already released lock
    }
  }
}

function assertPositiveBoundedDimensions(width, height, maxPixels = L.pixels, maxAxis = L.axis) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
  }
  if (width > maxAxis || height > maxAxis || BigInt(width) * BigInt(height) > BigInt(maxPixels)) {
    throw new DomainError(413, 'IMAGE_PIXEL_LIMIT');
  }
}

export function inspectImageHeader(bytes, { maxPixels = L.pixels, maxAxis = L.axis } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) {
    throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Check GIF signatures explicitly -> UNSUPPORTED_MEDIA_TYPE (never accepted).
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    let pos = 8;
    let width = 0;
    let height = 0;
    let sawIhdr = false;
    let sawIend = false;
    while (pos + 12 <= bytes.byteLength) {
      const len = view.getUint32(pos, false);
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      if (len > 0x7fffffff || pos + 12 + len > bytes.byteLength) {
        throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      }
      if (!sawIhdr) {
        if (type !== 'IHDR' || len !== 13) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        width = view.getUint32(pos + 8, false);
        height = view.getUint32(pos + 12, false);
        const bitDepth = bytes[pos + 16];
        const colorType = bytes[pos + 17];
        if (![1, 2, 4, 8, 16].includes(bitDepth) || ![0, 2, 3, 4, 6].includes(colorType)) {
          throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        }
        sawIhdr = true;
      } else if (type === 'acTL') {
        throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
      } else if (type === 'IEND') {
        if (len !== 0) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        sawIend = true;
        break;
      }
      pos += 12 + len;
    }
    if (!sawIhdr || !sawIend) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    assertPositiveBoundedDimensions(width, height, maxPixels, maxAxis);
    return { format: 'png', mime: 'image/png', width, height };
  }

  // WebP: RIFF <size> WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const riffSize = view.getUint32(4, true);
    if (riffSize < 12 || riffSize + 8 > bytes.byteLength) {
      throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    }
    const endLimit = riffSize + 8;
    let pos = 12;
    let width = 0;
    let height = 0;
    let hasImageChunk = false;
    while (pos + 8 <= endLimit) {
      const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      const chunkSize = view.getUint32(pos + 4, true);
      const nextPos = pos + 8 + chunkSize + (chunkSize & 1);
      if (pos + 8 + chunkSize > endLimit) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      if (id === 'VP8X') {
        if (chunkSize < 10) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        const flags = bytes[pos + 8];
        if ((flags & 0x02) !== 0) throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
        width = 1 + (bytes[pos + 12] | (bytes[pos + 13] << 8) | (bytes[pos + 14] << 16));
        height = 1 + (bytes[pos + 15] | (bytes[pos + 16] << 8) | (bytes[pos + 17] << 16));
      } else if (id === 'ANIM' || id === 'ANMF') {
        throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
      } else if (id === 'VP8 ') {
        if (chunkSize < 10 || bytes[pos + 11] !== 0x9d || bytes[pos + 12] !== 0x01 || bytes[pos + 13] !== 0x2a) {
          throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        }
        if (!width || !height) {
          width = view.getUint16(pos + 14, true) & 0x3fff;
          height = view.getUint16(pos + 16, true) & 0x3fff;
        }
        hasImageChunk = true;
      } else if (id === 'VP8L') {
        if (chunkSize < 5 || bytes[pos + 8] !== 0x2f) {
          throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        }
        if (!width || !height) {
          const bits = bytes[pos + 9] | (bytes[pos + 10] << 8) | (bytes[pos + 11] << 16) | (bytes[pos + 12] << 24);
          width = (bits & 0x3fff) + 1;
          height = ((bits >>> 14) & 0x3fff) + 1;
        }
        hasImageChunk = true;
      }
      pos = nextPos;
    }
    if (!hasImageChunk || pos > endLimit) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    assertPositiveBoundedDimensions(width, height, maxPixels, maxAxis);
    return { format: 'webp', mime: 'image/webp', width, height };
  }

  // JPEG: FF D8 FF ...
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let pos = 2;
    let width = 0;
    let height = 0;
    let sawSof = false;
    let sawSos = false;
    let sawEoi = false;
    while (pos < bytes.byteLength) {
      if (bytes[pos] !== 0xff) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      while (pos < bytes.byteLength && bytes[pos] === 0xff) pos++;
      if (pos >= bytes.byteLength) break;
      const marker = bytes[pos++];
      if (marker === 0x00) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      if (marker === 0xd9) {
        sawEoi = true;
        break;
      }
      if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) continue;
      if (pos + 2 > bytes.byteLength) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      const segLen = view.getUint16(pos, false);
      if (segLen < 2 || pos + segLen > bytes.byteLength) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (segLen < 8) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
        height = view.getUint16(pos + 3, false);
        width = view.getUint16(pos + 5, false);
        sawSof = true;
      }
      pos += segLen;
      if (marker === 0xda) {
        sawSos = true;
        // Scan entropy-coded payload until unstuffed EOI (FF D9).
        while (pos < bytes.byteLength) {
          if (bytes[pos] !== 0xff) {
            pos++;
            continue;
          }
          let p = pos + 1;
          while (p < bytes.byteLength && bytes[p] === 0xff) p++;
          if (p >= bytes.byteLength) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
          const m = bytes[p];
          if (m === 0x00 || (m >= 0xd0 && m <= 0xd7)) {
            pos = p + 1;
            continue;
          }
          if (m === 0xd9) {
            sawEoi = true;
            pos = p + 1;
            break;
          }
          // Another scan or marker (progressive JPEG); resume outer loop at FF.
          pos = p - 1;
          break;
        }
        if (sawEoi) break;
      }
    }
    if (!sawSof || !sawSos || !sawEoi) throw new DomainError(415, 'INVALID_IMAGE_CONTENT');
    assertPositiveBoundedDimensions(width, height, maxPixels, maxAxis);
    return { format: 'jpeg', mime: 'image/jpeg', width, height };
  }

  throw new DomainError(415, 'UNSUPPORTED_MEDIA_TYPE');
}
