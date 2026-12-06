import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getMentorAnalytics } from "@/server/services/analytics-service";
import { formatDays, formatPercent, plural } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkItem, WorkList } from "@/components/shared/work-list";
import { WeekRuler } from "@/components/shared/week-ruler";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Mentor overview" };

export default async function MentorDashboard() {
  const actor = await requirePageActor("MENTOR");
  const d = await getMentorAnalytics(actor);
  const support = d.interns.filter((i) => i.needsSupport);
  const now = new Date();
  const next = d.queue[0];
  const more = d.totals.pendingReviews - d.queue.length;
  return (
    <>
      <PageHeader
        title="Overview"
        description={`${plural(d.totals.interns, "intern")} assigned to you. ${plural(d.totals.evaluatedThisWeek, "evaluation")} done in the last 7 days.`}
        actions={
          next && (
            <Button asChild>
              <Link href={`/mentor/reviews/${next.id}`}>Review next submission</Link>
            </Button>
          )
        }
      />
      <Section title="Waiting for your review" description="Oldest first.">
        {d.queue.length === 0 ? (
          <EmptyState title="No submissions wait for you" description="New submissions from your interns appear here." />
        ) : (
          <WorkList label="Waiting for your review">
            {d.queue.map((s) => (
              <WorkItem
                key={s.id}
                href={`/mentor/reviews/${s.id}`}
                title={`${s.intern.name}: ${s.assignment.title}`}
                detail={[s.status === "UNDER_REVIEW" ? "You started this review" : "Not started", s.isLate ? "submitted late" : null].filter(Boolean).join(", ")}
                note={`Waiting ${formatDays(s.submittedAt, now)}`}
              />
            ))}
            {more > 0 && <WorkItem href="/mentor/reviews" title={`${plural(more, "more submission")} in the queue`} note="Review queue" />}
          </WorkList>
        )}
        {d.totals.revisionRequests > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {plural(d.totals.revisionRequests, "revision request")} {d.totals.revisionRequests === 1 ? "waits" : "wait"} for an intern to resubmit.
          </p>
        )}
      </Section>
      {d.cohorts.length > 0 && (
        <Section title="Your cohorts">
          <div className="space-y-6">
            {d.cohorts.map((c) => (
              <WeekRuler key={c.id} name={c.name} start={c.startDate} end={c.endDate} />
            ))}
          </div>
        </Section>
      )}
      <Section title="Interns who may need support" description="Completion below 50% or quiz average below 50%.">
        {support.length === 0 ? (
          <EmptyState title="No interns flagged" description="Everyone is above the support thresholds." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Intern</TableHead>
                <TableHead>Cohort</TableHead>
                <TableHead className="text-right">Completion</TableHead>
                <TableHead className="text-right">Quiz avg.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {support.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <Link href={`/mentor/interns/${i.id}`} className="font-medium hover:underline">
                      {i.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{i.cohort.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(i.completion)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(i.quizAverage, 1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
