import { requirePageActor } from "@/lib/auth/page-guard";
import { CohortReportPage } from "@/features/analytics/cohort-report";

export const metadata = { title: "Cohort report" };

export default async function Page({ params }: PageProps<"/admin/analytics/cohorts/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  return <CohortReportPage actor={actor} cohortId={id} backHref="/admin/analytics" internHref={(i) => `/admin/interns/${i}`} />;
}
