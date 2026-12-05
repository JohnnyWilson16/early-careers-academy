import { requirePageActor } from "@/lib/auth/page-guard";
import { CohortReportPage } from "@/features/analytics/cohort-report";

export const metadata = { title: "Cohort report" };

export default async function Page({ params }: PageProps<"/trainer/analytics/cohorts/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  return <CohortReportPage actor={actor} cohortId={id} backHref="/trainer/cohorts" internHref={(i) => `/trainer/interns/${i}`} />;
}
