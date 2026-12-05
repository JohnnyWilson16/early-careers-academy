import { requirePageActor } from "@/lib/auth/page-guard";
import { NewQuizPage } from "@/features/quizzes/quiz-staff-pages";

export const metadata = { title: "New quiz" };

export default async function Page({ searchParams }: PageProps<"/trainer/quizzes/new">) {
  const actor = await requirePageActor("TRAINER");
  const sp = await searchParams;
  return <NewQuizPage actor={actor} basePath="/trainer" moduleId={typeof sp.moduleId === "string" ? sp.moduleId : undefined} />;
}
