import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { isAdmin, requirePermission } from "@/server/authorization/guards";
import { cohortIdsForUser } from "@/server/authorization/scope";
import { NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

/** Announcements a user may read: organization-wide ones and those for cohorts they belong to. */
export async function listAnnouncements(actor: Actor, p: Pagination) {
  const where: Prisma.AnnouncementWhereInput = isAdmin(actor)
    ? { organizationId: actor.organizationId }
    : {
        organizationId: actor.organizationId,
        OR: [{ cohortId: null }, { cohortId: { in: await cohortIdsForUser(actor.userId, ["INTERN", "TRAINER", "MENTOR"]) } }],
      };
  const rows = await prisma.announcement.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { author: { select: { id: true, name: true } }, cohort: { select: { id: true, name: true } } },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}

/** Admins post to everyone or any cohort. Trainers post only to cohorts they train. */
export async function createAnnouncement(actor: Actor, input: { title: string; body: string; cohortId?: string | null }) {
  requirePermission(actor, "announcements:create");
  if (!isAdmin(actor)) {
    if (!input.cohortId) throw new ValidationError("Choose one of your cohorts.");
    const trained = await cohortIdsForUser(actor.userId, ["TRAINER"]);
    if (!trained.includes(input.cohortId)) throw new NotFoundError("Cohort");
  }
  if (input.cohortId) {
    const cohort = await prisma.cohort.findFirst({ where: { id: input.cohortId, organizationId: actor.organizationId } });
    if (!cohort) throw new NotFoundError("Cohort");
  }
  return prisma.$transaction(async (tx) => {
    const a = await tx.announcement.create({
      data: { organizationId: actor.organizationId, cohortId: input.cohortId ?? null, authorId: actor.userId, title: input.title, body: input.body },
    });
    const recipients = input.cohortId
      ? await internIdsInCohorts(tx, [input.cohortId])
      : (
          await tx.user.findMany({
            where: { organizationId: actor.organizationId, status: "ACTIVE", roles: { some: { role: { key: "INTERN" } } } },
            select: { id: true },
          })
        ).map((u) => u.id);
    await notifyUsers(tx, recipients, { type: "ANNOUNCEMENT", title: input.title, body: input.body.slice(0, 280), link: "/intern/announcements" });
    await audit(tx, actor, "announcement.created", "Announcement", a.id, { cohortId: input.cohortId ?? null, recipients: recipients.length });
    return a;
  });
}
