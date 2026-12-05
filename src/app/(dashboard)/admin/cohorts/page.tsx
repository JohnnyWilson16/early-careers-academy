import { requirePageActor } from "@/lib/auth/page-guard";
import { listCohorts } from "@/server/services/cohort-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { CohortFormDialog } from "@/features/cohorts/cohort-form-dialog";
import { CohortList } from "@/features/cohorts/cohort-list";

export const metadata = { title: "Cohorts" };

export default async function CohortsPage({ searchParams }: PageProps<"/admin/cohorts">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  const cohorts = await listCohorts(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Cohorts" description="Groups of interns training in the same period." actions={<CohortFormDialog />} />
      <CohortList cohorts={cohorts.items} basePath="/admin/cohorts" emptyHint="Create the first cohort, then invite interns into it." />
      <Pager nextCursor={cohorts.nextCursor} searchParams={sp} basePath="/admin/cohorts" />
    </>
  );
}
