import { requirePageActor } from "@/lib/auth/page-guard";
import { NewQuizPage } from "@/features/quizzes/quiz-staff-pages";

export const metadata = { title: "New quiz" };

export default async function Page({ searchParams }: PageProps<"/admin/quizzes/new">) {
  const actor = await requirePageActor("ADMIN");
  const sp = await searchParams;
  return <NewQuizPage actor={actor} basePath="/admin" moduleId={typeof sp.moduleId === "string" ? sp.moduleId : undefined} />;
}
