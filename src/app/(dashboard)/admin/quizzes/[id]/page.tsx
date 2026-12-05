import { requirePageActor } from "@/lib/auth/page-guard";
import { QuizDetailPage } from "@/features/quizzes/quiz-staff-pages";

export const metadata = { title: "Quiz" };

export default async function Page({ params }: PageProps<"/admin/quizzes/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  return <QuizDetailPage actor={actor} basePath="/admin" quizId={id} />;
}
