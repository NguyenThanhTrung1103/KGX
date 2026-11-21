// WP-04 HTTP handlers for the 4 Public Read APIs (categories, homepage, listPublicProjects, publicProject).
import type { PublicReadService } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

export function createPublicHandlers(service: PublicReadService): Record<string, OperationHandler> {
  return {
    categories: async c => {
      const page = await service.listCategories();
      return c.json(page, 200);
    },

    homepage: async c => {
      const hp = await service.getHomepage();
      return c.json(hp, 200);
    },

    listPublicProjects: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limitRaw = typeof q.limit === 'number' ? q.limit : typeof q.limit === 'string' ? Number(q.limit) : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const category = typeof q.category === 'string' ? q.category : undefined;
      const serviceCode = typeof q.service === 'string' ? q.service : undefined;

      const page = await service.listPublicProjects({
        ...(limitRaw !== undefined && Number.isFinite(limitRaw) ? { limit: limitRaw } : {}),
        ...(cursor ? { cursor } : {}),
        ...(category ? { category } : {}),
        ...(serviceCode ? { service: serviceCode } : {})
      });
      return c.json(page, 200);
    },

    publicProject: async c => {
      const slug = c.req.param('slug') ?? '';
      const project = await service.getPublicProjectBySlug(slug);
      return c.json(project, 200);
    }
  };
}
