import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { requirePermission } from "@/server/authorization/guards";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";

export async function getOrganization(actor: Actor) {
  return prisma.organization.findUniqueOrThrow({ where: { id: actor.organizationId }, select: { id: true, name: true, slug: true, createdAt: true } });
}

export async function updateOrganization(actor: Actor, input: { name: string }) {
  requirePermission(actor, "settings:manage");
  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.update({ where: { id: actor.organizationId }, data: { name: input.name } });
    await audit(tx, actor, "settings.updated", "Organization", org.id, { name: input.name });
    return org;
  });
}

export async function listAuditLogs(actor: Actor, p: Pagination, filters: { action?: string; entityType?: string } = {}) {
  requirePermission(actor, "audit:read");
  const rows = await prisma.auditLog.findMany({
    where: {
      organizationId: actor.organizationId,
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.entityType ? { entityType: filters.entityType } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { actor: { select: { id: true, name: true, email: true } } },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}
