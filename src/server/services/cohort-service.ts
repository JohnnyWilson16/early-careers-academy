import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { CohortMemberRole, CohortStatus } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { requirePermission } from "@/server/authorization/guards";
import { assertCohortVisible, cohortWhereForActor } from "@/server/authorization/scope";
import { NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

interface CohortInput {
  name: string;
  description?: string | null;
  startDate: Date;
  endDate: Date;
  status?: CohortStatus;
}

export async function listCohorts(actor: Actor, p: Pagination, status?: CohortStatus) {
  requirePermission(actor, "cohorts:read");
  const where = await cohortWhereForActor(actor);
  const rows = await prisma.cohort.findMany({
    where: { ...where, ...(status ? { status } : {}) },
    orderBy: [{ startDate: "desc" }, { id: "asc" }],
    include: { _count: { select: { programs: true } } },
    ...cursorArgs(p),
  });
  const page = toPage(rows, p);
  const ids = page.items.map((c) => c.id);
  const counts = await prisma.cohortMember.groupBy({
    by: ["cohortId", "role"],
    where: { cohortId: { in: ids } },
    _count: { _all: true },
  });
  return {
    ...page,
    items: page.items.map(({ _count, ...c }) => {
      const byRole = (role: CohortMemberRole) =>
        counts.find((x) => x.cohortId === c.id && x.role === role)?._count._all ?? 0;
      return { ...c, programCount: _count.programs, internCount: byRole("INTERN"), trainerCount: byRole("TRAINER"), mentorCount: byRole("MENTOR") };
    }),
  };
}

export async function getCohort(actor: Actor, cohortId: string) {
  await assertCohortVisible(actor, cohortId);
  const cohort = await prisma.cohort.findUniqueOrThrow({
    where: { id: cohortId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true, status: true } } },
        orderBy: { user: { name: "asc" } },
      },
      programs: { include: { program: { select: { id: true, title: true, status: true } } } },
    },
  });
  return {
    ...cohort,
    members: cohort.members.map((m) => ({ role: m.role, joinedAt: m.createdAt, ...m.user })),
    programs: cohort.programs.map((p) => ({ ...p.program, assignedAt: p.assignedAt })),
  };
}

export async function createCohort(actor: Actor, input: CohortInput) {
  requirePermission(actor, "cohorts:manage");
  return prisma.$transaction(async (tx) => {
    const cohort = await tx.cohort.create({ data: { ...input, organizationId: actor.organizationId } });
    await audit(tx, actor, "cohort.created", "Cohort", cohort.id, { name: cohort.name });
    return cohort;
  });
}

export async function updateCohort(actor: Actor, cohortId: string, input: Partial<CohortInput>) {
  requirePermission(actor, "cohorts:manage");
  const existing = await prisma.cohort.findFirst({ where: { id: cohortId, organizationId: actor.organizationId } });
  if (!existing) throw new NotFoundError("Cohort");
  const start = input.startDate ?? existing.startDate;
  const end = input.endDate ?? existing.endDate;
  if (end < start) throw new ValidationError("End date must be on or after the start date.");
  return prisma.$transaction(async (tx) => {
    const cohort = await tx.cohort.update({ where: { id: cohortId }, data: input });
    await audit(tx, actor, "cohort.updated", "Cohort", cohortId, { fields: Object.keys(input) });
    return cohort;
  });
}

