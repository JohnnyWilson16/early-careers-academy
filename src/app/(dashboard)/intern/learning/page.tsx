import { requirePageActor } from "@/lib/auth/page-guard";
import { getMyProgress } from "@/server/services/progress-service";
import { PageHeader } from "@/components/shared/page-header";
import { ProgramProgressList } from "@/features/learning/progress-summary";

export const metadata = { title: "My learning" };

export default async function MyLearning() {
  const actor = await requirePageActor("INTERN");
  const progress = await getMyProgress(actor);
  return (
    <>
      <PageHeader title="My learning" description="Programs assigned to your cohort." />
      <ProgramProgressList progress={progress} programHref={(id) => `/intern/learning/${id}`} />
    </>
  );
}
