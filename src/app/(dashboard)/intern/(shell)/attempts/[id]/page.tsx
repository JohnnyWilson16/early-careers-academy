import { redirect } from "next/navigation";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getAttemptForIntern, getAttemptResult } from "@/server/services/quiz-attempt-service";
import { PageHeader } from "@/components/shared/page-header";
import { AttemptResult } from "@/features/quizzes/attempt-result";

export const metadata = { title: "Quiz result" };

export default async function Page({ params }: PageProps<"/intern/attempts/[id]">) {
  const actor = await requirePageActor("INTERN");
  const { id } = await params;
  const attempt = await loadOr404(() => getAttemptForIntern(actor, id));
  if (attempt.status === "IN_PROGRESS") redirect(`/intern/attempts/${id}/take`);
  const result = await getAttemptResult(actor, id);
  return (
    <>
      <PageHeader title={`${attempt.quiz.title}: result`} back={{ href: `/intern/quizzes/${attempt.quiz.id}`, label: "Quiz" }} />
      <AttemptResult result={result} />
    </>
  );
}
