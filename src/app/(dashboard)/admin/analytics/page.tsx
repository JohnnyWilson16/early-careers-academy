import { requirePageActor } from "@/lib/auth/page-guard";
import { listCohorts } from "@/server/services/cohort-service";
import { getAdminAnalytics } from "@/server/services/analytics-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { CohortProgressTable } from "@/features/analytics/cohort-progress-table";
import { CohortList } from "@/features/cohorts/cohort-list";

export const metadata = { title: "Analytics" };

export default async function Page({ searchParams }: PageProps<"/admin/analytics">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const [analytics, cohorts] = await Promise.all([getAdminAnalytics(actor), listCohorts(actor, pageParams(sp))]);
  return (
    <>
      <PageHeader title="Analytics and reports" description="Open a cohort report for per-intern results and CSV export." />
      <Section title="Active cohorts">
        <CohortProgressTable rows={analytics.cohorts} hrefBase="/admin/analytics/cohorts" />
      </Section>
      <Section title="All cohorts" description="Open a cohort, then use “Cohort report”.">
        <CohortList cohorts={cohorts.items} basePath="/admin/analytics/cohorts" emptyHint="No cohorts yet." />
        <Pager nextCursor={cohorts.nextCursor} searchParams={sp} basePath="/admin/analytics" />
      </Section>
    </>
  );
}
