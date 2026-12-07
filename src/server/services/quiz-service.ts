import "server-only";
import { randomUUID } from "node:crypto";
import { prisma, type Tx } from "@/lib/database/prisma";
import type { Prisma, QuestionType, ResultVisibility } from "@/generated/prisma/client";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission, requirePermission } from "@/server/authorization/guards";
import { internModuleWhere, internScopeIds, loadModuleForManage, manageableProgramWhere, readableProgramWhere } from "@/server/authorization/scope";
import { ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { cursorArgs, toPage, type Pagination } from "@/server/http/pagination";
import { audit } from "./audit-service";
import { isResultReleased } from "./quiz-scoring";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

export interface QuestionInput {
  type: QuestionType;
  prompt: string;
  marks: number;
  options: { label: string; isCorrect: boolean }[];
}

interface QuizSettingsInput {
  title?: string;
  description?: string | null;
  instructions?: string | null;
  passingPercent?: number;
  timeLimitMinutes?: number;
  maxAttempts?: number;
  availableFrom?: Date | null;
  availableUntil?: Date | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  resultVisibility?: ResultVisibility;
  showCorrectAnswers?: boolean;
}

function assertVisibilityRule(visibility: ResultVisibility | undefined, availableUntil: Date | null | undefined) {
  if (visibility === "AFTER_CLOSE" && !availableUntil) {
    throw new ValidationError("Set a close time when results are released after the quiz closes.");
  }
}

async function writeQuestions(tx: Tx, quizId: string, questions: QuestionInput[]) {
  if (questions.length === 0) return;
  // Two INSERTs for the whole quiz. One create per question cost three round trips each inside the
  // transaction, and a long quiz could pass Prisma's 5-second transaction limit.
  const rows = questions.map((q, i) => ({ id: randomUUID(), quizId, type: q.type, prompt: q.prompt, marks: q.marks, position: i }));
  await tx.question.createMany({ data: rows });
  await tx.questionOption.createMany({
    data: questions.flatMap((q, i) => q.options.map((o, j) => ({ questionId: rows[i]!.id, label: o.label, isCorrect: o.isCorrect, position: j }))),
  });
}

/** Quizzes whose module belongs to a program the actor can manage. */
async function loadQuizForManage(actor: Actor, quizId: string) {
  requirePermission(actor, "quizzes:manage");
  const programWhere = await manageableProgramWhere(actor);
  const quiz = await prisma.quiz.findFirst({ where: { id: quizId, organizationId: actor.organizationId, module: { program: programWhere } } });
  if (!quiz) throw new NotFoundError("Quiz");
  return quiz;
}

export async function createQuiz(actor: Actor, input: QuizSettingsInput & { moduleId: string; title: string; questions: QuestionInput[] }) {
  requirePermission(actor, "quizzes:manage");
  await loadModuleForManage(actor, input.moduleId);
  assertVisibilityRule(input.resultVisibility, input.availableUntil);
  const { questions, moduleId, ...settings } = input;
  return prisma.$transaction(async (tx) => {
    const quiz = await tx.quiz.create({
      data: {
        ...settings,
        title: input.title,
        passingPercent: input.passingPercent ?? 50,
        timeLimitMinutes: input.timeLimitMinutes ?? 30,
        maxAttempts: input.maxAttempts ?? 1,
        moduleId,
        organizationId: actor.organizationId,
        createdById: actor.userId,
      },
    });
    await writeQuestions(tx, quiz.id, questions);
    await audit(tx, actor, "quiz.created", "Quiz", quiz.id, { moduleId, questions: questions.length });
    return quiz;
  });
}

/** Settings can change at any time. Questions can be replaced only while no attempt exists. */
export async function updateQuiz(actor: Actor, quizId: string, input: QuizSettingsInput & { questions?: QuestionInput[] }) {
  const quiz = await loadQuizForManage(actor, quizId);
  const { questions, ...settings } = input;
  const until = settings.availableUntil === undefined ? quiz.availableUntil : settings.availableUntil;
  const from = settings.availableFrom === undefined ? quiz.availableFrom : settings.availableFrom;
  if (from && until && until <= from) throw new ValidationError("Close time must be after open time.");
  assertVisibilityRule(settings.resultVisibility ?? quiz.resultVisibility, until);
  return prisma.$transaction(async (tx) => {
    if (questions) {
      const attempts = await tx.quizAttempt.count({ where: { quizId } });
      if (attempts > 0) throw new InvalidStateError("Questions cannot change after interns have started attempts.");
      await tx.question.deleteMany({ where: { quizId } });
      await writeQuestions(tx, quizId, questions);
    }
    const updated = await tx.quiz.update({ where: { id: quizId }, data: settings });
    await audit(tx, actor, "quiz.updated", "Quiz", quizId, { fields: Object.keys(input) });
    return updated;
  });
}

export async function publishQuiz(actor: Actor, quizId: string) {
  const quiz = await loadQuizForManage(actor, quizId);
  if (quiz.status === "PUBLISHED") return quiz;
  const questionCount = await prisma.question.count({ where: { quizId } });
  if (questionCount === 0) throw new InvalidStateError("Add at least one question before publishing.");
  return prisma.$transaction(async (tx) => {
    const updated = await tx.quiz.update({ where: { id: quizId }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await audit(tx, actor, "quiz.published", "Quiz", quizId);
    const mod = await tx.module.findUniqueOrThrow({
      where: { id: quiz.moduleId },
      select: { program: { select: { status: true, cohorts: { select: { cohortId: true } } } } },
    });
    if (mod.program.status === "PUBLISHED") {
      await notifyUsers(tx, await internIdsInCohorts(tx, mod.program.cohorts.map((c) => c.cohortId)), {
        type: "QUIZ_ASSIGNED",
        title: `New quiz: ${quiz.title}`,
        body: `A new quiz is available. Time limit: ${quiz.timeLimitMinutes} minutes.`,
        link: `/intern/quizzes/${quiz.id}`,
      });
    }
    return updated;
  });
}

export async function getQuizForManage(actor: Actor, quizId: string) {
  await loadQuizForManage(actor, quizId);
  return prisma.quiz.findUniqueOrThrow({
    where: { id: quizId },
    include: {
      module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } },
      questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
      _count: { select: { attempts: true } },
    },
  });
}

/** Published quizzes in modules the intern can access, with the intern's own attempts. */
export async function listInternQuizzes(actor: Actor, p: Pagination, moduleId?: string) {
  requirePermission(actor, "quizzes:attempt");
  const moduleWhere = await internModuleWhere(actor);
  const rows = await prisma.quiz.findMany({
    where: { status: "PUBLISHED", module: moduleWhere, ...(moduleId ? { moduleId } : {}) },
    orderBy: [{ availableUntil: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    include: {
      module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } },
      attempts: { where: { userId: actor.userId }, select: { id: true, status: true, percentage: true, attemptNumber: true } },
      _count: { select: { questions: true } },
    },
    ...cursorArgs(p),
  });
  // The score follows the same release rule as the result page. A hidden score must not reach the browser.
  const now = new Date();
  const page = toPage(rows, p);
  return {
    ...page,
    items: page.items.map((q) =>
      isResultReleased(q.resultVisibility, q.availableUntil, now) ? q : { ...q, attempts: q.attempts.map((a) => ({ ...a, percentage: null })) },
    ),
  };
}

/** Staff list (manage or report scope) or intern list (published + accessible). */
export async function listQuizzes(actor: Actor, p: Pagination, moduleId?: string) {
  if (hasPermission(actor, "quizzes:attempt")) return listInternQuizzes(actor, p, moduleId);
  requirePermission(actor, "assessments:read");
  const programWhere = hasPermission(actor, "quizzes:manage") ? await manageableProgramWhere(actor) : await readableProgramWhere(actor);
  const rows = await prisma.quiz.findMany({
    where: { organizationId: actor.organizationId, module: { program: programWhere }, ...(moduleId ? { moduleId } : {}) },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    include: {
      module: { select: { id: true, title: true, program: { select: { id: true, title: true } } } },
      _count: { select: { questions: true, attempts: true } },
    },
    ...cursorArgs(p),
  });
  return toPage(rows, p);
}

/** Intern view of one quiz: settings and own attempts. Never includes questions or answers. */
export async function getQuizForIntern(actor: Actor, quizId: string) {
  requirePermission(actor, "quizzes:attempt");
  const moduleWhere = await internModuleWhere(actor);
  const quiz = await prisma.quiz.findFirst({
    where: { id: quizId, status: "PUBLISHED", module: moduleWhere },
    select: {
      id: true,
      title: true,
      description: true,
      instructions: true,
      passingPercent: true,
      timeLimitMinutes: true,
      maxAttempts: true,
      availableFrom: true,
      availableUntil: true,
      resultVisibility: true,
      module: { select: { id: true, title: true } },
      _count: { select: { questions: true } },
      questions: { select: { marks: true } },
    },
  });
  if (!quiz) throw new NotFoundError("Quiz");
  const attempts = await prisma.quizAttempt.findMany({
    where: { quizId, userId: actor.userId },
    orderBy: { attemptNumber: "asc" },
    select: { id: true, attemptNumber: true, status: true, startedAt: true, expiresAt: true, submittedAt: true },
  });
  const now = new Date();
  const { questions, ...rest } = quiz;
  const open = (!quiz.availableFrom || quiz.availableFrom <= now) && (!quiz.availableUntil || quiz.availableUntil > now);
  const inProgress = attempts.find((a) => a.status === "IN_PROGRESS" && a.expiresAt > now) ?? null;
  return {
    ...rest,
    totalMarks: questions.reduce((s, q) => s + q.marks, 0),
    attempts,
    isOpen: open,
    attemptsRemaining: Math.max(0, quiz.maxAttempts - attempts.length),
    inProgressAttemptId: inProgress?.id ?? null,
  };
}

/** Staff results for a quiz, limited to interns in the actor's scope. */
export async function listQuizResults(actor: Actor, quizId: string, p: Pagination) {
  requirePermission(actor, "assessments:read");
  const programWhere = hasPermission(actor, "quizzes:manage") ? await manageableProgramWhere(actor) : await readableProgramWhere(actor);
  const quiz = await prisma.quiz.findFirst({ where: { id: quizId, organizationId: actor.organizationId, module: { program: programWhere } } });
  if (!quiz) throw new NotFoundError("Quiz");
  const interns = await internScopeIds(actor);
  const where: Prisma.QuizAttemptWhereInput = {
    quizId,
    status: { not: "IN_PROGRESS" },
    ...(interns === null ? {} : { userId: { in: interns } }),
  };
  if (interns !== null && interns.length === 0 && !hasPermission(actor, "quizzes:manage")) throw new ForbiddenError();
  const rows = await prisma.quizAttempt.findMany({
    where,
    orderBy: [{ submittedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      attemptNumber: true,
      status: true,
      score: true,
      maxScore: true,
      percentage: true,
      passed: true,
      submittedAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
    ...cursorArgs(p),
  });
  return { quiz: { id: quiz.id, title: quiz.title, passingPercent: quiz.passingPercent }, ...toPage(rows, p) };
}
