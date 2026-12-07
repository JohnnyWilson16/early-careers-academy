import "server-only";
import { prisma, type Tx } from "@/lib/database/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { AttemptStatus } from "@/generated/prisma/client";
import { logger } from "@/lib/logger";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission, requirePermission } from "@/server/authorization/guards";
import { internModuleWhere, internScopeIds, manageableProgramWhere, readableProgramWhere } from "@/server/authorization/scope";
import { ConflictError, InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { audit } from "./audit-service";
import { attemptDeadline, isResultReleased, percentage, scoreQuestion, shuffle } from "./quiz-scoring";

/** Seconds of tolerance for network latency on an explicit submit. Late saves are still refused. */
const SUBMIT_GRACE_MS = 5_000;

interface AttemptLayout {
  questions: { id: string; options: string[] }[];
}

/**
 * Scores and closes an in-progress attempt. The conditional update makes this safe against
 * double submits and concurrent sweeps: only one caller can move the row out of IN_PROGRESS.
 */
async function finalizeAttempt(tx: Tx, attemptId: string, status: Exclude<AttemptStatus, "IN_PROGRESS">, now: Date) {
  const attempt = await tx.quizAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: {
      answers: true,
      quiz: { include: { questions: { include: { options: { select: { id: true, isCorrect: true } } } } } },
    },
  });
  if (attempt.status !== "IN_PROGRESS") return false;

  let score = 0;
  const answerByQuestion = new Map(attempt.answers.map((a) => [a.questionId, a]));
  // Answers with the same outcome are written with one UPDATE. One UPDATE per answer kept the
  // transaction open for a round trip per question and could pass Prisma's 5-second limit on a long quiz.
  const groups = new Map<string, { isCorrect: boolean; marksAwarded: number; ids: string[] }>();
  for (const q of attempt.quiz.questions) {
    const answer = answerByQuestion.get(q.id);
    const correct = q.options.filter((o) => o.isCorrect).map((o) => o.id);
    const result = scoreQuestion(q.type, correct, answer?.selectedOptionIds ?? [], q.marks);
    score += result.marksAwarded;
    if (answer) {
      const key = `${result.isCorrect}:${result.marksAwarded}`;
      const group = groups.get(key) ?? { isCorrect: result.isCorrect, marksAwarded: result.marksAwarded, ids: [] };
      group.ids.push(answer.id);
      groups.set(key, group);
    }
  }
  for (const g of groups.values()) {
    await tx.quizAnswer.updateMany({ where: { id: { in: g.ids } }, data: { isCorrect: g.isCorrect, marksAwarded: g.marksAwarded } });
  }
  const pct = percentage(score, attempt.maxScore);
  const claimed = await tx.quizAttempt.updateMany({
    where: { id: attemptId, status: "IN_PROGRESS" },
    data: {
      status,
      submittedAt: status === "AUTO_SUBMITTED" ? attempt.expiresAt : now,
      score,
      percentage: new Prisma.Decimal(pct),
      passed: pct >= attempt.quiz.passingPercent,
    },
  });
  if (claimed.count !== 1) return false;
  await audit(
    tx,
    { userId: attempt.userId, organizationId: attempt.quiz.organizationId },
    "quiz.attempt_submitted",
    "QuizAttempt",
    attemptId,
    { quizId: attempt.quizId, status, score, maxScore: attempt.maxScore },
  );
  return true;
}

async function loadOwnAttempt(actor: Actor, attemptId: string) {
  requirePermission(actor, "quizzes:attempt");
  const attempt = await prisma.quizAttempt.findFirst({ where: { id: attemptId, userId: actor.userId } });
  if (!attempt) throw new NotFoundError("Attempt");
  return attempt;
}

/** Lazily closes an expired attempt when it is next touched. */
async function closeIfExpired(attempt: { id: string; status: AttemptStatus; expiresAt: Date }, now = new Date()) {
  if (attempt.status === "IN_PROGRESS" && attempt.expiresAt <= now) {
    await prisma.$transaction((tx) => finalizeAttempt(tx, attempt.id, "AUTO_SUBMITTED", now));
    return true;
  }
  return false;
}

/**
 * Starts an attempt, or resumes the open one. Enforces publish state, window, module access and
 * maximum attempts on the server. The question/option order is fixed here.
 */
