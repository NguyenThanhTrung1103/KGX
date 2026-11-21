// WP-04 HTTP handlers for Admin Projects (list, create, get, update, publish, unpublish, preview).
import type { AdminProjectsService, ProjectInputDto } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderPreviewHtml(project: Awaited<ReturnType<AdminProjectsService['getProjectForPreview']>>): string {
  const { project: p, categoryLabel } = project;
  const c = p.content;
  const blocks = (c.body as { blocks?: { type?: string; text?: string }[] } | undefined)?.blocks ?? [];
  const parts: string[] = [];
  let inList = false;
  for (const b of blocks) {
    const txt = esc(String(b.text ?? ''));
    if (b.type === 'list-item') {
      if (!inList) { parts.push('<ul>'); inList = true; }
      parts.push(`<li>${txt}</li>`);
      continue;
    }
    if (inList) { parts.push('</ul>'); inList = false; }
    if (b.type === 'heading2') parts.push(`<h2>${txt}</h2>`);
    else if (b.type === 'heading3') parts.push(`<h3>${txt}</h3>`);
    else parts.push(`<p>${txt}</p>`);
  }
  if (inList) parts.push('</ul>');
  const bodyHtml = parts.join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${esc(c.title)} — Xem trước</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" />
  <style>
    :root { --kgx-paper: #F4F1EA; --kgx-ink: #171715; --kgx-muted: #565249; --kgx-green: #236130; --kgx-line: #D4CEC2; --font-sans: 'Be Vietnam Pro', system-ui, -apple-system, sans-serif; }
    *, *::before, *::after { box-sizing: border-box; border-radius: 0px; }
    body { margin: 0; background: var(--kgx-paper); color: var(--kgx-ink); font-family: var(--font-sans); line-height: 1.7; }
    .container { max-width: 1420px; margin: 0 auto; padding: 48px 44px; }
    .badge { display: inline-block; padding: 4px 10px; border: 1px solid var(--kgx-green); color: var(--kgx-green); font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; }
    h1 { font-size: clamp(2.1rem, 3.3vw, 3.15rem); font-weight: 500; margin: 16px 0; }
    .meta { color: var(--kgx-muted); font-size: 14px; border-bottom: 1px solid var(--kgx-line); padding-bottom: 16px; margin-bottom: 24px; }
    :focus-visible { outline: 2px solid var(--kgx-green); outline-offset: 2px; }
    @media (max-width: 1024px) { .container { padding: 36px 28px; } }
    @media (max-width: 768px) { .container { padding: 28px 18px; } }
  </style>
</head>
<body>
  <main class="container">
    <span class="badge">${esc(p.status)} · Xem trước nội bộ</span>
    <h1>${esc(c.title)}</h1>
    <div class="meta">Mã: ${esc(c.projectCode)} · Danh mục: ${esc(categoryLabel ?? c.category ?? 'Chưa phân loại')}</div>
    <p>${esc(c.summary)}</p>
    <article>${bodyHtml}</article>
  </main>
</body>
</html>`;
}

export function createAdminProjectsHandlers(service: AdminProjectsService): Record<string, OperationHandler> {
  return {
    listAdminProjects: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limitRaw = typeof q.limit === 'number' ? q.limit : typeof q.limit === 'string' ? Number(q.limit) : undefined;
      const status = q.status === 'DRAFT' || q.status === 'PUBLISHED' ? q.status : undefined;
      const search = typeof q.q === 'string' ? q.q : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const page = await service.listProjects({
        ...(limitRaw !== undefined && Number.isFinite(limitRaw) ? { limit: limitRaw } : {}),
        ...(status ? { status } : {}),
        ...(search ? { q: search } : {}),
        ...(cursor ? { cursor } : {})
      });
      return c.json(page, 200);
    },

    createProject: async c => {
      const body = c.get('body') as ProjectInputDto;
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const idempotencyKey = c.req.header('Idempotency-Key') ?? '';
      const created = await service.createProject({
        content: body,
        idempotencyKey,
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(created, 201);
    },

    adminProject: async c => {
      const id = c.req.param('id') ?? '';
      const project = await service.getProject(id);
      return c.json(project, 200);
    },

    updateProject: async c => {
      const id = c.req.param('id') ?? '';
      const body = c.get('body') as { expectedRevision: number; content: ProjectInputDto; acknowledgeUrlChange?: boolean };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const updated = await service.updateProject({
        id,
        expectedRevision: body.expectedRevision,
        content: body.content,
        ...(body.acknowledgeUrlChange !== undefined ? { acknowledgeUrlChange: body.acknowledgeUrlChange } : {}),
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(updated, 200);
    },

    publishProject: async c => {
      const id = c.req.param('id') ?? '';
      const body = c.get('body') as { expectedRevision: number };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const published = await service.publishProject({
        id,
        expectedRevision: body.expectedRevision,
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(published, 200);
    },

    unpublishProject: async c => {
      const id = c.req.param('id') ?? '';
      const body = c.get('body') as {
        expectedRevision: number;
        homepageUpdates?: { sectionKey: 'hero'; expectedRevision: number; content: Record<string, unknown> }[];
      };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const unpublished = await service.unpublishProject({
        id,
        expectedRevision: body.expectedRevision,
        ...(body.homepageUpdates ? { homepageUpdates: body.homepageUpdates } : {}),
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(unpublished, 200);
    },

    previewProject: async c => {
      const id = c.req.param('id') ?? '';
      const data = await service.getProjectForPreview(id);
      c.header('X-Robots-Tag', 'noindex, nofollow');
      c.header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'");
      return c.html(renderPreviewHtml(data), 200);
    }
  };
}
