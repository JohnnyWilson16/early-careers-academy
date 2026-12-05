import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getCohort } from "@/server/services/cohort-service";
import { CohortDetail } from "@/features/cohorts/cohort-detail";

export const metadata = { title: "Cohort" };

export default async function Page({ params }: PageProps<"/trainer/cohorts/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  const cohort = await loadOr404(() => getCohort(actor, id));
  return <CohortDetail actor={actor} cohort={cohort} basePath="/trainer/cohorts" canManage={false} />;
}
