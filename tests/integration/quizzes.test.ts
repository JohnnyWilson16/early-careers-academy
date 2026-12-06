import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { getAttemptForIntern, getAttemptResult, saveAnswers, startAttempt, submitAttempt, finalizeExpiredAttempts } from "@/server/services/quiz-attempt-service";
import { getQuizForIntern, listInternQuizzes, updateQuiz } from "@/server/services/quiz-service";
import { createWorld, publishedQuiz, type World } from "./helpers/world";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});

async function answerKey(quizId: string) {
  const questions = await prisma.question.findMany({
    where: { quizId },
    orderBy: { position: "asc" },
    include: { options: { orderBy: { position: "asc" } } },
  });
  return questions.map((q) => ({
    id: q.id,
    correct: q.options.filter((o) => o.isCorrect).map((o) => o.id),
    wrong: q.options.filter((o) => !o.isCorrect).map((o) => o.id),
  }));
}

describe("quiz attempts", () => {
  it("never sends correct answers to the taking screen", async () => {
    const quiz = await publishedQuiz(w);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    const view = await getAttemptForIntern(w.actors.internA, attempt.id);
    const json = JSON.stringify(view);
    expect(json).not.toContain("isCorrect");
    expect(view.questions).toHaveLength(2);
    const intro = JSON.stringify(await getQuizForIntern(w.actors.internA, quiz.id));
    expect(intro).not.toContain("isCorrect");
  });

  it("scores all-or-nothing per question on the server", async () => {
    const quiz = await publishedQuiz(w);
    const key = await answerKey(quiz.id);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    await saveAnswers(w.actors.internA, attempt.id, [
      { questionId: key[0]!.id, selectedOptionIds: key[0]!.correct },
      // Only one of the two correct options: no marks.
      { questionId: key[1]!.id, selectedOptionIds: [key[1]!.correct[0]!] },
    ]);
    const result = await submitAttempt(w.actors.internA, attempt.id);
    expect(result.status).toBe("SUBMITTED");
    expect(result.score).toBe(2);
    expect(result.maxScore).toBe(5);
    expect(result.percentage).toBe(40);
    expect(result.passed).toBe(false);
  });

  it("is idempotent on double submit", async () => {
    const quiz = await publishedQuiz(w);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    const [a, b] = await Promise.all([submitAttempt(w.actors.internA, attempt.id), submitAttempt(w.actors.internA, attempt.id)]);
    expect(a.status).toBe("SUBMITTED");
    expect(b.status).toBe("SUBMITTED");
    const audits = await prisma.auditLog.count({ where: { entityId: attempt.id, action: "quiz.attempt_submitted" } });
    expect(audits).toBe(1);
  });

  it("resumes the open attempt instead of creating a second one", async () => {
    const quiz = await publishedQuiz(w);
    const first = await startAttempt(w.actors.internA, quiz.id);
    const second = await startAttempt(w.actors.internA, quiz.id);
    expect(second.resumed).toBe(true);
    expect(second.attempt.id).toBe(first.attempt.id);
  });

  it("enforces the maximum number of attempts", async () => {
    const quiz = await publishedQuiz(w, { maxAttempts: 1 });
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    await submitAttempt(w.actors.internA, attempt.id);
    await expect(startAttempt(w.actors.internA, quiz.id)).rejects.toMatchObject({ status: 409 });
  });

  it("auto-submits an expired attempt and refuses late answers", async () => {
    const quiz = await publishedQuiz(w);
    const key = await answerKey(quiz.id);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    await saveAnswers(w.actors.internA, attempt.id, [{ questionId: key[0]!.id, selectedOptionIds: key[0]!.correct }]);
    // Simulate the time limit passing.
    await prisma.quizAttempt.update({ where: { id: attempt.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    await expect(
      saveAnswers(w.actors.internA, attempt.id, [{ questionId: key[1]!.id, selectedOptionIds: key[1]!.correct }]),
    ).rejects.toMatchObject({ status: 409 });
    const row = await prisma.quizAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe("AUTO_SUBMITTED");
    expect(row.score).toBe(2);
  });

  it("the background sweep closes expired attempts", async () => {
    const quiz = await publishedQuiz(w);
    const { attempt } = await startAttempt(w.actors.internB, quiz.id);
    await prisma.quizAttempt.update({ where: { id: attempt.id }, data: { expiresAt: new Date(Date.now() - 1_000) } });
    const { finalized } = await finalizeExpiredAttempts();
    expect(finalized).toBeGreaterThanOrEqual(1);
    const row = await prisma.quizAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe("AUTO_SUBMITTED");
  });

  it("refuses an option that belongs to another question", async () => {
    const quiz = await publishedQuiz(w);
    const key = await answerKey(quiz.id);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    await expect(
      saveAnswers(w.actors.internA, attempt.id, [{ questionId: key[0]!.id, selectedOptionIds: [key[1]!.correct[0]!] }]),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("hides scores and answers when visibility is HIDDEN", async () => {
    const quiz = await publishedQuiz(w, { resultVisibility: "HIDDEN" });
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    const result = await submitAttempt(w.actors.internA, attempt.id);
    expect(result.resultReleased).toBe(false);
    expect(result.score).toBeNull();
    expect(result.questions).toBeNull();
    // Staff in scope still see the full result.
    const staff = await getAttemptResult(w.actors.trainer, attempt.id);
    expect(staff.score).not.toBeNull();
  });

  it("keeps correct answers back while the intern has attempts left", async () => {
    // Default test quiz: 2 attempts, immediate result, correct answers shown.
    const quiz = await publishedQuiz(w);
    const first = await startAttempt(w.actors.internB, quiz.id);
    const afterFirst = await submitAttempt(w.actors.internB, first.attempt.id);
    expect(afterFirst.score).not.toBeNull();
    expect(afterFirst.questions).toBeNull();
    expect(JSON.stringify(afterFirst)).not.toContain("isCorrect");
    const second = await startAttempt(w.actors.internB, quiz.id);
    const afterLast = await submitAttempt(w.actors.internB, second.attempt.id);
    expect(afterLast.questions).toHaveLength(2);
    // The first attempt now shows them too, and staff always see them.
    expect((await getAttemptResult(w.actors.internB, first.attempt.id)).questions).toHaveLength(2);
    expect((await getAttemptResult(w.actors.trainer, first.attempt.id)).questions).toHaveLength(2);
  });

  it("the quiz list hides the percentage until the result is released", async () => {
    const hidden = await publishedQuiz(w, { resultVisibility: "HIDDEN" });
    const open = await publishedQuiz(w);
    for (const q of [hidden, open]) {
      const { attempt } = await startAttempt(w.actors.internB, q.id);
      await submitAttempt(w.actors.internB, attempt.id);
    }
    const list = await listInternQuizzes(w.actors.internB, { limit: 100 });
    expect(list.items.find((q) => q.id === hidden.id)!.attempts[0]!.percentage).toBeNull();
    expect(list.items.find((q) => q.id === open.id)!.attempts[0]!.percentage).not.toBeNull();
  });

  it("does not show correct answers when the quiz does not allow it", async () => {
    const quiz = await publishedQuiz(w, { showCorrectAnswers: false });
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    const result = await submitAttempt(w.actors.internA, attempt.id);
    expect(result.score).not.toBeNull();
    expect(JSON.stringify(result)).not.toContain("isCorrect");
  });

  it("locks questions after the first attempt", async () => {
    const quiz = await publishedQuiz(w);
    await startAttempt(w.actors.internA, quiz.id);
    await expect(
      updateQuiz(w.actors.trainer, quiz.id, {
        questions: [{ type: "SINGLE_CHOICE", prompt: "x", marks: 1, options: [{ label: "a", isCorrect: true }, { label: "b", isCorrect: false }] }],
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("does not let an intern use another intern's attempt", async () => {
    const quiz = await publishedQuiz(w);
    const { attempt } = await startAttempt(w.actors.internA, quiz.id);
    await expect(getAttemptForIntern(w.actors.internB, attempt.id)).rejects.toMatchObject({ status: 404 });
    await expect(saveAnswers(w.actors.internB, attempt.id, [])).rejects.toMatchObject({ status: 404 });
    await expect(submitAttempt(w.actors.internB, attempt.id)).rejects.toMatchObject({ status: 404 });
    await expect(getAttemptResult(w.actors.internB, attempt.id)).rejects.toMatchObject({ status: 404 });
    // Staff outside the cohort cannot read it either.
    await submitAttempt(w.actors.internA, attempt.id);
    await expect(getAttemptResult(w.actors.trainerB, attempt.id)).rejects.toMatchObject({ status: 404 });
    await expect(getAttemptResult(w.actors.mentorB, attempt.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a quiz from a program not assigned to the intern's cohort", async () => {
    const quiz = await publishedQuiz(w);
    await expect(startAttempt(w.actors.internC, quiz.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a closed quiz", async () => {
    const quiz = await publishedQuiz(w);
    await prisma.quiz.update({ where: { id: quiz.id }, data: { availableUntil: new Date(Date.now() - 1000) } });
    await expect(startAttempt(w.actors.internA, quiz.id)).rejects.toMatchObject({ status: 409 });
  });
});
