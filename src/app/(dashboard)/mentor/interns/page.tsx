import { requirePageActor } from "@/lib/auth/page-guard";
import { getMentorAnalytics } from "@/server/services/analytics-service";
import { PageHeader } from "@/components/shared/page-header";
import { InternPerformanceTable } from "@/features/progress/intern-table";

export const metadata = { title: "My interns" };

export default async function Page() {
  const actor = await requirePageActor("MENTOR");
  const d = await getMentorAnalytics(actor);
  return (
    <>
      <PageHeader title="My interns" description="Interns in the cohorts you mentor." />
      <InternPerformanceTable interns={d.interns} hrefBase="/mentor/interns" />
    </>
  );
}
