#!/usr/bin/env node
// KGX Facebook Fanpage -> CSV v2 (24 cols) & Bulk Import JSON Converter (OD-02=B).
// Converts exported public fanpage posts (e.g., Apify JSON, browser export JSON, or simple post list)
// into canonical KGX CSV v2 (docs/contracts/projects-import-v1.csv) and/or pushes to /api/v1/admin/imports/bulk.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const CSV_V2_HEADERS = [
  'template_version',
  'project_code',
  'slug',
  'title',
  'category',
  'services',
  'location',
  'area_m2',
  'completion_year',
  'condition_label',
  'summary',
  'body_text',
  'climate_concept',
  'materials_text',
  'cover_ref',
  'cover_alt',
  'gallery_refs',
  'gallery_alts',
  'before_ref',
  'before_alt',
  'after_ref',
  'after_alt',
  'seo_title',
  'seo_description'
];

const LOCATION_PATTERNS = [
  { re: /vũng\s*tàu|vung\s*tau|bà\s*rịa|ba\s*ria/i, label: 'Bà Rịa — Vũng Tàu' },
  { re: /đà\s*nẵng|da\s*nang/i, label: 'TP. Đà Nẵng' },
  { re: /tp\.?\s*hcm|hồ\s*chí\s*minh|ho\s*chi\s*minh|sài\s*gòn|thủ\s*đức|quận\s*\d+/i, label: 'TP. Hồ Chí Minh' },
  { re: /nha\s*trang|khánh\s*hòa/i, label: 'Nha Trang, Khánh Hòa' },
  { re: /đồng\s*nai|biên\s*hòa/i, label: 'Đồng Nai' },
  { re: /bình\s*dương/i, label: 'Bình Dương' },
  { re: /hà\s*nội|ha\s*noi/i, label: 'Hà Nội' },
  { re: /đà\s*lạt|lâm\s*đồng/i, label: 'Đà Lạt, Lâm Đồng' }
];

export function stripDiacritics(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function slugify(input) {
  const base = stripDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return base || 'cong-trinh-kgx';
}

function cleanLine(raw) {
  return String(raw ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/#[^\s#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferCategory(text) {
  const s = String(text ?? '').toLowerCase();
  if (/biệt\s*thự|biet\s*thu|villa/i.test(s)) return 'biet-thu';
  if (/penthouse|căn\s*hộ|can\s*ho|chung\s*cư|apartment/i.test(s)) return 'can-ho';
  if (/nhà\s*phố|nha\s*pho|townhouse|nhà\s*ống|nhà\s*\d+\s*tầng/i.test(s)) return 'nha-pho';
  if (/showroom|văn\s*phòng|cafe|cà\s*phê|nhà\s*hàng|khách\s*sạn|spa|thương\s*mại/i.test(s)) return 'thuong-mai';
  if (/nội\s*thất|noi\s*that|phòng\s*khách|phòng\s*ngủ|bếp/i.test(s)) return 'noi-that';
  return 'biet-thu';
}

export function inferServices(text) {
  const s = String(text ?? '').toLowerCase();
  const out = [];
  if (/kiến\s*trúc|mặt\s*tiền|ngoại\s*thất|biệt\s*thự|nhà\s*phố/i.test(s)) out.push('thiet-ke-kien-truc');
  if (/nội\s*thất|gỗ\s*óc\s*chó|phòng\s*khách|phòng\s*bếp|tủ\s*bếp|xưởng/i.test(s)) out.push('thiet-ke-noi-that');
  if (/thi\s*công|trọn\s*gói|bàn\s*giao|hoàn\s*thiện|xây\s*dựng|cải\s*tạo/i.test(s)) out.push('thi-cong');
  return out.length > 0 ? out : ['thiet-ke-kien-truc'];
}

export function extractAreaM2(text) {
  const m = String(text ?? '').match(/(\d{2,4}(?:[.,]\d{1,2})?)\s*(?:m2|m²|mét\s*vuông)/i);
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(',', '.')));
  return Number.isFinite(n) && n >= 20 && n <= 10000 ? n : null;
}

export function extractLocation(text) {
  const s = String(text ?? '');
  for (const p of LOCATION_PATTERNS) {
    if (p.re.test(s)) return p.label;
  }
  return 'TP. Hồ Chí Minh';
}

