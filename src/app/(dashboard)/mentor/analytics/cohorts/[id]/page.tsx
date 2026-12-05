import { requirePageActor } from "@/lib/auth/page-guard";
import { CohortReportPage } from "@/features/analytics/cohort-report";

export const metadata = { title: "Cohort report" };

export default async function Page({ params }: PageProps<"/mentor/analytics/cohorts/[id]">) {
  const actor = await requirePageActor("MENTOR");
  const { id } = await params;
  return <CohortReportPage actor={actor} cohortId={id} backHref="/mentor/performance" internHref={(i) => `/mentor/interns/${i}`} />;
}
