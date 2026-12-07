import "server-only";
import { cache } from "react";
import { prisma, type Db } from "@/lib/database/prisma";
import { ForbiddenError, InvalidStateError, NotFoundError } from "@/server/errors/app-error";
import type { CohortMemberRole } from "@/generated/prisma/client";
import type { Actor } from "./actor";
import { hasRole, isAdmin, requirePermission } from "./guards";

/**
 * Centralized resource scoping. Every service uses these helpers to decide which records an actor
 * may see or change. Records outside the actor's scope raise NotFoundError (no existence leaks).
 */

/**
 * One page render asks for the same user's cohorts several times. `cache()` shares the answer inside one
 * render and does nothing outside one (API calls, jobs), so writes always read fresh data.
 * The roles travel as one string because `cache()` compares arguments by identity.
 */
const cohortIdsInRender = cache((userId: string, rolesKey: string) => queryCohortIds(userId, rolesKey.split(",") as CohortMemberRole[], prisma));

export async function cohortIdsForUser(userId: string, roles: CohortMemberRole[], db: Db = prisma): Promise<string[]> {
  if (db !== prisma) return queryCohortIds(userId, roles, db); // inside a transaction: always read through it
  return [...(await cohortIdsInRender(userId, [...roles].sort().join(",")))];
}

async function queryCohortIds(userId: string, roles: CohortMemberRole[], db: Db): Promise<string[]> {
  const rows = await db.cohortMember.findMany({
    where: { userId, role: { in: roles } },
    select: { cohortId: true },
  });
  return [...new Set(rows.map((r) => r.cohortId))];
}

/**
 * Cohorts visible to a staff member. `null` means "all cohorts in the organization" (admins).
 * Trainers see cohorts they train; mentors see cohorts they mentor.
 */
export async function staffCohortScope(actor: Actor, db: Db = prisma): Promise<string[] | null> {
  if (isAdmin(actor)) return null;
  const roles: CohortMemberRole[] = [];
  if (hasRole(actor, "TRAINER")) roles.push("TRAINER");
  if (hasRole(actor, "MENTOR")) roles.push("MENTOR");
  if (roles.length === 0) return [];
  return cohortIdsForUser(actor.userId, roles, db);
}

/** Prisma filter for cohorts in scope. Combine with other filters through `AND`, never by spreading: the scope may set `id`. */
export async function cohortWhereForActor(actor: Actor, db: Db = prisma) {
  const scope = await staffCohortScope(actor, db);
  return scope === null
    ? { organizationId: actor.organizationId }
    : { organizationId: actor.organizationId, id: { in: scope } };
}

export async function assertCohortVisible(actor: Actor, cohortId: string, db: Db = prisma) {
  requirePermission(actor, "cohorts:read");
  const where = await cohortWhereForActor(actor, db);
  const cohort = await db.cohort.findFirst({ where: { AND: [where, { id: cohortId }] } });
  if (!cohort) throw new NotFoundError("Cohort");
  return cohort;
}

