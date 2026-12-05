import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getAdminAnalytics } from "@/server/services/analytics-service";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { CohortProgressTable } from "@/features/analytics/cohort-progress-table";
import { Button } from "@/components/ui/button";
import { formatPercent } from "@/lib/utils/format";

export const metadata = { title: "Admin overview" };

export default async function AdminDashboard() {
  const actor = await requirePageActor("ADMIN");
  const data = await getAdminAnalytics(actor);
  const t = data.totals;
  return (
    <>
      <PageHeader
        title="Overview"
        description="Live figures from the training database."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/analytics">Reports</Link>
          </Button>
        }
      />
      <StatGrid className="mb-4">
        <Stat label="Interns" value={t.interns} hint="Active and invited" />
        <Stat label="Active cohorts" value={t.activeCohorts} />
        <Stat label="Published programs" value={t.activePrograms} />
        <Stat label="Completed programs" value={t.completedProgramEnrolments} hint="Intern enrolments at 100%" />
      </StatGrid>
      <StatGrid className="mb-8">
        <Stat label="Open assignments" value={t.openAssignments} hint="Published, deadline ahead" />
        <Stat label="Pending evaluations" value={t.pendingEvaluations} hint="Submitted or under review" />
        <Stat label="Quiz average" value={formatPercent(t.quizAverage, 1)} hint={`${t.quizAttempts} submitted attempts`} />
        <Stat label="Quiz pass rate" value={formatPercent(t.quizPassRate, 1)} />
      </StatGrid>
      <Section title="Cohort progress" description="Completion and performance are separate metrics. See docs for the formula.">
        <CohortProgressTable rows={data.cohorts} hrefBase="/admin/analytics/cohorts" />
      </Section>
    </>
  );
}
