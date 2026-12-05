import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getAttemptForIntern, getAttemptResult } from "@/server/services/quiz-attempt-service";
import { PageHeader } from "@/components/shared/page-header";
import { QuizRunner } from "@/features/quizzes/quiz-runner";
import { AttemptResult } from "@/features/quizzes/attempt-result";

export const metadata = { title: "Quiz attempt" };

export default async function Page({ params }: PageProps<"/intern/attempts/[id]">) {
  const actor = await requirePageActor("INTERN");
  const { id } = await params;
  const attempt = await loadOr404(() => getAttemptForIntern(actor, id));
  if (attempt.status === "IN_PROGRESS") {
    return (
      <>
        <PageHeader title={attempt.quiz.title} back={{ href: `/intern/quizzes/${attempt.quiz.id}`, label: "Quiz" }} />
        <QuizRunner
          attempt={{
            id: attempt.id,
            quiz: { title: attempt.quiz.title },
            expiresAt: attempt.expiresAt.toISOString(),
            serverNow: attempt.serverNow.toISOString(),
            questions: attempt.questions,
            answers: attempt.answers,
          }}
        />
      </>
    );
  }
  const result = await getAttemptResult(actor, id);
  return (
    <>
      <PageHeader title={`${attempt.quiz.title} – result`} back={{ href: `/intern/quizzes/${attempt.quiz.id}`, label: "Quiz" }} />
      <AttemptResult result={result} />
    </>
  );
}
