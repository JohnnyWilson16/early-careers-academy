import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Prisma, PublishStatus } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission, requirePermission } from "@/server/authorization/guards";
import {
  cohortIdsForUser,
  internModuleWhere,
  loadModuleForManage,
  loadProgramForManage,
  readableProgramWhere,
} from "@/server/authorization/scope";
import { ForbiddenError, InvalidStateError, NotFoundError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

export async function listPrograms(actor: Actor, p: Pagination, status?: PublishStatus) {
  let where: Prisma.ProgramWhereInput;
  if (hasPermission(actor, "learning:access") && !hasPermission(actor, "programs:manage") && !hasPermission(actor, "progress:read")) {
    const cohortIds = await cohortIdsForUser(actor.userId, ["INTERN"]);
    where = { organizationId: actor.organizationId, status: "PUBLISHED", cohorts: { some: { cohortId: { in: cohortIds } } } };
  } else {
    if (!hasPermission(actor, "programs:manage") && !hasPermission(actor, "progress:read")) throw new ForbiddenError();
    where = { ...(await readableProgramWhere(actor)), ...(status ? { status } : {}) };
  }
  const rows = await prisma.program.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    include: {
      createdBy: { select: { id: true, name: true } },
      cohorts: { select: { cohort: { select: { id: true, name: true } } } },
      _count: { select: { modules: true } },
    },
    ...cursorArgs(p),
  });
  const page = toPage(rows, p);
  return {
    ...page,
    items: page.items.map(({ cohorts, _count, ...prog }) => ({
      ...prog,
      moduleCount: _count.modules,
      cohorts: cohorts.map((c) => c.cohort),
    })),
  };
}

/** Full editor tree for staff who can manage the program. */
export async function getProgramForManage(actor: Actor, programId: string) {
  await loadProgramForManage(actor, programId);
  return prisma.program.findUniqueOrThrow({
    where: { id: programId },
    include: {
      createdBy: { select: { id: true, name: true } },
      cohorts: { include: { cohort: { select: { id: true, name: true, status: true } } } },
      modules: {
        orderBy: { position: "asc" },
        include: {
          materials: { orderBy: { position: "asc" } },
          quizzes: { select: { id: true, title: true, status: true, _count: { select: { questions: true } } } },
          assignments: { select: { id: true, title: true, status: true, dueAt: true, cohort: { select: { id: true, name: true } } } },
        },
      },
    },
  });
}

/**
 * Read-only view for staff with reporting access (mentors): what their interns can read.
 * Published programs, modules and materials only. No storage keys.
 */
export async function getProgramForStaff(actor: Actor, programId: string) {
  const where = await readableProgramWhere(actor);
  const program = await prisma.program.findFirst({
    where: { AND: [where, { id: programId, status: "PUBLISHED" }] },
    select: {
      id: true,
      title: true,
      description: true,
      modules: {
        where: { isPublished: true },
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          materials: {
            where: { isPublished: true, OR: [{ uploadStatus: null }, { uploadStatus: "READY" }] },
            orderBy: { position: "asc" },
            select: { id: true, title: true, description: true, type: true, url: true, content: true, fileName: true, sizeBytes: true },
          },
        },
      },
    },
  });
  if (!program) throw new NotFoundError("Program");
  return program;
}

export async function createProgram(actor: Actor, input: { title: string; description?: string | null }) {
  requirePermission(actor, "programs:manage");
  return prisma.$transaction(async (tx) => {
    const program = await tx.program.create({
      data: { organizationId: actor.organizationId, title: input.title, description: input.description ?? null, createdById: actor.userId },
    });
    await audit(tx, actor, "program.created", "Program", program.id, { title: program.title });
    return program;
  });
}