export async function startAttempt(actor: Actor, quizId: string, random: () => number = Math.random) {
  requirePermission(actor, "quizzes:attempt");
  const moduleWhere = await internModuleWhere(actor);
  const quiz = await prisma.quiz.findFirst({
    where: { id: quizId, status: "PUBLISHED", module: moduleWhere },
    include: { questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" }, select: { id: true } } } } },
  });
  if (!quiz) throw new NotFoundError("Quiz");
  const now = new Date();
  if (quiz.availableFrom && quiz.availableFrom > now) throw new InvalidStateError("This quiz is not open yet.");
  if (quiz.availableUntil && quiz.availableUntil <= now) throw new InvalidStateError("This quiz is closed.");
  if (quiz.questions.length === 0) throw new InvalidStateError("This quiz has no questions.");

  const open = await prisma.quizAttempt.findFirst({ where: { quizId, userId: actor.userId, status: "IN_PROGRESS" } });
  if (open) {
    if (!(await closeIfExpired(open, now))) return { attempt: open, resumed: true };
  }

  const questionOrder = quiz.shuffleQuestions ? shuffle(quiz.questions, random) : quiz.questions;
  const layout: AttemptLayout = {
    questions: questionOrder.map((q) => ({
      id: q.id,
      options: (quiz.shuffleOptions ? shuffle(q.options, random) : q.options).map((o) => o.id),
    })),
  };
  const maxScore = quiz.questions.reduce((s, q) => s + q.marks, 0);

  try {
    const attempt = await prisma.$transaction(async (tx) => {
      const used = await tx.quizAttempt.count({ where: { quizId, userId: actor.userId } });
      if (used >= quiz.maxAttempts) throw new InvalidStateError("You have used all attempts for this quiz.");
      return tx.quizAttempt.create({
        data: {
          quizId,
          userId: actor.userId,
          attemptNumber: used + 1,
          startedAt: now,
          expiresAt: attemptDeadline(now, quiz.timeLimitMinutes, quiz.availableUntil),
          layout: layout as unknown as Prisma.InputJsonValue,
          maxScore,
        },
      });
    });
    return { attempt, resumed: false };
  } catch (err) {
    // Unique (quiz,user,attemptNumber) or one-in-progress index: a parallel request won the race.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError("Another attempt was started at the same time. Reload the page.");
    }
    throw err;
  }
}

/** Status and quiz title only, for a page that decides where to send the intern. Closes an expired attempt. */
export async function getAttemptHeader(actor: Actor, attemptId: string) {
  const attempt = await loadOwnAttempt(actor, attemptId);
  const [closed, quiz] = await Promise.all([
    closeIfExpired(attempt),
    prisma.quiz.findUniqueOrThrow({ where: { id: attempt.quizId }, select: { id: true, title: true } }),
  ]);
  return { id: attempt.id, status: closed ? ("AUTO_SUBMITTED" as const) : attempt.status, quiz };
}

/** Attempt for the taking screen. Options never include the `isCorrect` flag. */
export async function getAttemptForIntern(actor: Actor, attemptId: string) {
  let attempt = await loadOwnAttempt(actor, attemptId);
  if (await closeIfExpired(attempt)) attempt = await loadOwnAttempt(actor, attemptId);
  const layout = attempt.layout as unknown as AttemptLayout;
  const [quiz, answers] = await Promise.all([
    prisma.quiz.findUniqueOrThrow({
      where: { id: attempt.quizId },
      select: {
        id: true,
        title: true,
        instructions: true,
        questions: { select: { id: true, prompt: true, type: true, marks: true, options: { select: { id: true, label: true } } } },
      },
    }),
    prisma.quizAnswer.findMany({ where: { attemptId }, select: { questionId: true, selectedOptionIds: true } }),
  ]);
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const questions = layout.questions.flatMap((lq) => {
    const q = byId.get(lq.id);
    if (!q) return [];
    const opts = new Map(q.options.map((o) => [o.id, o]));
    return [{ id: q.id, prompt: q.prompt, type: q.type, marks: q.marks, options: lq.options.flatMap((id) => (opts.has(id) ? [opts.get(id)!] : [])) }];
  });
  return {
    id: attempt.id,
    quiz: { id: quiz.id, title: quiz.title, instructions: quiz.instructions },
    status: attempt.status,
    attemptNumber: attempt.attemptNumber,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    serverNow: new Date(),
    questions,
    answers: Object.fromEntries(answers.map((a) => [a.questionId, a.selectedOptionIds])),
  };
}

/** Saves answers while the attempt is open. Validates that options belong to their question. */
export async function saveAnswers(actor: Actor, attemptId: string, answers: { questionId: string; selectedOptionIds: string[] }[]) {
  // Both reads run together: this path runs on every answer click. The question read is limited to the
  // quiz of this intern's own attempt, and a missing attempt still fails first with "not found".
  const [attempt, questions] = await Promise.all([
    loadOwnAttempt(actor, attemptId),
    prisma.question.findMany({
      where: { id: { in: answers.map((a) => a.questionId) }, quiz: { attempts: { some: { id: attemptId, userId: actor.userId } } } },
      include: { options: { select: { id: true } } },
    }),
  ]);
  if (attempt.status !== "IN_PROGRESS") throw new InvalidStateError("This attempt is already submitted.");
  if (await closeIfExpired(attempt)) throw new InvalidStateError("Time is up. The attempt was submitted automatically.");
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q) throw new ValidationError("An answer refers to a question that is not in this quiz.");
    const valid = new Set(q.options.map((o) => o.id));
    const unique = [...new Set(a.selectedOptionIds)];
    if (unique.some((id) => !valid.has(id))) throw new ValidationError("An answer refers to an option that is not in its question.");
    if (q.type === "SINGLE_CHOICE" && unique.length > 1) throw new ValidationError("Select only one option for single-choice questions.");
    a.selectedOptionIds = unique;
  }
  const upserts = answers.map((a) =>
    prisma.quizAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId: a.questionId } },
      create: { attemptId, questionId: a.questionId, selectedOptionIds: a.selectedOptionIds },
      update: { selectedOptionIds: a.selectedOptionIds },
    }),
  );
  // One upsert is atomic by itself, which is the normal case (one click). A transaction adds two round trips.
  if (upserts.length === 1) await upserts[0];
  else await prisma.$transaction(upserts);
  return { saved: answers.length, expiresAt: attempt.expiresAt };
}

