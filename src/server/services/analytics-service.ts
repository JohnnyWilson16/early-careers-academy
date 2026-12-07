import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { hasRole, isAdmin, requirePermission } from "@/server/authorization/guards";
import { assertCanViewIntern, assertCohortVisible, cohortIdsForUser, internModuleWhere, staffCohortScope } from "@/server/authorization/scope";
import { ForbiddenError } from "@/server/errors/app-error";
import { audit } from "./audit-service";
import { computeProgressForInterns, getMyProgress } from "./progress-service";
import { isResultReleased } from "./quiz-scoring";
import { toCsv } from "@/lib/utils/csv";

const WAITING = ["SUBMITTED", "UNDER_REVIEW"] as const;

/** Oldest submissions that wait for an evaluation. `where` carries the caller's scope. */
function waitingSubmissions(where: object, take = 5) {
  return prisma.assignmentSubmission.findMany({
    where: { ...where, isLatest: true, status: { in: [...WAITING] } },
    orderBy: { submittedAt: "asc" },
    take,
    select: { id: true, status: true, submittedAt: true, isLate: true, intern: { select: { name: true } }, assignment: { select: { title: true } } },
  });
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);

/** Admin overview. Counts use indexed aggregates; per-intern progress is computed only for active cohorts. */
export async function getAdminAnalytics(actor: Actor) {
  requirePermission(actor, "analytics:read");
  if (!isAdmin(actor)) throw new ForbiddenError();
  const org = actor.organizationId;
  const now = new Date();
  const [totalInterns, activeCohorts, activePrograms, openAssignments, pendingEvaluations, quizAgg, passCount, waiting, pendingInvitations] = await Promise.all([
    prisma.user.count({ where: { organizationId: org, status: { not: "DEACTIVATED" }, roles: { some: { role: { key: "INTERN" } } } } }),
    prisma.cohort.findMany({ where: { organizationId: org, status: "ACTIVE" }, select: { id: true, name: true, startDate: true, endDate: true }, orderBy: { name: "asc" }, take: 50 }),
    prisma.program.count({ where: { organizationId: org, status: "PUBLISHED" } }),
    prisma.assignment.count({ where: { organizationId: org, status: "PUBLISHED", dueAt: { gte: now } } }),
    prisma.assignmentSubmission.count({ where: { isLatest: true, status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, assignment: { organizationId: org } } }),
    prisma.quizAttempt.aggregate({ where: { status: { not: "IN_PROGRESS" }, quiz: { organizationId: org } }, _avg: { percentage: true }, _count: { _all: true } }),
    prisma.quizAttempt.count({ where: { status: { not: "IN_PROGRESS" }, passed: true, quiz: { organizationId: org } } }),
    waitingSubmissions({ assignment: { organizationId: org } }),
    prisma.user.count({ where: { organizationId: org, status: "INVITED" } }),
  ]);

  const cohortRows = (await cohortSummaries(actor, activeCohorts)).map((row, i) => ({ ...row, startDate: activeCohorts[i]!.startDate, endDate: activeCohorts[i]!.endDate }));
  const completedProgramEnrolments = cohortRows.reduce((s, c) => s + c.completedProgramEnrolments, 0);

  return {
    totals: {
      interns: totalInterns,
      activeCohorts: activeCohorts.length,
      activePrograms,
      completedProgramEnrolments,
      openAssignments,
      pendingEvaluations,
      quizAttempts: quizAgg._count._all,
      quizAverage: quizAgg._avg.percentage === null ? null : Math.round(Number(quizAgg._avg.percentage) * 10) / 10,
      quizPassRate: quizAgg._count._all ? Math.round((passCount / quizAgg._count._all) * 1000) / 10 : null,
    },
    cohorts: cohortRows,
    waiting,
    pendingInvitations,
  };
}

/**
 * One summary row per cohort, in the given order. The number of queries does not grow with the number of
 * cohorts: members, progress and waiting counts are each read once for all cohorts. An intern's progress
 * does not depend on which cohort asks, so each row holds the same values as a per-cohort computation.
 */
