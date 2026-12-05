import "server-only";
import type { Db } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import type { Prisma } from "@/generated/prisma/client";

export type AuditAction =
  | "user.invited"
  | "user.invitation_resent"
  | "user.activated"
  | "user.updated"
  | "user.status_changed"
  | "user.roles_changed"
  | "cohort.created"
  | "cohort.updated"
  | "cohort.member_added"
  | "cohort.member_removed"
  | "program.created"
  | "program.updated"
  | "program.published"
  | "program.unpublished"
  | "program.assigned"
  | "program.unassigned"
  | "material.created"
  | "material.updated"
  | "quiz.created"
  | "quiz.updated"
  | "quiz.published"
  | "quiz.attempt_submitted"
  | "assignment.created"
  | "assignment.updated"
  | "assignment.published"
  | "submission.created"
  | "submission.review_started"
  | "submission.evaluated"
  | "report.exported"
  | "settings.updated"
  | "announcement.created";

/** Append-only audit record. Call inside the same transaction as the change it describes. */
export async function audit(
  db: Db,
  actor: Pick<Actor, "userId" | "organizationId"> & { ip?: string | null },
  action: AuditAction,
  entityType: string,
  entityId: string | null,
  metadata: Prisma.InputJsonValue = {},
) {
  await db.auditLog.create({
    data: {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action,
      entityType,
      entityId,
      metadata,
      ipAddress: actor.ip ?? null,
    },
  });
}
