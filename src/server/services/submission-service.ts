import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/database/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { SubmissionStatus } from "@/generated/prisma/client";
import { detectFileKind, extensionOf, sanitizeFileName, SUBMISSION_UPLOAD_KINDS } from "@/lib/validation/files";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission, requirePermission } from "@/server/authorization/guards";
import { canEvaluate, cohortIdsForUser, staffCohortScope } from "@/server/authorization/scope";
import { ConflictError, InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { getStorage, maxUploadBytes, storageTtl } from "@/server/storage/storage";
import { audit } from "./audit-service";

/** Published assignment in one of the intern's cohorts, inside a published program/module. */
async function loadAssignmentForIntern(actor: Actor, assignmentId: string) {
  requirePermission(actor, "assignments:submit");
  const cohorts = await cohortIdsForUser(actor.userId, ["INTERN"]);
  const a = await prisma.assignment.findFirst({
    where: {
      id: assignmentId,
      organizationId: actor.organizationId,
      status: "PUBLISHED",
      cohortId: { in: cohorts },
      module: { isPublished: true, program: { status: "PUBLISHED" } },
    },
  });
  if (!a) throw new NotFoundError("Assignment");
  return a;
}

export async function requestSubmissionFileUpload(
  actor: Actor,
  assignmentId: string,
  file: { fileName: string; mimeType: string; sizeBytes: number },
) {
  const a = await loadAssignmentForIntern(actor, assignmentId);
  if (!a.allowFile) throw new ValidationError("This assignment does not accept files.");
  if (!detectFileKind(file.fileName, file.mimeType, SUBMISSION_UPLOAD_KINDS)) {
    throw new ValidationError("This file type is not allowed. Use PDF, Office documents, images, ZIP or text files.");
  }
  if (file.sizeBytes > maxUploadBytes()) throw new ValidationError("The file is too large.");
  const key = `org/${actor.organizationId}/submissions/${assignmentId}/${actor.userId}/${randomUUID()}.${extensionOf(file.fileName)}`;
  const record = await prisma.submissionFile.create({
    data: {
      uploaderId: actor.userId,
      assignmentId,
      storageKey: key,
      fileName: sanitizeFileName(file.fileName),
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    },
  });
  const upload = await getStorage().createUploadUrl(key, file.mimeType, file.sizeBytes, storageTtl());
  return { fileId: record.id, upload };
}

/**
 * Creates a new submission version. Rules:
 * - first submission, or a resubmission only after a revision request;
 * - late submissions only when the assignment allows them (flagged `isLate`);
 * - formats must match the assignment; files must be uploaded by this intern for this assignment.
 */
export async function createSubmission(
  actor: Actor,
  assignmentId: string,
  input: { textResponse?: string | null; url?: string | null; fileIds: string[] },
) {
  const a = await loadAssignmentForIntern(actor, assignmentId);
  const now = new Date();
  const isLate = now > a.dueAt;
  if (isLate && !a.allowLateSubmissions) throw new InvalidStateError("The deadline has passed and late submissions are not allowed.");
  if (input.textResponse && !a.allowText) throw new ValidationError("This assignment does not accept text responses.");
  if (input.url && !a.allowUrl) throw new ValidationError("This assignment does not accept links.");
  if (input.fileIds.length > 0 && !a.allowFile) throw new ValidationError("This assignment does not accept files.");
  if (!input.textResponse && !input.url && input.fileIds.length === 0) throw new ValidationError("Add a response, a link or a file.");

  const files = input.fileIds.length
    ? await prisma.submissionFile.findMany({
        where: { id: { in: input.fileIds }, uploaderId: actor.userId, assignmentId, submissionId: null },
      })
    : [];
  if (files.length !== new Set(input.fileIds).size) throw new ValidationError("One or more files are invalid or already used.");
  for (const f of files) {
    const info = await getStorage().headObject(f.storageKey);
    if (!info || info.sizeBytes !== f.sizeBytes) throw new InvalidStateError(`The file "${f.fileName}" has not finished uploading.`);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const latest = await tx.assignmentSubmission.findFirst({ where: { assignmentId, internId: actor.userId, isLatest: true } });
      if (latest && latest.status !== "REVISION_REQUESTED") {
        throw new InvalidStateError("You already submitted this assignment. You can resubmit only when a revision is requested.");
      }
      if (latest) await tx.assignmentSubmission.update({ where: { id: latest.id }, data: { isLatest: false } });
      const submission = await tx.assignmentSubmission.create({
        data: {
          assignmentId,
          internId: actor.userId,
          version: (latest?.version ?? 0) + 1,
          textResponse: input.textResponse ?? null,
          url: input.url ?? null,
          submittedAt: now,
          isLate,
        },
      });
      if (files.length) {
        await tx.submissionFile.updateMany({ where: { id: { in: files.map((f) => f.id) } }, data: { submissionId: submission.id, uploadStatus: "READY" } });
      }
      await audit(tx, actor, "submission.created", "AssignmentSubmission", submission.id, { assignmentId, version: submission.version, isLate });
      return submission;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError("A submission was created at the same time. Reload the page.");
    }
    throw err;
  }
}