/** Submits an attempt. Idempotent: a second submit returns the existing result. */
export async function submitAttempt(actor: Actor, attemptId: string) {
  const attempt = await loadOwnAttempt(actor, attemptId);
  if (attempt.status === "IN_PROGRESS") {
    const now = new Date();
    const late = now.getTime() > attempt.expiresAt.getTime() + SUBMIT_GRACE_MS;
    await prisma.$transaction((tx) => finalizeAttempt(tx, attemptId, late ? "AUTO_SUBMITTED" : "SUBMITTED", now));
  }
  return getAttemptResult(actor, attemptId);
}

/**
 * Result view. Interns get the score only when the visibility rule releases it, and correct
 * answers only when the quiz allows it. Staff in scope always see the full result.
 */
export async function getAttemptResult(actor: Actor, attemptId: string) {
  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: { select: { id: true, name: true } },
      answers: true,
      quiz: {
        include: {
          module: { select: { programId: true } },
          questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
        },
      },
    },
  });
  if (!attempt || attempt.quiz.organizationId !== actor.organizationId) throw new NotFoundError("Attempt");

  const isOwner = attempt.userId === actor.userId;
  let staffView = false;
  if (!isOwner) {
    // Hide the attempt's existence from anyone who is not staff in scope.
    if (!hasPermission(actor, "assessments:read")) throw new NotFoundError("Attempt");
    const programWhere = hasPermission(actor, "quizzes:manage") ? await manageableProgramWhere(actor) : await readableProgramWhere(actor);
    const inProgram = await prisma.program.count({ where: { AND: [programWhere, { id: attempt.quiz.module.programId }] } });
    const interns = await internScopeIds(actor);
    if (!inProgram || (interns !== null && !interns.includes(attempt.userId))) throw new NotFoundError("Attempt");
    staffView = true;
  } else if (await closeIfExpired(attempt)) {
    return getAttemptResult(actor, attemptId);
  }

  if (attempt.status === "IN_PROGRESS") throw new InvalidStateError("This attempt is still in progress.");
  const now = new Date();
  const released = staffView || isResultReleased(attempt.quiz.resultVisibility, attempt.quiz.availableUntil, now);
  // An intern who can still start an attempt must not see the answer key: the next attempt would be a copy.
  let answersHeld = false;
  if (!staffView && released && attempt.quiz.showCorrectAnswers) {
    const closed = attempt.quiz.availableUntil !== null && now >= attempt.quiz.availableUntil;
    if (!closed) {
      const used = await prisma.quizAttempt.count({ where: { quizId: attempt.quizId, userId: attempt.userId } });
      answersHeld = used < attempt.quiz.maxAttempts;
    }
  }
  const showAnswers = staffView || (released && attempt.quiz.showCorrectAnswers && !answersHeld);

  const base = {
    id: attempt.id,
    quiz: { id: attempt.quiz.id, title: attempt.quiz.title, passingPercent: attempt.quiz.passingPercent, resultVisibility: attempt.quiz.resultVisibility },
    intern: attempt.user,
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    resultReleased: released,
    answersHeld,
  };
  if (!released) return { ...base, score: null, maxScore: null, percentage: null, passed: null, questions: null };

  const answers = new Map(attempt.answers.map((a) => [a.questionId, a]));
  return {
    ...base,
    score: attempt.score,
    maxScore: attempt.maxScore,
    percentage: attempt.percentage === null ? null : Number(attempt.percentage),
    passed: attempt.passed,
    questions: showAnswers
      ? attempt.quiz.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          type: q.type,
          marks: q.marks,
          marksAwarded: answers.get(q.id)?.marksAwarded ?? 0,
          selectedOptionIds: answers.get(q.id)?.selectedOptionIds ?? [],
          options: q.options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect })),
        }))
      : null,
  };
}

/** Background sweep: auto-submits attempts whose deadline passed. Safe to run on many instances. */
export async function finalizeExpiredAttempts(now = new Date(), batchSize = 200) {
  const expired = await prisma.quizAttempt.findMany({
    where: { status: "IN_PROGRESS", expiresAt: { lte: now } },
    select: { id: true },
    take: batchSize,
  });
  let finalized = 0;
  for (const { id } of expired) {
    try {
      if (await prisma.$transaction((tx) => finalizeAttempt(tx, id, "AUTO_SUBMITTED", now))) finalized++;
    } catch (err) {
      logger.error("quiz.finalize_failed", { attemptId: id, err });
    }
  }
  return { finalized };
}