export function extractYear(text, timestamp) {
  const m = String(text ?? '').match(/\b(201\d|202[0-7])\b/);
  if (m) return Number(m[1]);
  if (timestamp) {
    const d = new Date(timestamp);
    if (!Number.isNaN(d.getTime())) return d.getUTCFullYear();
  }
  return new Date().getUTCFullYear();
}

export function extractImageUrls(post) {
  const urls = [];
  const pushUrl = u => {
    if (typeof u === 'string' && /^https?:\/\//i.test(u.trim())) {
      const clean = u.trim();
      if (/^https?:\/\/(?:www\.|m\.)?facebook\.com\//i.test(clean)) return;
      if (!urls.includes(clean)) urls.push(clean);
    }
  };
  if (Array.isArray(post.images)) {
    for (const img of post.images) {
      if (typeof img === 'string') pushUrl(img);
      else if (img && typeof img === 'object') pushUrl(img.url || img.uri || img.src || img.thumbnail);
    }
  }
  if (Array.isArray(post.media)) {
    for (const m of post.media) {
      if (typeof m === 'string') pushUrl(m);
      else if (m && typeof m === 'object') {
        pushUrl(m.photo_image?.uri || m.image?.uri || m.thumbnail || m.url || m.uri);
      }
    }
  }
  pushUrl(post.coverImage);
  pushUrl(post.full_picture);
  pushUrl(post.image);
  return urls.slice(0, 13);
}

export function parseFacebookPost(post, index, usedSlugs) {
  const rawText = String(post.text ?? post.message ?? post.caption ?? post.content ?? '').trim();
  const lines = rawText.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const rawTitle = cleanLine(post.title) || lines[0] || `Công trình Không Gian Xanh ${index + 1}`;
  const title = rawTitle.slice(0, 140);
  const summary = (lines.slice(0, 2).join(' — ') || title).slice(0, 280);
  const bodyText = (lines.join('\n\n') || summary).slice(0, 3800);

  let slug = slugify(title);
  let suffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${slugify(title).slice(0, 64)}-${suffix++}`;
  }
  usedSlugs.add(slug);

  const images = extractImageUrls(post);
  const coverRef = images[0] ?? '';
  const galleryRefs = images.length > 1 ? images.slice(1) : (coverRef ? [coverRef] : []);
  const galleryAlts = galleryRefs.map((_, i) => `${title} — Ảnh không gian ${i + 1}`);
  const codeNum = String(index + 1).padStart(3, '0');

  return {
    template_version: '2',
    project_code: `KGX-FB-${codeNum}`,
    slug,
    title,
    category: inferCategory(rawText),
    services: inferServices(rawText),
    location: extractLocation(rawText),
    area_m2: extractAreaM2(rawText),
    completion_year: extractYear(rawText, post.time ?? post.timestamp ?? post.created_time),
    condition_label: /cải\s*tạo/i.test(rawText) ? 'Cải tạo nâng cấp' : 'Thiết kế & Thi công',
    summary,
    body_text: bodyText,
    climate_concept: /giếng\s*trời|thông\s*gió|ánh\s*sáng|nhiệt\s*đới/i.test(rawText)
      ? 'Tổ chức thông gió tự nhiên và ánh sáng vi khí hậu nhiệt đới.'
      : '',
    materials_text: /gỗ\s*óc\s*chó|an\s*cường|đá\s*tự\s*nhiên|veneer/i.test(rawText)
      ? 'Gỗ tự nhiên, cốt ván chống ẩm tiêu chuẩn E0 và đá hoàn thiện.'
      : '',
    cover_ref: coverRef,
    cover_alt: `${title} — Ảnh đại diện công trình`,
    gallery_refs: galleryRefs,
    gallery_alts: galleryAlts,
    before_ref: '',
    before_alt: '',
    after_ref: '',
    after_alt: '',
    seo_title: `${title} — Không Gian Xanh`.slice(0, 120),
    seo_description: summary.slice(0, 160)
  };
}

export function convertFacebookPosts(rawInput) {
  const posts = Array.isArray(rawInput)
    ? rawInput
    : Array.isArray(rawInput?.posts)
      ? rawInput.posts
      : Array.isArray(rawInput?.data)
        ? rawInput.data
        : [];

  const usedSlugs = new Set();
  const rows = [];
  for (const post of posts) {
    if (!post || typeof post !== 'object') continue;
    const text = String(post.text ?? post.message ?? post.caption ?? post.content ?? post.title ?? '').trim();
    const imgs = extractImageUrls(post);
    if (!text && imgs.length === 0) continue;
    rows.push(parseFacebookPost(post, rows.length, usedSlugs));
  }
  return rows;
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

export function toCsvV2(rows) {
  const lines = [CSV_V2_HEADERS.join(',')];
  for (const r of rows) {
    const record = {
      ...r,
      services: JSON.stringify(r.services),
      gallery_refs: JSON.stringify(r.gallery_refs),
      gallery_alts: JSON.stringify(r.gallery_alts)
    };
    lines.push(CSV_V2_HEADERS.map(h => csvCell(record[h])).join(','));
  }
  return lines.join('\n') + '\n';
}

export function toBulkImportPayload(rows, batchName = 'Facebook Fanpage congtykhonggianxanh79') {
  return {
    batchName,
    rows: rows.map(r => ({
      projectCode: r.project_code,
      slug: r.slug,
      title: r.title,
      category: r.category,
      services: r.services,
      location: r.location || null,
      areaM2: r.area_m2,
      completionYear: r.completion_year,
      conditionLabel: r.condition_label || null,
      summary: r.summary,
      bodyText: r.body_text || null,
      climateConcept: r.climate_concept || null,
      materialsText: r.materials_text || null,
      coverRef: r.cover_ref || null,
      coverAlt: r.cover_alt || null,
      galleryRefs: r.gallery_refs,
      galleryAlts: r.gallery_alts,
      beforeRef: r.before_ref || null,
      beforeAlt: r.before_alt || null,
      afterRef: r.after_ref || null,
      afterAlt: r.after_alt || null,
      seoTitle: r.seo_title || null,
      seoDescription: r.seo_description || null
    }))
  };
}

async function runCli(argv) {
  const args = new Map();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args.set(a.slice(2), next);
        i++;
      } else {
        args.set(a.slice(2), 'true');
      }
    }
  }

  const inputPath = args.get('input');
  if (!inputPath || args.has('help')) {
    console.log(
      [
        'Usage: node scripts/import-facebook-posts.mjs --input <facebook-export.json> [options]',
        '',
        'Options:',
        '  --out-csv <path>         Write KGX CSV v2 (24 columns) ready for /admin CSV upload',
        '  --out-bulk-json <path>   Write Bulk Import JSON payload for /api/v1/admin/imports/bulk',
        '  --push-url <url>         Push directly to UAT Bulk Import API (requires CF_ACCESS_CLIENT_ID & CF_ACCESS_CLIENT_SECRET)',
        '  --batch-name <name>      Custom import batch name'
      ].join('\n')
    );
    process.exit(inputPath ? 0 : 1);
  }

  const raw = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'));
  const rows = convertFacebookPosts(raw);
  console.log(`Parsed ${rows.length} project candidate(s) from ${inputPath}.`);

  const outCsv = args.get('out-csv');
  if (outCsv) {
    const dest = path.resolve(outCsv);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, toCsvV2(rows), 'utf8');
    console.log(`Wrote KGX CSV v2 -> ${dest}`);
  }

  const batchName = args.get('batch-name') || 'Facebook Fanpage congtykhonggianxanh79';
  const bulkPayload = toBulkImportPayload(rows, batchName);

  const outJson = args.get('out-bulk-json');
  if (outJson) {
    const dest = path.resolve(outJson);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(bulkPayload, null, 2) + '\n', 'utf8');
    console.log(`Wrote KGX Bulk Import JSON -> ${dest}`);
  }

  const pushUrl = args.get('push-url');
  if (pushUrl) {
    const clientId = process.env.CF_ACCESS_CLIENT_ID;
    const clientSecret = process.env.CF_ACCESS_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      console.error('Missing CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET environment variables for Bulk Import API.');
      process.exit(2);
    }
    const endpoint = `${pushUrl.replace(/\/+$/, '')}/api/v1/admin/imports/bulk`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'CF-Access-Client-Id': clientId,
        'CF-Access-Client-Secret': clientSecret
      },
      body: JSON.stringify(bulkPayload)
    });
    const text = await res.text();
    console.log(`Bulk Import API HTTP ${res.status}: ${text}`);
    if (!res.ok) process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  await runCli(process.argv.slice(2));
}
