import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/database/prisma";
import { loadActorByUserId, type Actor } from "@/server/authorization/actor";
import type { RoleKey } from "@/server/authorization/permissions";
import { seedRbac } from "../../../prisma/rbac";
import { createQuiz, publishQuiz, type QuestionInput } from "@/server/services/quiz-service";
import { createAssignment, updateAssignment } from "@/server/services/assignment-service";

let rbacReady = false;

async function ensureRbac() {
  if (rbacReady) return;
  await seedRbac(prisma);
  rbacReady = true;
}

async function makeUser(organizationId: string, role: RoleKey, label: string) {
  const roleRow = await prisma.role.findUniqueOrThrow({ where: { key: role } });
  return prisma.user.create({
    data: {
      organizationId,
      name: label,
      email: `${label.toLowerCase().replace(/\s+/g, "-")}-${randomUUID().slice(0, 8)}@test.local`,
      status: "ACTIVE",
      roles: { create: { roleId: roleRow.id } },
    },
  });
}

async function actorFor(userId: string): Promise<Actor> {
  const actor = await loadActorByUserId(userId);
  if (!actor) throw new Error("actor not loaded");
  return actor;
}

/**
 * Builds an isolated organization for one test file:
 * cohort A (trainer, mentor, intern A, intern B), cohort B (trainer B, mentor B, intern C),
 * and a published program with one published module assigned to cohort A only.
 */
export async function createWorld() {
  await ensureRbac();
  const org = await prisma.organization.create({ data: { name: "Test Org", slug: `test-${randomUUID()}` } });
  const [admin, trainer, mentor, internA, internB, trainerB, mentorB, internC] = await Promise.all([
    makeUser(org.id, "ADMIN", "Admin"),
    makeUser(org.id, "TRAINER", "Trainer"),
    makeUser(org.id, "MENTOR", "Mentor"),
    makeUser(org.id, "INTERN", "Intern A"),
    makeUser(org.id, "INTERN", "Intern B"),
    makeUser(org.id, "TRAINER", "Trainer B"),
    makeUser(org.id, "MENTOR", "Mentor B"),
    makeUser(org.id, "INTERN", "Intern C"),
  ]);
  const dates = { startDate: new Date("2026-12-01"), endDate: new Date("2027-03-01") };
  const cohortA = await prisma.cohort.create({ data: { organizationId: org.id, name: "Cohort A", status: "ACTIVE", ...dates } });
  const cohortB = await prisma.cohort.create({ data: { organizationId: org.id, name: "Cohort B", status: "ACTIVE", ...dates } });
  await prisma.cohortMember.createMany({
    data: [
      { cohortId: cohortA.id, userId: trainer.id, role: "TRAINER" },
      { cohortId: cohortA.id, userId: mentor.id, role: "MENTOR" },
      { cohortId: cohortA.id, userId: internA.id, role: "INTERN" },
      { cohortId: cohortA.id, userId: internB.id, role: "INTERN" },
      { cohortId: cohortB.id, userId: trainerB.id, role: "TRAINER" },
      { cohortId: cohortB.id, userId: mentorB.id, role: "MENTOR" },
      { cohortId: cohortB.id, userId: internC.id, role: "INTERN" },
    ],
  });
  const program = await prisma.program.create({
    data: { organizationId: org.id, title: "Program", status: "PUBLISHED", publishedAt: new Date(), createdById: trainer.id },
  });
  await prisma.programCohort.create({ data: { programId: program.id, cohortId: cohortA.id } });
  const mod = await prisma.module.create({ data: { programId: program.id, title: "Module 1", position: 1, isPublished: true } });

  const actors = {
    admin: await actorFor(admin.id),
    trainer: await actorFor(trainer.id),
    mentor: await actorFor(mentor.id),
    internA: await actorFor(internA.id),
    internB: await actorFor(internB.id),
    trainerB: await actorFor(trainerB.id),
    mentorB: await actorFor(mentorB.id),
    internC: await actorFor(internC.id),
  };
  return { org, cohortA, cohortB, program, module: mod, actors };
}

export type World = Awaited<ReturnType<typeof createWorld>>;

export const twoQuestions: QuestionInput[] = [
  {
    type: "SINGLE_CHOICE",
    prompt: "2 + 2 = ?",
    marks: 2,
    options: [
      { label: "4", isCorrect: true },
      { label: "5", isCorrect: false },
    ],
  },
  {
    type: "MULTIPLE_CHOICE",
    prompt: "Pick the even numbers",
    marks: 3,
    options: [
      { label: "2", isCorrect: true },
      { label: "3", isCorrect: false },
      { label: "4", isCorrect: true },
    ],
  },
];

export async function publishedQuiz(
  world: World,
  settings: Partial<Parameters<typeof createQuiz>[1]> = {},
) {
  const quiz = await createQuiz(world.actors.trainer, {
    moduleId: world.module.id,
    title: `Quiz ${randomUUID().slice(0, 6)}`,
    passingPercent: 60,
    timeLimitMinutes: 10,
    maxAttempts: 2,
    resultVisibility: "IMMEDIATE",
    showCorrectAnswers: true,
    questions: twoQuestions,
    ...settings,
  });
  await publishQuiz(world.actors.trainer, quiz.id);
  return quiz;
}

export async function publishedAssignment(
  world: World,
  overrides: Partial<Parameters<typeof createAssignment>[1]> = {},
) {
  const a = await createAssignment(world.actors.trainer, {
    moduleId: world.module.id,
    cohortId: world.cohortA.id,
    title: `Assignment ${randomUUID().slice(0, 6)}`,
    instructions: "Write a short answer.",
    dueAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    maxMarks: 20,
    allowText: true,
    ...overrides,
  });
  await updateAssignment(world.actors.trainer, a.id, { status: "PUBLISHED" });
  return a;
}
