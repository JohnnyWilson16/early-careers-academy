import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getAdminAnalytics } from "@/server/services/analytics-service";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkItem, WorkList } from "@/components/shared/work-list";
import { CohortProgressTable } from "@/features/analytics/cohort-progress-table";
import { formatDays, formatPercent, plural } from "@/lib/utils/format";

export const metadata = { title: "Admin overview" };

export default async function AdminDashboard() {
  const actor = await requirePageActor("ADMIN");
  const data = await getAdminAnalytics(actor);
  const t = data.totals;
  const now = new Date();
  const more = t.pendingEvaluations - data.waiting.length;
  const quiet = data.waiting.length === 0 && data.pendingInvitations === 0;
  return (
    <>
      <PageHeader title="Overview" description="Work that waits, then how each active cohort is doing." />
      <Section title="Needs attention">
        {quiet ? (
          <EmptyState title="Nothing waits right now" description="Submissions that need a review and invitations that are not accepted appear here." />
        ) : (
          <WorkList label="Needs attention">
            {data.waiting.map((s) => (
              <WorkItem
                key={s.id}
                href={`/admin/submissions/${s.id}`}
                title={`${s.intern.name}: ${s.assignment.title}`}
                detail={s.status === "UNDER_REVIEW" ? "A mentor started the review" : "No mentor has started the review"}
                note={`Waiting ${formatDays(s.submittedAt, now)}`}
              />
            ))}
            {more > 0 && <WorkItem href="/admin/submissions" title={`${plural(more, "more submission")} to review`} note="All submissions" />}
            {data.pendingInvitations > 0 && (
              <WorkItem
                href="/admin/users?status=INVITED"
                title={`${plural(data.pendingInvitations, "invitation")} not accepted`}
                detail="These people cannot sign in until they open their invitation link."
                note="People"
              />
            )}
          </WorkList>
        )}
      </Section>
      <Section title="Active cohorts" description="Completion counts finished items. Quiz and assignment averages count scores only.">
        <CohortProgressTable rows={data.cohorts} hrefBase="/admin/analytics/cohorts" />
      </Section>
      <Section
        title="Organisation"
        actions={
          <Link href="/admin/analytics" className="text-sm text-primary hover:underline">
            All reports
          </Link>
        }
      >
        <StatGrid>
          <Stat label="Interns" value={t.interns} hint="Active and invited" />
          <Stat label="Open assignments" value={t.openAssignments} hint="Deadline ahead" />
          <Stat label="Quiz average" value={formatPercent(t.quizAverage, 1)} hint={plural(t.quizAttempts, "submitted attempt")} />
          <Stat label="Quiz pass rate" value={formatPercent(t.quizPassRate, 1)} />
        </StatGrid>
      </Section>
    </>
  );
}