async function cohortSummaries(actor: Actor, cohorts: { id: string; name: string }[]) {
  const cohortIds = cohorts.map((c) => c.id);
  const [members, assignments] = await Promise.all([
    prisma.cohortMember.findMany({ where: { cohortId: { in: cohortIds }, role: "INTERN" }, select: { cohortId: true, userId: true } }),
    prisma.assignment.findMany({
      where: { cohortId: { in: cohortIds } },
      select: { cohortId: true, _count: { select: { submissions: { where: { isLatest: true, status: { in: [...WAITING] } } } } } },
    }),
  ]);
  const progress = await computeProgressForInterns(actor.organizationId, [...new Set(members.map((m) => m.userId))]);
  return cohorts.map((c) => {
    const interns = members.filter((m) => m.cohortId === c.id);
    const values = interns.map((i) => progress.get(i.userId)!);
    return {
      id: c.id,
      name: c.name,
      internCount: interns.length,
      averageCompletion: avg(values.map((v) => v.completion)),
      averageQuiz: avg(values.flatMap((v) => (v.quizAverage === null ? [] : [v.quizAverage]))),
      averageAssignment: avg(values.flatMap((v) => (v.assignmentAverage === null ? [] : [v.assignmentAverage]))),
      pendingEvaluations: assignments.filter((x) => x.cohortId === c.id).reduce((n, x) => n + x._count.submissions, 0),
      completedProgramEnrolments: values.reduce((n, v) => n + v.programs.filter((p) => p.totalItems > 0 && p.completedItems === p.totalItems).length, 0),
    };
  });
}

/** Per-intern report rows for a cohort. Used by the cohort analytics page and CSV export. */
export async function getCohortReport(actor: Actor, cohortId: string) {
  requirePermission(actor, "analytics:read");
  const cohort = await assertCohortVisible(actor, cohortId);
  const interns = await prisma.cohortMember.findMany({
    where: { cohortId, role: "INTERN" },
    select: { user: { select: { id: true, name: true, email: true, status: true, lastLoginAt: true } } },
    orderBy: { user: { name: "asc" } },
  });
  const ids = interns.map((i) => i.user.id);
  const [progress, subs, assignmentsInCohort] = await Promise.all([
    computeProgressForInterns(actor.organizationId, ids),
    prisma.assignmentSubmission.groupBy({
      by: ["internId", "status"],
      where: { internId: { in: ids }, isLatest: true, assignment: { cohortId } },
      _count: { _all: true },
    }),
    prisma.assignment.count({ where: { cohortId, status: "PUBLISHED" } }),
  ]);
  const rows = interns.map(({ user }) => {
    const p = progress.get(user.id)!;
    const count = (status: string) => subs.find((s) => s.internId === user.id && s.status === status)?._count._all ?? 0;
    const submitted = subs.filter((s) => s.internId === user.id).reduce((s, x) => s + x._count._all, 0);
    return {
      internId: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      completion: p.completion,
      completedItems: p.completedItems,
      totalItems: p.totalItems,
      quizAverage: p.quizAverage,
      quizzesCompleted: p.quizzesCompleted,
      assignmentAverage: p.assignmentAverage,
      assignmentsPublished: assignmentsInCohort,
      assignmentsSubmitted: submitted,
      assignmentsAccepted: count("ACCEPTED"),
      revisionsRequested: count("REVISION_REQUESTED"),
      awaitingReview: count("SUBMITTED") + count("UNDER_REVIEW"),
    };
  });
  return {
    cohort: { id: cohort.id, name: cohort.name, startDate: cohort.startDate, endDate: cohort.endDate, status: cohort.status },
    summary: {
      internCount: rows.length,
      averageCompletion: avg(rows.map((r) => r.completion)),
      averageQuiz: avg(rows.flatMap((r) => (r.quizAverage === null ? [] : [r.quizAverage]))),
      averageAssignment: avg(rows.flatMap((r) => (r.assignmentAverage === null ? [] : [r.assignmentAverage]))),
    },
    rows,
  };
}

