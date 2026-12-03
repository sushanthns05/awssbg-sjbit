import { store } from "@/lib/data";

export async function audit(actorEmail: string, action: string, entity: string, entityId?: string | null, details?: unknown) {
  await store().addAudit({ actorEmail, action, entity, entityId: entityId ?? null, details: details === undefined ? null : JSON.stringify(details) });
}

export const listAudit = (take = 200) => store().listAudit(take);
export const listAuditFor = (entity: string, entityId: string, take = 50) => store().listAuditFor(entity, entityId, take);
