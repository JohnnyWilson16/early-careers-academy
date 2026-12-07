import "server-only";
import { cache } from "react";
import { prisma, type Db } from "@/lib/database/prisma";
import type { NotificationType } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { NotFoundError } from "@/server/errors/app-error";
import { sendEmailSafely } from "@/server/email/email-adapter";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";

export interface NotificationInput {
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
}

/** Types that also go out by email (through the adapter). Others are in-app only. */
const EMAIL_TYPES = new Set<NotificationType>(["EVALUATION_COMPLETED", "REVISION_REQUESTED", "DEADLINE_UPCOMING"]);

/** Creates in-app notifications in one statement. Call inside the business transaction. */
export async function notifyUsers(db: Db, userIds: string[], input: NotificationInput) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  await db.notification.createMany({
    data: unique.map((userId) => ({ userId, type: input.type, title: input.title, body: input.body, link: input.link ?? null })),
  });
}

/** Sends the email copy after the transaction commits. Delivery failures never fail the request. */
export async function emailUsers(userIds: string[], input: NotificationInput) {
  if (!EMAIL_TYPES.has(input.type) || userIds.length === 0) return;
  const users = await prisma.user.findMany({ where: { id: { in: userIds }, status: "ACTIVE" }, select: { email: true } });
  const base = process.env.APP_URL ?? "";
  await Promise.all(
    users.map((u) =>
      sendEmailSafely({ to: u.email, subject: input.title, text: `${input.body}${input.link ? `\n\n${base}${input.link}` : ""}` }),
    ),
  );
}

export async function internIdsInCohorts(db: Db, cohortIds: string[]): Promise<string[]> {
  if (cohortIds.length === 0) return [];
  const rows = await db.cohortMember.findMany({
    where: { cohortId: { in: cohortIds }, role: "INTERN", user: { status: { not: "DEACTIVATED" } } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

/** Shared inside one page render: the header bell and the notifications page show the same number. */
export const unreadNotificationCount = cache((userId: string) => prisma.notification.count({ where: { userId, readAt: null } }));

export async function listNotifications(actor: Actor, p: Pagination, unreadOnly = false) {
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: actor.userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...cursorArgs(p),
    }),
    unreadNotificationCount(actor.userId),
  ]);
  return { ...toPage(rows, p), unreadCount };
}

export async function markNotificationRead(actor: Actor, id: string) {
  const result = await prisma.notification.updateMany({
    where: { id, userId: actor.userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await prisma.notification.findFirst({ where: { id, userId: actor.userId }, select: { id: true } });
    if (!exists) throw new NotFoundError("Notification");
  }
  return { id, read: true };
}

export async function markAllNotificationsRead(actor: Actor) {
  const result = await prisma.notification.updateMany({
    where: { userId: actor.userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}
