// WP-04 HTTP handlers for Admin Homepage (getHomepageSection, updateHomepageSection).
import type { AdminHomepageService, HomepageSectionKey } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

export function createAdminHomepageHandlers(service: AdminHomepageService): Record<string, OperationHandler> {
  return {
    adminHomepageSection: async c => {
      const sectionKey = (c.req.param('sectionKey') ?? '') as HomepageSectionKey;
      const section = await service.getSection(sectionKey);
      return c.json(section, 200);
    },

    updateHomepageSection: async c => {
      const sectionKey = (c.req.param('sectionKey') ?? '') as HomepageSectionKey;
      const body = c.get('body') as { expectedRevision: number; content: Record<string, unknown> };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const updated = await service.updateSection({
        sectionKey,
        expectedRevision: body.expectedRevision,
        content: body.content,
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(updated, 200);
    }
  };
}
