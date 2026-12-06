import { redirect } from "next/navigation";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getAttemptForIntern } from "@/server/services/quiz-attempt-service";
import { QuizRunner } from "@/features/quizzes/quiz-runner";

export const metadata = { title: "Quiz in progress" };

export default async function Page({ params }: PageProps<"/intern/attempts/[id]/take">) {
  const actor = await requirePageActor("INTERN");
  const { id } = await params;
  const attempt = await loadOr404(() => getAttemptForIntern(actor, id));
  if (attempt.status !== "IN_PROGRESS") redirect(`/intern/attempts/${id}`);
  return (
    <QuizRunner
      attempt={{
        id: attempt.id,
        quiz: { id: attempt.quiz.id, title: attempt.quiz.title },
        expiresAt: attempt.expiresAt.toISOString(),
        serverNow: attempt.serverNow.toISOString(),
        questions: attempt.questions,
        answers: attempt.answers,
      }}
    />
  );
}
