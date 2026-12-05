import { requirePageActor } from "@/lib/auth/page-guard";
import { listCohorts } from "@/server/services/cohort-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { PageHeader } from "@/components/shared/page-header";
import { Pager } from "@/components/shared/pager";
import { CohortList } from "@/features/cohorts/cohort-list";

export const metadata = { title: "My cohorts" };

export default async function Page({ searchParams }: PageProps<"/trainer/cohorts">) {
  const actor = await requirePageActor("TRAINER");
  const sp = flat(await searchParams);
  const cohorts = await listCohorts(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="My cohorts" description="Cohorts where you are a trainer." />
      <CohortList cohorts={cohorts.items} basePath="/trainer/cohorts" emptyHint="An administrator assigns trainers to cohorts." />
      <Pager nextCursor={cohorts.nextCursor} searchParams={sp} basePath="/trainer/cohorts" />
    </>
  );
}
