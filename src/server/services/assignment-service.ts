import "server-only";
import { formatDateTime } from "@/lib/utils/format";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/database/prisma";
import type { Prisma, PublishStatus } from "@/generated/prisma/client";
import { detectFileKind, extensionOf, sanitizeFileName, SUBMISSION_UPLOAD_KINDS } from "@/lib/validation/files";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission, isAdmin, requirePermission } from "@/server/authorization/guards";
import { cohortIdsForUser, loadModuleForManage, manageableProgramWhere, staffCohortScope } from "@/server/authorization/scope";
import { InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { getStorage, maxUploadBytes, storageTtl } from "@/server/storage/storage";
import { audit } from "./audit-service";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

export interface ReferenceFile {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

interface AssignmentInput {
  title?: string;
  description?: string | null;
  instructions?: string;
  dueAt?: Date;
  maxMarks?: number;
  allowText?: boolean;
  allowUrl?: boolean;
  allowFile?: boolean;
  allowLateSubmissions?: boolean;
  evaluatorId?: string | null;
}

/** Trainers may manage assignments only for cohorts they train and programs they manage. */
async function assertTrainsCohort(actor: Actor, cohortId: string) {
  if (isAdmin(actor)) return;
  const cohorts = await cohortIdsForUser(actor.userId, ["TRAINER"]);
  if (!cohorts.includes(cohortId)) throw new NotFoundError("Cohort");
}

async function validateEvaluator(actor: Actor, evaluatorId: string, cohortId: string) {
  const evaluator = await prisma.user.findFirst({
    where: {
      id: evaluatorId,
      organizationId: actor.organizationId,
      status: "ACTIVE",
      OR: [
        { roles: { some: { role: { key: "ADMIN" } } } },
        { cohortMemberships: { some: { cohortId, role: { in: ["MENTOR", "TRAINER"] } } } },
      ],
    },
    select: { id: true },
  });
  if (!evaluator) throw new ValidationError("The evaluator must be an active mentor or trainer of this cohort.");
}

export async function loadAssignmentForManage(actor: Actor, assignmentId: string) {
  requirePermission(actor, "assignments:manage");
  const programWhere = await manageableProgramWhere(actor);
  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, organizationId: actor.organizationId, module: { program: programWhere } },
  });
  if (!assignment) throw new NotFoundError("Assignment");
  await assertTrainsCohort(actor, assignment.cohortId);
  return assignment;
}

export async function createAssignment(actor: Actor, input: AssignmentInput & { moduleId: string; cohortId: string; title: string; instructions: string; dueAt: Date; maxMarks: number }) {
  requirePermission(actor, "assignments:manage");
  const mod = await loadModuleForManage(actor, input.moduleId);
  const cohort = await prisma.cohort.findFirst({ where: { id: input.cohortId, organizationId: actor.organizationId } });
  if (!cohort) throw new NotFoundError("Cohort");
  await assertTrainsCohort(actor, input.cohortId);
  const linked = await prisma.programCohort.findUnique({ where: { programId_cohortId: { programId: mod.programId, cohortId: input.cohortId } } });
  if (!linked) throw new ValidationError("Assign the program to this cohort before creating assignments for it.");
  if (input.evaluatorId) await validateEvaluator(actor, input.evaluatorId, input.cohortId);
  return prisma.$transaction(async (tx) => {
    const a = await tx.assignment.create({
      data: {
        organizationId: actor.organizationId,
        moduleId: input.moduleId,
        cohortId: input.cohortId,
        evaluatorId: input.evaluatorId ?? null,
        title: input.title,
        description: input.description ?? null,
        instructions: input.instructions,
        dueAt: input.dueAt,
        maxMarks: input.maxMarks,
        allowText: input.allowText ?? true,
        allowUrl: input.allowUrl ?? false,
        allowFile: input.allowFile ?? false,
        allowLateSubmissions: input.allowLateSubmissions ?? false,
        createdById: actor.userId,
      },
    });
    await audit(tx, actor, "assignment.created", "Assignment", a.id, { moduleId: a.moduleId, cohortId: a.cohortId });
    return a;
  });
}

