import { requirePageActor } from "@/lib/auth/page-guard";
import { getInternAnalytics } from "@/server/services/analytics-service";
import { PageHeader } from "@/components/shared/page-header";
import { InternReport } from "@/features/progress/intern-report";

export const metadata = { title: "My progress" };

export default async function Page() {
  const actor = await requirePageActor("INTERN");
  const data = await getInternAnalytics(actor, actor.userId);
  return (
    <>
      <PageHeader title="My progress" description="Completion counts materials read, quizzes taken and assignments accepted. Scores are shown separately." />
      <InternReport data={data} attemptHref={(id) => `/intern/attempts/${id}`} />
    </>
  );
}