export async function updateProgram(
  actor: Actor,
  programId: string,
  input: { title?: string; description?: string | null; status?: PublishStatus },
) {
  const existing = await loadProgramForManage(actor, programId);
  const publishing = input.status === "PUBLISHED" && existing.status !== "PUBLISHED";
  if (publishing) {
    const modules = await prisma.module.count({ where: { programId } });
    if (modules === 0) throw new InvalidStateError("Add at least one module before publishing.");
  }
  return prisma.$transaction(async (tx) => {
    const program = await tx.program.update({
      where: { id: programId },
      data: {
        title: input.title,
        description: input.description,
        status: input.status,
        ...(publishing ? { publishedAt: new Date() } : {}),
      },
    });
    if (input.title !== undefined || input.description !== undefined) {
      await audit(tx, actor, "program.updated", "Program", programId);
    }
    if (input.status && input.status !== existing.status) {
      await audit(tx, actor, input.status === "PUBLISHED" ? "program.published" : "program.unpublished", "Program", programId, {
        from: existing.status,
        to: input.status,
      });
    }
    if (publishing) {
      const cohortIds = (await tx.programCohort.findMany({ where: { programId }, select: { cohortId: true } })).map((c) => c.cohortId);
      await notifyUsers(tx, await internIdsInCohorts(tx, cohortIds), {
        type: "PROGRAM_ASSIGNED",
        title: `New training program: ${program.title}`,
        body: `"${program.title}" is now available in My Learning.`,
        link: `/intern/learning/${program.id}`,
      });
    }
    return program;
  });
}

export async function createModule(
  actor: Actor,
  programId: string,
  input: { title: string; description?: string | null; availableFrom?: Date | null },
) {
  await loadProgramForManage(actor, programId);
  return prisma.$transaction(async (tx) => {
    const last = await tx.module.aggregate({ where: { programId }, _max: { position: true } });
    const mod = await tx.module.create({
      data: {
        programId,
        title: input.title,
        description: input.description ?? null,
        availableFrom: input.availableFrom ?? null,
        isPublished: true,
        position: (last._max.position ?? -1) + 1,
      },
    });
    await audit(tx, actor, "program.updated", "Module", mod.id, { programId, change: "module_created" });
    return mod;
  });
}

/** Updates a module. A new `position` moves the module and renumbers its siblings in one transaction. */
export async function updateModule(
  actor: Actor,
  moduleId: string,
  input: { title?: string; description?: string | null; availableFrom?: Date | null; isPublished?: boolean; position?: number },
) {
  const mod = await loadModuleForManage(actor, moduleId);
  return prisma.$transaction(async (tx) => {
    if (input.position !== undefined && input.position !== mod.position) {
      const siblings = await tx.module.findMany({ where: { programId: mod.programId }, orderBy: { position: "asc" }, select: { id: true } });
      const ids = siblings.map((s) => s.id).filter((id) => id !== moduleId);
      const target = Math.min(Math.max(input.position, 0), ids.length);
      ids.splice(target, 0, moduleId);
      for (let i = 0; i < ids.length; i++) await tx.module.update({ where: { id: ids[i]! }, data: { position: i } });
    }
    const updated = await tx.module.update({
      where: { id: moduleId },
      data: { title: input.title, description: input.description, availableFrom: input.availableFrom, isPublished: input.isPublished },
    });
    await audit(tx, actor, "program.updated", "Module", moduleId, { programId: mod.programId, fields: Object.keys(input) });
    return updated;
  });
}

/** Programs and modules visible to an intern, with published content only. */
export async function getInternProgram(actor: Actor, programId: string) {
  const moduleWhere = await internModuleWhere(actor);
  const program = await prisma.program.findFirst({
    where: { ...moduleWhere.program, id: programId },
    select: { id: true, title: true, description: true, publishedAt: true },
  });
  if (!program) throw new NotFoundError("Program");
  const modules = await prisma.module.findMany({
    where: { ...moduleWhere, programId },
    orderBy: { position: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      position: true,
      availableFrom: true,
      materials: { where: { isPublished: true }, select: { id: true } },
    },
  });
  const upcoming = await prisma.module.findMany({
    where: { programId, isPublished: true, availableFrom: { gt: new Date() } },
    orderBy: { position: "asc" },
    select: { id: true, title: true, availableFrom: true },
  });
  return { program, modules, upcoming };
}