export async function updateAssignment(actor: Actor, assignmentId: string, input: AssignmentInput & { status?: PublishStatus }) {
  const existing = await loadAssignmentForManage(actor, assignmentId);
  if (input.evaluatorId) await validateEvaluator(actor, input.evaluatorId, existing.cohortId);
  if (input.maxMarks !== undefined && input.maxMarks !== existing.maxMarks) {
    const evaluated = await prisma.submissionEvaluation.count({ where: { submission: { assignmentId } } });
    if (evaluated > 0) throw new InvalidStateError("Maximum marks cannot change after evaluations exist.");
  }
  const formats = {
    allowText: input.allowText ?? existing.allowText,
    allowUrl: input.allowUrl ?? existing.allowUrl,
    allowFile: input.allowFile ?? existing.allowFile,
  };
  if (!formats.allowText && !formats.allowUrl && !formats.allowFile) throw new ValidationError("Allow at least one submission format.");
  const publishing = input.status === "PUBLISHED" && existing.status !== "PUBLISHED";
  return prisma.$transaction(async (tx) => {
    const { status, ...rest } = input;
    const a = await tx.assignment.update({
      where: { id: assignmentId },
      data: { ...rest, status, ...(publishing ? { publishedAt: new Date() } : {}) },
    });
    await audit(tx, actor, publishing ? "assignment.published" : "assignment.updated", "Assignment", assignmentId, { fields: Object.keys(input) });
    if (publishing) {
      await notifyUsers(tx, await internIdsInCohorts(tx, [a.cohortId]), {
        type: "ASSIGNMENT_PUBLISHED",
        title: `New assignment: ${a.title}`,
        body: `Due ${formatDateTime(a.dueAt)}.`,
        link: `/intern/assignments/${a.id}`,
      });
    }
    return a;
  });
}

const staffInclude = {
  module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } },
  cohort: { select: { id: true, name: true } },
  evaluator: { select: { id: true, name: true } },
} satisfies Prisma.AssignmentInclude;

export async function listAssignments(actor: Actor, p: Pagination, filters: { cohortId?: string; moduleId?: string } = {}) {
  if (hasPermission(actor, "assignments:submit")) {
    const cohorts = await cohortIdsForUser(actor.userId, ["INTERN"]);
    const rows = await prisma.assignment.findMany({
      where: {
        organizationId: actor.organizationId,
        status: "PUBLISHED",
        cohortId: { in: cohorts },
        module: { isPublished: true, program: { status: "PUBLISHED" } },
        ...(filters.moduleId ? { moduleId: filters.moduleId } : {}),
      },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      include: {
        module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } },
        submissions: {
          where: { internId: actor.userId, isLatest: true },
          select: { id: true, status: true, version: true, submittedAt: true, isLate: true, evaluation: { select: { score: true } } },
        },
      },
      ...cursorArgs(p),
    });
    const page = toPage(rows, p);
    return { ...page, items: page.items.map(({ submissions, ...a }) => ({ ...a, latestSubmission: submissions[0] ?? null })) };
  }
  requirePermission(actor, "assessments:read");
  const scope = await staffCohortScope(actor);
  const rows = await prisma.assignment.findMany({
    where: {
      organizationId: actor.organizationId,
      // Two conditions on the same column: a spread would let the filter overwrite the scope.
      AND: [scope === null ? {} : { cohortId: { in: scope } }, filters.cohortId ? { cohortId: filters.cohortId } : {}],
      ...(filters.moduleId ? { moduleId: filters.moduleId } : {}),
    },
    orderBy: [{ dueAt: "desc" }, { id: "asc" }],
    include: { ...staffInclude, _count: { select: { submissions: { where: { isLatest: true } } } } },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}

/** Staff (scope) or intern (published, in cohort) view of an assignment. */
export async function getAssignment(actor: Actor, assignmentId: string) {
  if (hasPermission(actor, "assignments:submit")) {
    const cohorts = await cohortIdsForUser(actor.userId, ["INTERN"]);
    const a = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        organizationId: actor.organizationId,
        status: "PUBLISHED",
        cohortId: { in: cohorts },
        module: { isPublished: true, program: { status: "PUBLISHED" } },
      },
      include: { module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } } },
    });
    if (!a) throw new NotFoundError("Assignment");
    const submissions = await prisma.assignmentSubmission.findMany({
      where: { assignmentId, internId: actor.userId },
      orderBy: { version: "desc" },
      include: {
        files: { where: { uploadStatus: "READY" }, select: { id: true, fileName: true, sizeBytes: true, mimeType: true } },
        evaluation: { select: { score: true, feedback: true, decision: true, evaluatedAt: true, evaluator: { select: { name: true } } } },
      },
    });
    const latest = submissions[0] ?? null;
    const now = new Date();
    const pastDue = now > a.dueAt;
    const canSubmit = (!latest || latest.status === "REVISION_REQUESTED") && (!pastDue || a.allowLateSubmissions);
    return { ...a, evaluatorId: undefined, submissions, canSubmit, pastDue };
  }
  requirePermission(actor, "assessments:read");
  const scope = await staffCohortScope(actor);
  const a = await prisma.assignment.findFirst({
    where: { id: assignmentId, organizationId: actor.organizationId, ...(scope === null ? {} : { cohortId: { in: scope } }) },
    include: staffInclude,
  });
  if (!a) throw new NotFoundError("Assignment");
  const counts = await prisma.assignmentSubmission.groupBy({
    by: ["status"],
    where: { assignmentId, isLatest: true },
    _count: { _all: true },
  });
  const interns = await prisma.cohortMember.count({ where: { cohortId: a.cohortId, role: "INTERN" } });
  return { ...a, internCount: interns, statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
}

