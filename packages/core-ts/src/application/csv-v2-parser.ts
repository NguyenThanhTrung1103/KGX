// WP-06 CSV v2 Parser (24 columns, template_version=2, <= 5 MiB, <= 500 rows, formula-injection guard).
import { AppError } from '../domain/errors.ts';

export const CSV_V2_COLUMNS = [
  'template_version', 'project_code', 'slug', 'title', 'category', 'services',
  'location', 'area_m2', 'completion_year', 'condition_label', 'summary', 'body_text',
  'climate_concept', 'materials_text', 'cover_ref', 'cover_alt', 'gallery_refs',
  'gallery_alts', 'before_ref', 'before_alt', 'after_ref', 'after_alt',
  'seo_title', 'seo_description'
] as const;

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 500;

export interface ImportRowInput {
  projectCode: string;
  slug: string;
  title: string;
  category: string;
  services: string[];
  location: string | null;
  areaM2: number | null;
  completionYear: number | null;
  conditionLabel: string | null;
  summary: string;
  bodyText: string | null;
  climateConcept: string | null;
  materialsText: string | null;
  coverRef: string;
  coverAlt: string;
  galleryRefs: string[];
  galleryAlts: string[];
  beforeRef: string | null;
  beforeAlt: string | null;
  afterRef: string | null;
  afterAlt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

const FORMULA_PREFIX = /^[=+\-@\t\r\n]/;
export const IMPORT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 180;

export function assertSafeCell(value: string): string {
  if (FORMULA_PREFIX.test(value) || FORMULA_PREFIX.test(value.trimStart())) {
    throw new AppError('CSV_SCHEMA_INVALID');
  }
  return value;
}

export function assertValidImportSlug(slug: string): string {
  assertSafeCell(slug);
  if (!slug || slug.length > MAX_SLUG_LENGTH || !IMPORT_SLUG_PATTERN.test(slug)) {
    throw new AppError('CSV_SCHEMA_INVALID');
  }
  return slug;
}

export function assertSafeImportRow(row: ImportRowInput): void {
  assertSafeCell(row.projectCode);
  if (!row.projectCode.trim()) throw new AppError('CSV_SCHEMA_INVALID');
  assertValidImportSlug(row.slug);
  assertSafeCell(row.title);
  assertSafeCell(row.summary);
  assertSafeCell(row.coverAlt);
  for (const alt of row.galleryAlts) assertSafeCell(alt);
  const optionalText = [
    row.location,
    row.conditionLabel,
    row.bodyText,
    row.climateConcept,
    row.materialsText,
    row.beforeAlt,
    row.afterAlt,
    row.seoTitle,
    row.seoDescription
  ];
  for (const val of optionalText) {
    if (val !== null && val !== undefined) assertSafeCell(val);
  }
}

function parseCsvRecords(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (inQuotes) throw new AppError('CSV_SCHEMA_INVALID');
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => c.trim().length > 0));
}

function parseJsonArray(raw: string): string[] {
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.some(x => typeof x !== 'string')) throw new AppError('CSV_SCHEMA_INVALID');
    return parsed as string[];
  } catch {
    throw new AppError('CSV_SCHEMA_INVALID');
  }
}

export function buildCsvV2Template(): string {
  return `${CSV_V2_COLUMNS.join(',')}\n2,KGX-DEMO-001,ho-so-minh-hoa,Hồ sơ minh họa,biet-thu,"[""thiet-ke-kien-truc""]",TP.HCM,180,2025,Đã bàn giao,Nội dung tổng quan minh họa,Nội dung bài viết minh họa,Ý tưởng minh họa,Vật liệu minh họa,media:11111111-1111-4111-8111-111111111111,Ảnh bìa minh họa,"[""https://images.example.invalid/gallery.jpg""]","[""Không gian minh họa""]",,,,,Hồ sơ minh họa KGX,Mô tả minh họa\n`;
}

export function parseCsvV2(bytes: Uint8Array): ImportRowInput[] {
  if (bytes.byteLength > MAX_CSV_BYTES) throw new AppError('PAYLOAD_TOO_LARGE');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new AppError('CSV_SCHEMA_INVALID');
  }
  const records = parseCsvRecords(text);
  if (records.length < 2) throw new AppError('CSV_SCHEMA_INVALID');

  const header = records[0]!.map(h => h.trim());
  if (header.length !== CSV_V2_COLUMNS.length || header.some((h, i) => h !== CSV_V2_COLUMNS[i])) {
    throw new AppError('CSV_SCHEMA_INVALID');
  }

  const dataRows = records.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) throw new AppError('CSV_ROW_LIMIT');

  const seenCodes = new Set<string>();
  const seenSlugs = new Set<string>();
  const out: ImportRowInput[] = [];

  for (const cols of dataRows) {
    if (cols.length !== CSV_V2_COLUMNS.length) throw new AppError('CSV_SCHEMA_INVALID');
    const ver = cols[0]!.trim();
    if (ver !== '2') throw new AppError('UNSUPPORTED_TEMPLATE_VERSION');

    const projectCode = assertSafeCell(cols[1]!.trim());
    const slug = assertValidImportSlug(cols[2]!.trim());
    if (!projectCode) throw new AppError('CSV_SCHEMA_INVALID');
    if (seenCodes.has(projectCode) || seenSlugs.has(slug)) throw new AppError('CSV_DUPLICATE_ROW');
    seenCodes.add(projectCode);
    seenSlugs.add(slug);

    const areaRaw = cols[7]!.trim();
    const yearRaw = cols[8]!.trim();
    const areaM2 = areaRaw ? Number(areaRaw) : null;
    const completionYear = yearRaw ? Number(yearRaw) : null;
    if (areaM2 !== null && (!Number.isFinite(areaM2) || areaM2 <= 0)) throw new AppError('CSV_SCHEMA_INVALID');
    if (completionYear !== null && (!Number.isInteger(completionYear) || completionYear < 1900 || completionYear > 2100)) {
      throw new AppError('CSV_SCHEMA_INVALID');
    }

    const opt = (i: number): string | null => {
      const v = cols[i]!.trim();
      return v ? assertSafeCell(v) : null;
    };

    out.push({
      projectCode,
      slug,
      title: assertSafeCell(cols[3]!.trim()),
      category: cols[4]!.trim(),
      services: parseJsonArray(cols[5]!),
      location: opt(6),
      areaM2,
      completionYear,
      conditionLabel: opt(9),
      summary: assertSafeCell(cols[10]!.trim()),
      bodyText: opt(11),
      climateConcept: opt(12),
      materialsText: opt(13),
      coverRef: cols[14]!.trim(),
      coverAlt: assertSafeCell(cols[15]!.trim()),
      galleryRefs: parseJsonArray(cols[16]!),
      galleryAlts: parseJsonArray(cols[17]!).map(assertSafeCell),
      beforeRef: cols[18]!.trim() || null,
      beforeAlt: opt(19),
      afterRef: cols[20]!.trim() || null,
      afterAlt: opt(21),
      seoTitle: opt(22),
      seoDescription: opt(23)
    });
  }
  return out;
}
