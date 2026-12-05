import { requirePageActor } from "@/lib/auth/page-guard";
import { QuizDetailPage } from "@/features/quizzes/quiz-staff-pages";

export const metadata = { title: "Quiz" };

export default async function Page({ params }: PageProps<"/trainer/quizzes/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  return <QuizDetailPage actor={actor} basePath="/trainer" quizId={id} />;
}
