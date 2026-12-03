import { prisma } from "@/lib/db";

export async function audit(actorEmail: string, action: string, entity: string, entityId?: string | null, details?: unknown) {
  await prisma.auditLog.create({
    data: { actorEmail, action, entity, entityId: entityId ?? null, details: details === undefined ? null : JSON.stringify(details) },
  });
}

export function listAudit(take = 200) {
  return prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take });
}
