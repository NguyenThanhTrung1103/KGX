// HTTP handlers for dynamic Navigation Menus & Submenu Editorial Articles.
import { AppError, type MenuService, type SiteMenuWriteInput } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

function requireHumanAdmin(c: Parameters<OperationHandler>[0]): void {
  if (c.get('principal').kind !== 'HUMAN_ADMIN') {
    throw new AppError('AUTH_REQUIRED');
  }
}

export interface MenuHandlers {
  publicList: OperationHandler;
  adminList: OperationHandler;
  adminCreate: OperationHandler;
  adminUpdate: OperationHandler;
  adminDelete: OperationHandler;
}

export function createMenuHandlers(service: MenuService): MenuHandlers {
  return {
    publicList: async c => {
      const items = await service.listTree(false);
      return c.json({ items }, 200);
    },

    adminList: async c => {
      requireHumanAdmin(c);
      const items = await service.listTree(true);
      return c.json({ items }, 200);
    },

    adminCreate: async c => {
      requireHumanAdmin(c);
      const body = (await c.req.json().catch(() => null)) as SiteMenuWriteInput | null;
      if (!body || typeof body !== 'object') throw new AppError('VALIDATION_FAILED');
      const created = await service.createMenu(body);
      return c.json(created, 201);
    },

    adminUpdate: async c => {
      requireHumanAdmin(c);
      const id = c.req.param('id') ?? '';
      const body = (await c.req.json().catch(() => null)) as SiteMenuWriteInput | null;
      if (!body || typeof body !== 'object') throw new AppError('VALIDATION_FAILED');
      const updated = await service.updateMenu(id, body);
      return c.json(updated, 200);
    },

    adminDelete: async c => {
      requireHumanAdmin(c);
      const id = c.req.param('id') ?? '';
      const result = await service.deleteMenu(id);
      return c.json(result, 200);
    }
  };
}