/** Individual intern analytics: progress, quiz history and submission history. */
export async function getInternAnalytics(actor: Actor, internId: string) {
  const intern = await assertCanViewIntern(actor, internId);
  const self = actor.userId === internId;
  const [progressMap, attempts, submissions, cohorts] = await Promise.all([
    computeProgressForInterns(actor.organizationId, [internId], { respectResultVisibility: self }),
    prisma.quizAttempt.findMany({
      where: { userId: internId, status: { not: "IN_PROGRESS" } },
      orderBy: { submittedAt: "desc" },
      take: 50,
      select: {
        id: true,
        attemptNumber: true,
        status: true,
        submittedAt: true,
        score: true,
        maxScore: true,
        percentage: true,
        passed: true,
        quiz: { select: { id: true, title: true, resultVisibility: true, availableUntil: true } },
      },
    }),
    prisma.assignmentSubmission.findMany({
      where: { internId, isLatest: true },
      orderBy: { submittedAt: "desc" },
      take: 50,
      select: {
        id: true,
        version: true,
        status: true,
        submittedAt: true,
        isLate: true,
        assignment: { select: { id: true, title: true, maxMarks: true } },
        evaluation: { select: { score: true, feedback: true, decision: true, evaluatedAt: true } },
      },
    }),
    prisma.cohortMember.findMany({ where: { userId: internId, role: "INTERN" }, select: { cohort: { select: { id: true, name: true } } } }),
  ]);
  const progress = progressMap.get(internId)!;
  const now = new Date();
  return {
    intern,
    cohorts: cohorts.map((c) => c.cohort),
    progress,
    quizHistory: attempts.map((a) => {
      const released = !self || isResultReleased(a.quiz.resultVisibility, a.quiz.availableUntil, now);
      return {
        id: a.id,
        quiz: { id: a.quiz.id, title: a.quiz.title },
        attemptNumber: a.attemptNumber,
        status: a.status,
        submittedAt: a.submittedAt,
        score: released ? a.score : null,
        maxScore: released ? a.maxScore : null,
        percentage: released && a.percentage !== null ? Number(a.percentage) : null,
        passed: released ? a.passed : null,
      };
    }),
    submissions,
  };
}

/** Intern dashboard: progress, deadlines, pending work, recent scores and feedback. */
export async function getInternDashboard(actor: Actor) {
  const now = new Date();
  // Progress is independent of the lists below, so it runs beside them and not before them.
  const progressPromise = getMyProgress(actor);
  const [cohorts, moduleWhere] = await Promise.all([cohortIdsForUser(actor.userId, ["INTERN"]), internModuleWhere(actor)]);
  const [progress, assignments, quizzes, feedback, recentAttempts, inProgressAttempt, myCohorts] = await Promise.all([
    progressPromise,
    prisma.assignment.findMany({
      where: { status: "PUBLISHED", cohortId: { in: cohorts }, module: { isPublished: true, program: { status: "PUBLISHED" } } },
      orderBy: { dueAt: "asc" },
      select: {
        id: true,
        title: true,
        dueAt: true,
        allowLateSubmissions: true,
        submissions: { where: { internId: actor.userId, isLatest: true }, select: { status: true } },
      },
    }),
    prisma.quiz.findMany({
      where: { status: "PUBLISHED", module: moduleWhere, OR: [{ availableUntil: null }, { availableUntil: { gt: now } }] },
      orderBy: [{ availableUntil: { sort: "asc", nulls: "last" } }],
      select: {
        id: true,
        title: true,
        availableUntil: true,
        maxAttempts: true,
        attempts: { where: { userId: actor.userId }, select: { status: true } },
      },
    }),
    prisma.submissionEvaluation.findMany({
      where: { submission: { internId: actor.userId } },
      orderBy: { evaluatedAt: "desc" },
      take: 3,
      select: {
        feedback: true,
        decision: true,
        score: true,
        evaluatedAt: true,
        evaluator: { select: { name: true } },
        submission: { select: { assignment: { select: { id: true, title: true, maxMarks: true } } } },
      },
    }),
    prisma.quizAttempt.findMany({
      where: { userId: actor.userId, status: { not: "IN_PROGRESS" } },
      orderBy: { submittedAt: "desc" },
      take: 5,
      select: { id: true, percentage: true, passed: true, submittedAt: true, quiz: { select: { title: true, resultVisibility: true, availableUntil: true } } },
    }),
    prisma.quizAttempt.findFirst({
      where: { userId: actor.userId, status: "IN_PROGRESS", expiresAt: { gt: now } },
      orderBy: { expiresAt: "asc" },
      select: { id: true, expiresAt: true, quiz: { select: { title: true } } },
    }),
    prisma.cohort.findMany({ where: { id: { in: cohorts }, status: "ACTIVE" }, select: { id: true, name: true, startDate: true, endDate: true }, orderBy: { startDate: "asc" } }),
  ]);
  const pendingAssignments = assignments.filter(
    (a) => (a.submissions.length === 0 || a.submissions[0]!.status === "REVISION_REQUESTED") && (a.dueAt > now || a.allowLateSubmissions),
  );
  const pendingQuizzes = quizzes.filter((q) => !q.attempts.some((a) => a.status !== "IN_PROGRESS") && q.attempts.length < q.maxAttempts);
  const upcomingDeadlines = [
    ...pendingAssignments.filter((a) => a.dueAt > now).map((a) => ({ kind: "assignment" as const, id: a.id, title: a.title, dueAt: a.dueAt })),
    ...pendingQuizzes.filter((q) => q.availableUntil).map((q) => ({ kind: "quiz" as const, id: q.id, title: q.title, dueAt: q.availableUntil! })),
  ]
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .slice(0, 6);
  return {
    progress,
    inProgressAttempt,
    cohorts: myCohorts,
    upcomingDeadlines,
    pendingAssignments: pendingAssignments.map(({ submissions, ...a }) => ({ ...a, status: submissions[0]?.status ?? "NOT_SUBMITTED" })),
    pendingQuizzes: pendingQuizzes.map(({ attempts, ...q }) => ({ ...q, attemptsUsed: attempts.length })),
    latestFeedback: feedback,
    recentScores: recentAttempts.map((a) => {
      const released = isResultReleased(a.quiz.resultVisibility, a.quiz.availableUntil, now);
      return { id: a.id, title: a.quiz.title, submittedAt: a.submittedAt, percentage: released && a.percentage !== null ? Number(a.percentage) : null, passed: released ? a.passed : null };
    }),
  };
}

