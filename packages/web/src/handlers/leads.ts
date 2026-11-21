// WP-07 HTTP handlers for Leads (submitLead, listLeads, getLead, setLeadStatus, retryNotification).
import type { LeadService, LeadSubmitInput } from '../../../core-ts/src/index.ts';
import type { OperationHandler } from '../app.ts';

export function createLeadHandlers(service: LeadService): Record<string, OperationHandler> {
  return {
    submitLead: async c => {
      const body = c.get('body') as LeadSubmitInput;
      const receipt = await service.submitLead({
        input: body,
        idempotencyKey: c.req.header('Idempotency-Key') ?? '',
        requestId: c.get('requestId')
      });
      return c.json(receipt, 201);
    },

    listLeads: async c => {
      const q = (c.get('query') ?? {}) as Record<string, unknown>;
      const limit = typeof q.limit === 'number' ? q.limit : undefined;
      const cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
      const status = q.status === 'NEW' || q.status === 'PROCESSED' ? q.status : undefined;
      const page = await service.listLeads({
        ...(limit !== undefined ? { limit } : {}),
        ...(cursor ? { cursor } : {}),
        ...(status ? { status } : {})
      });
      return c.json(page, 200);
    },

    getLead: async c => {
      const lead = await service.getLead(c.req.param('id') ?? '');
      return c.json(lead, 200);
    },

    setLeadStatus: async c => {
      const body = c.get('body') as { expectedRevision: number; status: 'NEW' | 'PROCESSED'; adminNote?: string | null };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const updated = await service.setLeadStatus({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        status: body.status,
        ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}),
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(updated, 200);
    },

    retryNotification: async c => {
      const body = c.get('body') as { expectedRevision: number };
      const principal = c.get('principal');
      const adminId = principal.kind === 'HUMAN_ADMIN' ? principal.adminId : '';
      const res = await service.retryNotification({
        id: c.req.param('id') ?? '',
        expectedRevision: body.expectedRevision,
        adminId,
        requestId: c.get('requestId')
      });
      return c.json(res, 202);
    }
  };
}
