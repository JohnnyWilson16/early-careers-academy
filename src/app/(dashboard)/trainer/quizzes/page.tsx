import { requirePageActor } from "@/lib/auth/page-guard";
import { listQuizzes } from "@/server/services/quiz-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { StaffQuizTable } from "@/features/quizzes/quiz-staff-pages";

export const metadata = { title: "Quizzes" };

export default async function Page({ searchParams }: PageProps<"/trainer/quizzes">) {
  const actor = await requirePageActor("TRAINER");
  const sp = flat(await searchParams);
  const quizzes = await listQuizzes(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Quizzes" description="Create quizzes from a module in the program editor." />
      <StaffQuizTable quizzes={quizzes.items} basePath="/trainer" />
      <Pager nextCursor={quizzes.nextCursor} searchParams={sp} basePath="/trainer/quizzes" />
    </>
  );
}
