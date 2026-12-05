import { requirePageActor } from "@/lib/auth/page-guard";
import { getMentorAnalytics } from "@/server/services/analytics-service";
import { listCohorts } from "@/server/services/cohort-service";
import { PageHeader, Section } from "@/components/shared/page-header";
import { CohortList } from "@/features/cohorts/cohort-list";
import { InternPerformanceTable } from "@/features/progress/intern-table";

export const metadata = { title: "Performance" };

export default async function Page() {
  const actor = await requirePageActor("MENTOR");
  const [d, cohorts] = await Promise.all([getMentorAnalytics(actor), listCohorts(actor, { limit: 50 })]);
  return (
    <>
      <PageHeader title="Performance" description="Completion and scores for your interns. Open a cohort for the full report." />
      <Section title="Cohort reports">
        <CohortList cohorts={cohorts.items} basePath="/mentor/analytics/cohorts" emptyHint="You do not mentor a cohort yet." />
      </Section>
      <Section title="Interns">
        <InternPerformanceTable interns={d.interns} hrefBase="/mentor/interns" />
      </Section>
    </>
  );
}