/** Upload URL for a trainer's reference file. The key is bound to the assignment. */
export async function requestReferenceUpload(actor: Actor, assignmentId: string, file: { fileName: string; mimeType: string; sizeBytes: number }) {
  await loadAssignmentForManage(actor, assignmentId);
  const kind = detectFileKind(file.fileName, file.mimeType, SUBMISSION_UPLOAD_KINDS);
  if (!kind) throw new ValidationError("This file type is not allowed.");
  if (file.sizeBytes > maxUploadBytes()) throw new ValidationError("The file is too large.");
  const key = `org/${actor.organizationId}/assignments/${assignmentId}/reference/${randomUUID()}.${extensionOf(file.fileName)}`;
  const upload = await getStorage().createUploadUrl(key, file.mimeType, file.sizeBytes, storageTtl());
  return { key, upload };
}

export async function addReferenceFile(actor: Actor, assignmentId: string, file: ReferenceFile) {
  const a = await loadAssignmentForManage(actor, assignmentId);
  const prefix = `org/${actor.organizationId}/assignments/${assignmentId}/reference/`;
  if (!file.key.startsWith(prefix) || file.key.includes("..")) throw new ValidationError("Invalid file reference.");
  if (!detectFileKind(file.fileName, file.mimeType, SUBMISSION_UPLOAD_KINDS)) throw new ValidationError("This file type is not allowed.");
  const info = await getStorage().headObject(file.key);
  if (!info || info.sizeBytes !== file.sizeBytes) throw new InvalidStateError("The file has not been uploaded completely.");
  const files = (a.referenceFiles as unknown as ReferenceFile[]).filter((f) => f.key !== file.key);
  files.push({ ...file, fileName: sanitizeFileName(file.fileName) });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({ where: { id: assignmentId }, data: { referenceFiles: files as unknown as Prisma.InputJsonValue } });
    await audit(tx, actor, "assignment.updated", "Assignment", assignmentId, { referenceFileAdded: file.fileName });
    return updated;
  });
}

export async function getReferenceFileUrl(actor: Actor, assignmentId: string, key: string) {
  const a = await getAssignment(actor, assignmentId);
  const full = await prisma.assignment.findUniqueOrThrow({ where: { id: a.id }, select: { referenceFiles: true } });
  const file = (full.referenceFiles as unknown as ReferenceFile[]).find((f) => f.key === key);
  if (!file) throw new NotFoundError("File");
  const ttl = storageTtl();
  return { url: await getStorage().createDownloadUrl(file.key, file.fileName, ttl), expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
}
