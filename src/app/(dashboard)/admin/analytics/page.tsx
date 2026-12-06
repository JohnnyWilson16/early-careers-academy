import { requirePageActor } from "@/lib/auth/page-guard";
import { listCohorts } from "@/server/services/cohort-service";
import { getAdminAnalytics } from "@/server/services/analytics-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { Stat, StatGrid } from "@/components/shared/stat";
import { formatPercent, plural } from "@/lib/utils/format";
import { CohortProgressTable } from "@/features/analytics/cohort-progress-table";
import { CohortList } from "@/features/cohorts/cohort-list";

export const metadata = { title: "Reports" };

export default async function Page({ searchParams }: PageProps<"/admin/analytics">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const [analytics, cohorts] = await Promise.all([getAdminAnalytics(actor), listCohorts(actor, pageParams(sp))]);
  return (
    <>
      <PageHeader title="Reports" description="Open a cohort for results by intern and a CSV export." />
      <StatGrid className="mb-8">
        <Stat label="Interns" value={analytics.totals.interns} hint="Active and invited" />
        <Stat label="Published programs" value={analytics.totals.activePrograms} hint={`${plural(analytics.totals.completedProgramEnrolments, "enrolment")} at 100%`} />
        <Stat label="Quiz average" value={formatPercent(analytics.totals.quizAverage, 1)} hint={plural(analytics.totals.quizAttempts, "submitted attempt")} />
        <Stat label="Quiz pass rate" value={formatPercent(analytics.totals.quizPassRate, 1)} />
      </StatGrid>
      <Section title="Active cohorts">
        <CohortProgressTable rows={analytics.cohorts} hrefBase="/admin/analytics/cohorts" />
      </Section>
      <Section title="All cohorts">
        <CohortList cohorts={cohorts.items} basePath="/admin/analytics/cohorts" emptyHint="No cohorts yet." />
        <Pager nextCursor={cohorts.nextCursor} searchParams={sp} basePath="/admin/analytics" />
      </Section>
    </>
  );
}