/** Access rule for one submission: owner intern, an allowed evaluator, or staff with read access to the cohort. */
async function loadSubmissionWithAccess(actor: Actor, submissionId: string) {
  const s = await prisma.assignmentSubmission.findUnique({
    where: { id: submissionId },
    include: { assignment: true },
  });
  if (!s || s.assignment.organizationId !== actor.organizationId) throw new NotFoundError("Submission");
  if (s.internId === actor.userId) return { submission: s, canEvaluate: false };
  const mentorCohorts = await cohortIdsForUser(actor.userId, ["MENTOR"]);
  const evaluator = canEvaluate(actor, s.assignment, mentorCohorts);
  if (evaluator) return { submission: s, canEvaluate: true };
  if (hasPermission(actor, "assessments:read")) {
    const scope = await staffCohortScope(actor);
    if (scope === null || scope.includes(s.assignment.cohortId)) return { submission: s, canEvaluate: false };
  }
  throw new NotFoundError("Submission");
}

export async function getSubmission(actor: Actor, submissionId: string) {
  const { submission, canEvaluate: evaluator } = await loadSubmissionWithAccess(actor, submissionId);
  const [full, history] = await Promise.all([
    prisma.assignmentSubmission.findUniqueOrThrow({
    where: { id: submissionId },
    include: {
      intern: { select: { id: true, name: true, email: true } },
      assignment: {
        select: {
          id: true,
          title: true,
          instructions: true,
          maxMarks: true,
          dueAt: true,
          cohort: { select: { id: true, name: true } },
          module: { select: { title: true, program: { select: { title: true } } } },
        },
      },
      files: { where: { uploadStatus: "READY" }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true } },
      evaluation: { include: { evaluator: { select: { id: true, name: true } } } },
    },
  }),
    prisma.assignmentSubmission.findMany({
    where: { assignmentId: submission.assignmentId, internId: submission.internId },
    orderBy: { version: "desc" },
    select: {
      id: true,
      version: true,
      status: true,
      submittedAt: true,
      isLate: true,
      isLatest: true,
      evaluation: { select: { score: true, decision: true, feedback: true, evaluatedAt: true, evaluator: { select: { name: true } } } },
    },
  }),
  ]);
  return { ...full, history, permissions: { canEvaluate: evaluator && full.isLatest && !full.evaluation } };
}

export async function getSubmissionFileUrl(actor: Actor, submissionId: string, fileId: string) {
  await loadSubmissionWithAccess(actor, submissionId);
  const file = await prisma.submissionFile.findFirst({ where: { id: fileId, submissionId, uploadStatus: "READY" } });
  if (!file) throw new NotFoundError("File");
  const ttl = storageTtl();
  return { url: await getStorage().createDownloadUrl(file.storageKey, file.fileName, ttl), expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
}

/**
 * Lists submissions.
 * - scope "mine": the intern's own submissions;
 * - scope "review": latest submissions the actor may evaluate;
 * - scope "all": latest submissions in the actor's cohort scope (read-only for some rows).
 */
export async function listSubmissions(
  actor: Actor,
  query: { status?: SubmissionStatus; cohortId?: string; assignmentId?: string; internId?: string; scope: "review" | "mine" | "all"; waiting?: boolean },
  p: Pagination,
) {
  const filters: Prisma.AssignmentSubmissionWhereInput = {
    ...(query.status ? { status: query.status } : query.waiting ? { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } : {}),
    ...(query.assignmentId ? { assignmentId: query.assignmentId } : {}),
  };
  let where: Prisma.AssignmentSubmissionWhereInput;
  if (query.scope === "mine" || hasPermission(actor, "assignments:submit")) {
    where = { ...filters, internId: actor.userId, assignment: { organizationId: actor.organizationId } };
  } else if (query.scope === "review") {
    requirePermission(actor, "submissions:evaluate");
    const mentorCohorts = await cohortIdsForUser(actor.userId, ["MENTOR"]);
    const assignmentWhere: Prisma.AssignmentWhereInput = actor.roles.includes("ADMIN")
      ? { organizationId: actor.organizationId }
      : {
          organizationId: actor.organizationId,
          OR: [{ evaluatorId: actor.userId }, ...(actor.roles.includes("MENTOR") ? [{ evaluatorId: null, cohortId: { in: mentorCohorts } }] : [])],
        };
    where = {
      ...filters,
      isLatest: true,
      ...(query.internId ? { internId: query.internId } : {}),
      assignment: { ...assignmentWhere, ...(query.cohortId ? { cohortId: query.cohortId } : {}) },
    };
  } else {
    requirePermission(actor, "assessments:read");
    const scope = await staffCohortScope(actor);
    where = {
      ...filters,
      isLatest: true,
      ...(query.internId ? { internId: query.internId } : {}),
      assignment: {
        organizationId: actor.organizationId,
        ...(scope === null ? {} : { cohortId: { in: scope } }),
        ...(query.cohortId ? { AND: [{ cohortId: query.cohortId }] } : {}),
      },
    };
  }
  const rows = await prisma.assignmentSubmission.findMany({
    where,
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      version: true,
      status: true,
      submittedAt: true,
      isLate: true,
      isLatest: true,
      intern: { select: { id: true, name: true } },
      assignment: { select: { id: true, title: true, maxMarks: true, dueAt: true, cohort: { select: { id: true, name: true } } } },
      evaluation: { select: { score: true, decision: true, evaluatedAt: true } },
    },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}