/** Trainer dashboard, limited to cohorts the trainer trains. */
export async function getTrainerAnalytics(actor: Actor) {
  requirePermission(actor, "analytics:read");
  const cohortIds = isAdmin(actor) ? null : await cohortIdsForUser(actor.userId, ["TRAINER"]);
  const cohorts = await prisma.cohort.findMany({
    where: { organizationId: actor.organizationId, ...(cohortIds ? { id: { in: cohortIds } } : {}) },
    select: { id: true, name: true, status: true, startDate: true, endDate: true },
    orderBy: { name: "asc" },
    take: 50,
  });
  const ids = cohorts.map((c) => c.id);
  const internRows = await prisma.cohortMember.findMany({ where: { cohortId: { in: ids }, role: "INTERN" }, select: { userId: true, cohortId: true, user: { select: { lastLoginAt: true } } } });
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const uniqueInterns = [...new Set(internRows.map((r) => r.userId))];
  const activeThisWeek = new Set(internRows.filter((r) => r.user.lastLoginAt && r.user.lastLoginAt > weekAgo).map((r) => r.userId)).size;
  // Progress, the quiz figures and the three counts are independent: they run side by side.
  const quizFigures = prisma.quiz
    .findMany({
      where: { organizationId: actor.organizationId, status: "PUBLISHED", module: { program: { cohorts: { some: { cohortId: { in: ids } } } } } },
      select: { id: true, title: true, passingPercent: true },
      take: 50,
    })
    .then(async (quizzes) => ({
      quizzes,
      quizStats: await prisma.quizAttempt.groupBy({
        by: ["quizId"],
        where: { quizId: { in: quizzes.map((q) => q.id) }, status: { not: "IN_PROGRESS" }, userId: { in: uniqueInterns } },
        _avg: { percentage: true },
        _count: { _all: true },
      }),
    }));
  const [progress, { quizzes, quizStats }, pendingReviews, draftQuizzes, draftAssignments] = await Promise.all([
    computeProgressForInterns(actor.organizationId, uniqueInterns),
    quizFigures,
    prisma.assignmentSubmission.count({ where: { isLatest: true, status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, assignment: { cohortId: { in: ids } } } }),
    prisma.quiz.count({ where: { createdById: actor.userId, status: "DRAFT" } }),
    prisma.assignment.count({ where: { createdById: actor.userId, status: "DRAFT" } }),
  ]);

  // Module completion: average completion per module across the trainer's interns.
  const moduleAgg = new Map<string, { title: string; program: string; values: number[] }>();
  for (const p of progress.values()) {
    for (const prog of p.programs) {
      for (const m of prog.modules) {
        if (m.completion === null) continue;
        const entry = moduleAgg.get(m.id) ?? { title: m.title, program: prog.title, values: [] };
        entry.values.push(m.completion);
        moduleAgg.set(m.id, entry);
      }
    }
  }

  return {
    cohorts: cohorts.map((c) => {
      const members = internRows.filter((r) => r.cohortId === c.id).map((r) => r.userId);
      return { ...c, internCount: members.length, averageCompletion: avg(members.map((id) => progress.get(id)?.completion ?? 0)) };
    }),
    engagement: { interns: uniqueInterns.length, activeThisWeek },
    moduleCompletion: [...moduleAgg.entries()].map(([id, v]) => ({ id, title: v.title, program: v.program, averageCompletion: avg(v.values) })).slice(0, 20),
    quizPerformance: quizzes.map((q) => {
      const s = quizStats.find((x) => x.quizId === q.id);
      return { id: q.id, title: q.title, passingPercent: q.passingPercent, attempts: s?._count._all ?? 0, average: s?._avg.percentage == null ? null : Math.round(Number(s._avg.percentage) * 10) / 10 };
    }),
    pendingWork: { pendingReviews, draftQuizzes, draftAssignments },
  };
}

