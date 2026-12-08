import { prisma } from "@/lib/database/prisma";
import { logger } from "@/lib/logger";
import { formatDateTime } from "@/lib/utils/format";
import { finalizeExpiredAttempts } from "@/server/services/quiz-attempt-service";
import { emailUsers, internIdsInCohorts, notifyUsers } from "@/server/services/notification-service";

/**
 * Sends one reminder per assignment ~24h before the deadline to interns who have not submitted.
 * `reminderSentAt` is claimed with a conditional update, so parallel runs do not double-send.
 */
export async function sendDeadlineReminders(now = new Date()) {
  const soon = new Date(now.getTime() + 24 * 3600 * 1000);
  const due = await prisma.assignment.findMany({
    where: { status: "PUBLISHED", reminderSentAt: null, dueAt: { gt: now, lte: soon } },
    select: { id: true, title: true, dueAt: true, cohortId: true },
    take: 200,
  });
  let sent = 0;
  for (const a of due) {
    const claimed = await prisma.assignment.updateMany({ where: { id: a.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (claimed.count !== 1) continue;
    const interns = await internIdsInCohorts(prisma, [a.cohortId]);
    const submitted = await prisma.assignmentSubmission.findMany({ where: { assignmentId: a.id, internId: { in: interns }, isLatest: true }, select: { internId: true } });
    const done = new Set(submitted.map((s) => s.internId));
    const targets = interns.filter((id) => !done.has(id));
    const input = {
      type: "DEADLINE_UPCOMING" as const,
      title: `Due soon: ${a.title}`,
      body: `This assignment is due ${formatDateTime(a.dueAt)}.`,
      link: `/intern/assignments/${a.id}`,
    };
    await notifyUsers(prisma, targets, input);
    await emailUsers(targets, input);
    sent += targets.length;
  }
  return { assignments: due.length, notificationsSent: sent };
}

export async function runAllJobs() {
  const attempts = await finalizeExpiredAttempts();
  const reminders = await sendDeadlineReminders();
  logger.info("jobs.completed", { attempts, reminders });
  return { attempts, reminders };
}