/** Adds users to a cohort. Each user must belong to the organization and hold the matching global role. */
export async function addCohortMembers(actor: Actor, cohortId: string, input: { userIds: string[]; role: CohortMemberRole }) {
  requirePermission(actor, "cohorts:manage");
  const cohort = await prisma.cohort.findFirst({ where: { id: cohortId, organizationId: actor.organizationId } });
  if (!cohort) throw new NotFoundError("Cohort");
  const userIds = [...new Set(input.userIds)];
  const users = await prisma.user.findMany({
    where: {
      id: { in: userIds },
      organizationId: actor.organizationId,
      status: { not: "DEACTIVATED" },
      roles: { some: { role: { key: input.role } } },
    },
    select: { id: true },
  });
  if (users.length !== userIds.length) {
    throw new ValidationError(`Every selected user must be an active or invited ${input.role.toLowerCase()} in your organization.`);
  }
  return prisma.$transaction(async (tx) => {
    const result = await tx.cohortMember.createMany({
      data: userIds.map((userId) => ({ cohortId, userId, role: input.role })),
      skipDuplicates: true,
    });
    for (const userId of userIds) {
      await audit(tx, actor, "cohort.member_added", "Cohort", cohortId, { userId, role: input.role });
    }
    if (input.role === "INTERN") {
      const programs = await tx.programCohort.findMany({
        where: { cohortId, program: { status: "PUBLISHED" } },
        select: { program: { select: { id: true, title: true } } },
      });
      for (const { program } of programs) {
        await notifyUsers(tx, userIds, {
          type: "PROGRAM_ASSIGNED",
          title: `New training program: ${program.title}`,
          body: `You were added to ${cohort.name}. The program "${program.title}" is now available.`,
          link: `/intern/learning/${program.id}`,
        });
      }
    }
    return { added: result.count };
  });
}

export async function removeCohortMember(actor: Actor, cohortId: string, userId: string, role?: CohortMemberRole) {
  requirePermission(actor, "cohorts:manage");
  const cohort = await prisma.cohort.findFirst({ where: { id: cohortId, organizationId: actor.organizationId } });
  if (!cohort) throw new NotFoundError("Cohort");
  return prisma.$transaction(async (tx) => {
    const result = await tx.cohortMember.deleteMany({ where: { cohortId, userId, ...(role ? { role } : {}) } });
    if (result.count === 0) throw new NotFoundError("Cohort member");
    // A named evaluator who leaves the cohort's staff must lose access to its submissions.
    // Administrators may evaluate without a membership, so their assignments stay.
    const stillStaff = await tx.cohortMember.count({ where: { cohortId, userId, role: { in: ["MENTOR", "TRAINER"] } } });
    if (stillStaff === 0) {
      await tx.assignment.updateMany({
        where: { cohortId, evaluatorId: userId, evaluator: { roles: { none: { role: { key: "ADMIN" } } } } },
        data: { evaluatorId: null },
      });
    }
    await audit(tx, actor, "cohort.member_removed", "Cohort", cohortId, { userId, role: role ?? "ALL" });
    return { removed: result.count };
  });
}

export async function assignProgramToCohort(actor: Actor, cohortId: string, programId: string) {
  requirePermission(actor, "programs:assign");
  const [cohort, program] = await Promise.all([
    prisma.cohort.findFirst({ where: { id: cohortId, organizationId: actor.organizationId } }),
    prisma.program.findFirst({ where: { id: programId, organizationId: actor.organizationId } }),
  ]);
  if (!cohort) throw new NotFoundError("Cohort");
  if (!program) throw new NotFoundError("Program");
  return prisma.$transaction(async (tx) => {
    await tx.programCohort.upsert({
      where: { programId_cohortId: { programId, cohortId } },
      create: { programId, cohortId },
      update: {},
    });
    await audit(tx, actor, "program.assigned", "Program", programId, { cohortId });
    if (program.status === "PUBLISHED") {
      await notifyUsers(tx, await internIdsInCohorts(tx, [cohortId]), {
        type: "PROGRAM_ASSIGNED",
        title: `New training program: ${program.title}`,
        body: `"${program.title}" was assigned to ${cohort.name}.`,
        link: `/intern/learning/${program.id}`,
      });
    }
    return { programId, cohortId };
  });
}

export async function unassignProgramFromCohort(actor: Actor, cohortId: string, programId: string) {
  requirePermission(actor, "programs:assign");
  const link = await prisma.programCohort.findFirst({
    where: { programId, cohortId, cohort: { organizationId: actor.organizationId } },
  });
  if (!link) throw new NotFoundError("Program assignment");
  await prisma.$transaction(async (tx) => {
    await tx.programCohort.delete({ where: { programId_cohortId: { programId, cohortId } } });
    await audit(tx, actor, "program.unassigned", "Program", programId, { cohortId });
  });
  return { programId, cohortId };
}