/** Interns the actor may view. `null` means all interns in the organization. */
export async function internScopeIds(actor: Actor, db: Db = prisma): Promise<string[] | null> {
  if (isAdmin(actor)) return null;
  const cohorts = await staffCohortScope(actor, db);
  if (!cohorts || cohorts.length === 0) return cohorts === null ? null : [];
  const rows = await db.cohortMember.findMany({
    where: { cohortId: { in: cohorts }, role: "INTERN" },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

/**
 * Intern record access: interns may view only themselves; staff need `progress:read` and the intern
 * must be in one of their cohorts; admins need the same organization.
 */
export async function assertCanViewIntern(actor: Actor, internId: string, db: Db = prisma) {
  const intern = await db.user.findFirst({
    where: { id: internId, organizationId: actor.organizationId, roles: { some: { role: { key: "INTERN" } } } },
    select: { id: true, name: true, email: true, status: true, title: true, createdAt: true },
  });
  if (!intern) throw new NotFoundError("Intern");
  if (actor.userId === internId) return intern;
  if (!actor.permissions.has("progress:read")) throw new NotFoundError("Intern");
  const scope = await internScopeIds(actor, db);
  if (scope !== null && !scope.includes(internId)) throw new NotFoundError("Intern");
  return intern;
}

/** Programs a trainer may manage: created by them, or assigned to a cohort they train. */
export async function manageableProgramWhere(actor: Actor, db: Db = prisma) {
  requirePermission(actor, "programs:manage");
  if (isAdmin(actor)) return { organizationId: actor.organizationId };
  const trainerCohorts = await cohortIdsForUser(actor.userId, ["TRAINER"], db);
  return {
    organizationId: actor.organizationId,
    OR: [{ createdById: actor.userId }, { cohorts: { some: { cohortId: { in: trainerCohorts } } } }],
  };
}

export async function loadProgramForManage(actor: Actor, programId: string, db: Db = prisma) {
  const where = await manageableProgramWhere(actor, db);
  const program = await db.program.findFirst({ where: { AND: [where, { id: programId }] } });
  if (!program) throw new NotFoundError("Program");
  return program;
}

export async function loadModuleForManage(actor: Actor, moduleId: string, db: Db = prisma) {
  const where = await manageableProgramWhere(actor, db);
  const mod = await db.module.findFirst({ where: { id: moduleId, program: where }, include: { program: true } });
  if (!mod) throw new NotFoundError("Module");
  return mod;
}

/** Programs readable by staff for reporting: admins all, trainers manageable, mentors via their cohorts. */
export async function readableProgramWhere(actor: Actor, db: Db = prisma) {
  if (isAdmin(actor)) return { organizationId: actor.organizationId };
  if (actor.permissions.has("programs:manage")) return manageableProgramWhere(actor, db);
  const cohorts = (await staffCohortScope(actor, db)) ?? [];
  return { organizationId: actor.organizationId, cohorts: { some: { cohortId: { in: cohorts } } } };
}

/** Filter for modules an intern can currently learn from. */
export async function internModuleWhere(actor: Actor, db: Db = prisma, now = new Date()) {
  requirePermission(actor, "learning:access");
  const cohortIds = await cohortIdsForUser(actor.userId, ["INTERN"], db);
  return {
    isPublished: true,
    OR: [{ availableFrom: null }, { availableFrom: { lte: now } }],
    program: {
      organizationId: actor.organizationId,
      status: "PUBLISHED" as const,
      cohorts: { some: { cohortId: { in: cohortIds } } },
    },
  };
}

/** Loads a module the intern may access, or throws NotFound. */
export async function loadModuleForIntern(actor: Actor, moduleId: string, db: Db = prisma) {
  const where = await internModuleWhere(actor, db);
  const mod = await db.module.findFirst({ where: { AND: [where, { id: moduleId }] }, include: { program: true } });
  if (!mod) throw new NotFoundError("Module");
  return mod;
}

/**
 * Evaluation rule:
 * - admin: any submission in the organization;
 * - mentor: member (MENTOR) of the assignment's cohort, and the assignment names no evaluator or names them;
 * - trainer: only when named as the assignment's evaluator.
 */
export function canEvaluate(
  actor: Actor,
  assignment: { organizationId: string; cohortId: string; evaluatorId: string | null },
  mentorCohortIds: string[],
): boolean {
  if (!actor.permissions.has("submissions:evaluate")) return false;
  if (assignment.organizationId !== actor.organizationId) return false;
  if (isAdmin(actor)) return true;
  if (assignment.evaluatorId === actor.userId) return true;
  if (hasRole(actor, "MENTOR") && assignment.evaluatorId === null && mentorCohortIds.includes(assignment.cohortId)) {
    return true;
  }
  return false;
}

export function assertState(condition: boolean, message: string): asserts condition {
  if (!condition) throw new InvalidStateError(message);
}

export function assertOwn(condition: boolean): asserts condition {
  if (!condition) throw new ForbiddenError();
}
