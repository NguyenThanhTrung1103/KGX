// WP-06 HTTP handlers for Imports (9 operations: 8 dual-auth + Admin-only uploadImport).
import { AppError, MAX_CSV_BYTES, type ImportRowInput, type ImportService } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

const MAX_CSV_ENVELOPE_BYTES = MAX_CSV_BYTES + 65536;

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array, start = 0): number {
  outer: for (let i = start; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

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

async function readCsvMultipart(req: Request): Promise<Uint8Array> {
  const ct = req.headers.get('content-type') ?? '';
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(ct);
  if (!m) throw new AppError('UNSUPPORTED_MEDIA_TYPE');
  const boundary = m[1] ?? m[2]!;
  const raw = await readStreamCapped(req, MAX_CSV_ENVELOPE_BYTES);

  const enc = new TextEncoder();
  const sep = enc.encode(`--${boundary}`);
  const hdrEnd = enc.encode('\r\n\r\n');
  const pos = indexOfBytes(raw, sep, 0);
  if (pos === -1) throw new AppError('VALIDATION_FAILED');
  const hdrIdx = indexOfBytes(raw, hdrEnd, pos + sep.length);
  if (hdrIdx === -1) throw new AppError('VALIDATION_FAILED');
  const bodyStart = hdrIdx + hdrEnd.length;
  const endIdx = indexOfBytes(raw, enc.encode(`\r\n--${boundary}`), bodyStart);
  if (endIdx === -1) throw new AppError('VALIDATION_FAILED');
  const csvSlice = raw.subarray(bodyStart, endIdx);
  if (csvSlice.byteLength > MAX_CSV_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');
  return csvSlice;
}

export function createImportHandlers(service: ImportService): Record<string, OperationHandler> {
  return {
    importTemplate: async () => {
      return new Response(service.getTemplateCsv(), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    },

    listImports: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limit = typeof q.limit === 'number' ? q.limit : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const page = await service.listImports({
        principal: c.get('principal'),
        ...(limit !== undefined ? { limit } : {}),
        ...(cursor ? { cursor } : {})
      });
      return c.json(page, 200);
    },

    uploadImport: async c => {
      const csvBytes = await readCsvMultipart(c.req.raw);
      const batch = await service.uploadImport({
        csvBytes,
        principal: c.get('principal'),
        requestId: c.get('requestId')
      });
      return c.json(batch, 202);
    },

    createBulkImport: async c => {
      const body = c.get('body') as { templateVersion: number; rows: ImportRowInput[] };
      const batch = await service.createBulkImport({
        rows: body.rows,
        idempotencyKey: c.req.header('Idempotency-Key') ?? '',
        principal: c.get('principal'),
        requestId: c.get('requestId')
      });
      return c.json(batch, 201);
    },

    getImport: async c => {
      const batch = await service.getImport({ id: c.req.param('id') ?? '', principal: c.get('principal') });
      return c.json(batch, 200);
    },

    getImportRows: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limit = typeof q.limit === 'number' ? q.limit : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const state = typeof q.state === 'string' ? q.state : undefined;
      const page = await service.getImportRows({
        id: c.req.param('id') ?? '',
        principal: c.get('principal'),
        ...(limit !== undefined ? { limit } : {}),
        ...(cursor ? { cursor } : {}),
        ...(state ? { state } : {})
      });
      return c.json(page, 200);
    },

    validateImport: async c => {
      const body = c.get('body') as { expectedRevision: number };
      const batch = await service.validateImport({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        principal: c.get('principal'),
        requestId: c.get('requestId')
      });
      return c.json(batch, 202);
    },

    confirmImport: async c => {
      const body = c.get('body') as { expectedRevision: number };
      const batch = await service.confirmImport({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        principal: c.get('principal'),
        requestId: c.get('requestId')
      });
      return c.json(batch, 202);
    },

    retryImportRows: async c => {
      const body = c.get('body') as { expectedRevision: number; rowNumbers: number[] };
      const batch = await service.retryImportRows({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        rowNumbers: body.rowNumbers,
        principal: c.get('principal'),
        requestId: c.get('requestId')
      });
      return c.json(batch, 202);
    }
  };
}