/** Mentor dashboard: assigned interns, review queue size, revision requests, interns who need support. */
export async function getMentorAnalytics(actor: Actor) {
  requirePermission(actor, "analytics:read");
  if (!hasRole(actor, "MENTOR") && !isAdmin(actor)) throw new ForbiddenError();
  const cohortIds = (await staffCohortScope(actor)) ?? (await prisma.cohort.findMany({ where: { organizationId: actor.organizationId }, select: { id: true } })).map((c) => c.id);
  const mentorCohorts = await cohortIdsForUser(actor.userId, ["MENTOR"]);
  const internRows = await prisma.cohortMember.findMany({
    where: { cohortId: { in: cohortIds }, role: "INTERN" },
    select: { userId: true, cohort: { select: { id: true, name: true, startDate: true, endDate: true, status: true } }, user: { select: { name: true, email: true } } },
  });
  const internIds = [...new Set(internRows.map((r) => r.userId))];
  const reviewWhere = {
    isLatest: true,
    assignment: { organizationId: actor.organizationId, OR: [{ evaluatorId: actor.userId }, { evaluatorId: null, cohortId: { in: mentorCohorts } }] },
  };
  const [progress, pendingReviews, revisionRequests, evaluatedThisWeek, queue] = await Promise.all([
    computeProgressForInterns(actor.organizationId, internIds),
    prisma.assignmentSubmission.count({ where: { ...reviewWhere, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
    prisma.assignmentSubmission.count({ where: { ...reviewWhere, status: "REVISION_REQUESTED" } }),
    prisma.submissionEvaluation.count({ where: { evaluatorId: actor.userId, evaluatedAt: { gte: new Date(Date.now() - 7 * 86400_000) } } }),
    waitingSubmissions({ assignment: reviewWhere.assignment }),
  ]);
  const interns = internIds.map((id) => {
    const row = internRows.find((r) => r.userId === id)!;
    const p = progress.get(id)!;
    const needsSupport = p.totalItems > 0 && (p.completion < 50 || (p.quizAverage !== null && p.quizAverage < 50));
    return { id, name: row.user.name, email: row.user.email, cohort: row.cohort, completion: p.completion, quizAverage: p.quizAverage, assignmentAverage: p.assignmentAverage, needsSupport };
  });
  interns.sort((a, b) => Number(b.needsSupport) - Number(a.needsSupport) || a.completion - b.completion);
  return { totals: { interns: interns.length, pendingReviews, revisionRequests, evaluatedThisWeek }, interns, queue, cohorts: [...new Map(internRows.map((r) => [r.cohort.id, r.cohort])).values()].filter((c) => c.status === "ACTIVE") };
}

/** CSV export of a cohort report. Requires `reports:export` and is audited. */
export async function exportCohortReportCsv(actor: Actor, cohortId: string) {
  requirePermission(actor, "reports:export");
  const report = await getCohortReport(actor, cohortId);
  await audit(prisma, actor, "report.exported", "Cohort", cohortId, { rows: report.rows.length });
  const csv = toCsv(
    ["Intern", "Email", "Status", "Completion %", "Completed items", "Total items", "Quiz average %", "Quizzes completed", "Assignment average %", "Assignments published", "Assignments submitted", "Accepted", "Revisions requested", "Awaiting review", "Last login"],
    report.rows.map((r) => [r.name, r.email, r.status, r.completion, r.completedItems, r.totalItems, r.quizAverage, r.quizzesCompleted, r.assignmentAverage, r.assignmentsPublished, r.assignmentsSubmitted, r.assignmentsAccepted, r.revisionsRequested, r.awaitingReview, r.lastLoginAt]),
  );
  const safeName = report.cohort.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  return { csv, fileName: `cohort-report-${safeName}-${new Date().toISOString().slice(0, 10)}.csv` };
}
