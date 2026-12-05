import "server-only";
import { prisma } from "@/lib/database/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { requirePermission } from "@/server/authorization/guards";
import { canEvaluate, cohortIdsForUser } from "@/server/authorization/scope";
import { ConflictError, InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { emailUsers, notifyUsers } from "./notification-service";

async function loadForEvaluation(actor: Actor, submissionId: string) {
  requirePermission(actor, "submissions:evaluate");
  const s = await prisma.assignmentSubmission.findUnique({ where: { id: submissionId }, include: { assignment: true, evaluation: true } });
  if (!s || s.assignment.organizationId !== actor.organizationId) throw new NotFoundError("Submission");
  const mentorCohorts = await cohortIdsForUser(actor.userId, ["MENTOR"]);
  if (!canEvaluate(actor, s.assignment, mentorCohorts)) throw new NotFoundError("Submission");
  // The intern must still be in the assignment's cohort.
  const member = await prisma.cohortMember.findFirst({ where: { cohortId: s.assignment.cohortId, userId: s.internId, role: "INTERN" } });
  if (!member) throw new NotFoundError("Submission");
  return s;
}

/** Marks a submission as under review so other reviewers and the intern can see work has started. */
export async function startReview(actor: Actor, submissionId: string) {
  const s = await loadForEvaluation(actor, submissionId);
  if (!s.isLatest) throw new InvalidStateError("Only the latest version can be reviewed.");
  if (s.status === "UNDER_REVIEW") return { id: s.id, status: s.status };
  if (s.status !== "SUBMITTED") throw new InvalidStateError("This submission is not waiting for review.");
  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignmentSubmission.update({ where: { id: submissionId }, data: { status: "UNDER_REVIEW" } });
    await audit(tx, actor, "submission.review_started", "AssignmentSubmission", submissionId);
    return { id: updated.id, status: updated.status };
  });
}

/**
 * Records the evaluation for the latest submission version. Score is required for acceptance
 * and must be between 0 and the assignment's maximum marks.
 */
export async function evaluateSubmission(
  actor: Actor,
  submissionId: string,
  input: { decision: "ACCEPTED" | "REVISION_REQUESTED"; score?: number | null; feedback: string },
) {
  const s = await loadForEvaluation(actor, submissionId);
  if (!s.isLatest) throw new InvalidStateError("Only the latest version can be evaluated.");
  if (s.evaluation || (s.status !== "SUBMITTED" && s.status !== "UNDER_REVIEW")) {
    throw new InvalidStateError("This submission is already evaluated.");
  }
  const score = input.score ?? null;
  if (input.decision === "ACCEPTED" && score === null) throw new ValidationError("Enter a score to accept the submission.");
  if (score !== null && (score < 0 || score > s.assignment.maxMarks)) {
    throw new ValidationError(`Score must be between 0 and ${s.assignment.maxMarks}.`);
  }
  const notification =
    input.decision === "ACCEPTED"
      ? { type: "EVALUATION_COMPLETED" as const, title: `Evaluated: ${s.assignment.title}`, body: `Your submission was accepted with ${score}/${s.assignment.maxMarks}.` }
      : { type: "REVISION_REQUESTED" as const, title: `Revision requested: ${s.assignment.title}`, body: "Your mentor asked for changes. Read the feedback and resubmit." };
  const link = `/intern/assignments/${s.assignmentId}`;
  try {
    const evaluation = await prisma.$transaction(async (tx) => {
      const claimed = await tx.assignmentSubmission.updateMany({
        where: { id: submissionId, isLatest: true, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
        data: { status: input.decision },
      });
      if (claimed.count !== 1) throw new InvalidStateError("This submission is already evaluated.");
      const ev = await tx.submissionEvaluation.create({
        data: { submissionId, evaluatorId: actor.userId, score, feedback: input.feedback, decision: input.decision },
      });
      await notifyUsers(tx, [s.internId], { ...notification, link });
      await audit(tx, actor, "submission.evaluated", "AssignmentSubmission", submissionId, {
        decision: input.decision,
        score,
        maxMarks: s.assignment.maxMarks,
      });
      return ev;
    });
    await emailUsers([s.internId], { ...notification, link });
    return evaluation;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError("This submission was evaluated by someone else.");
    }
    throw err;
  }
}

export async function listMyEvaluations(actor: Actor, p: Pagination) {
  requirePermission(actor, "submissions:evaluate");
  const rows = await prisma.submissionEvaluation.findMany({
    where: { evaluatorId: actor.userId },
    orderBy: [{ evaluatedAt: "desc" }, { id: "asc" }],
    include: {
      submission: {
        select: {
          id: true,
          version: true,
          intern: { select: { id: true, name: true } },
          assignment: { select: { id: true, title: true, maxMarks: true, cohort: { select: { name: true } } } },
        },
      },
    },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}
