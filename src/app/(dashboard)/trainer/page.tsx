import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getTrainerAnalytics } from "@/server/services/analytics-service";
import { formatPercent, plural } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { WorkItem, WorkList } from "@/components/shared/work-list";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Trainer overview" };

export default async function TrainerDashboard() {
  const actor = await requirePageActor("TRAINER");
  const d = await getTrainerAnalytics(actor);
  const w = d.pendingWork;
  const away = d.engagement.interns - d.engagement.activeThisWeek;
  const quiet = w.draftQuizzes + w.draftAssignments + w.pendingReviews + away === 0;
  return (
    <>
      <PageHeader title="Overview" description="Work that waits, then how your cohorts and content are doing." />
      <Section title="Needs attention">
        {quiet ? (
          <EmptyState title="Nothing waits right now" description="Drafts to publish, submissions to review and interns who have not signed in appear here." />
        ) : (
          <WorkList label="Needs attention">
            {w.draftQuizzes > 0 && <WorkItem href="/trainer/quizzes" title={`${plural(w.draftQuizzes, "quiz draft")} not published`} detail="Interns cannot see a draft." note="Quizzes" />}
            {w.draftAssignments > 0 && (
              <WorkItem href="/trainer/assignments" title={`${plural(w.draftAssignments, "assignment draft")} not published`} detail="Interns cannot see a draft." note="Assignments" />
            )}
            {w.pendingReviews > 0 && (
              <WorkItem href="/trainer/submissions" title={`${plural(w.pendingReviews, "submission")} waiting for review`} detail="In your cohorts." note="Submissions" />
            )}
            {away > 0 && (
              <WorkItem
                href="/trainer/cohorts"
                title={`${plural(away, "intern")} did not sign in during the last 7 days`}
                detail={`${d.engagement.activeThisWeek} of ${d.engagement.interns} signed in.`}
                note="My cohorts"
              />
            )}
          </WorkList>
        )}
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="My cohorts">
          {d.cohorts.length === 0 ? (
            <EmptyState title="No cohorts yet" description="An administrator assigns trainers to cohorts." />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {d.cohorts.map((c) => (
                <li key={c.id} className="space-y-2 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/trainer/cohorts/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    <StatusBadge status={c.status} />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Progress value={c.averageCompletion ?? 0} label={`${c.name} average completion`} />
                    <span className="w-28 shrink-0 text-right">
                      {formatPercent(c.averageCompletion)} · {c.internCount} interns
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Module completion" description="Average across your interns.">
          {d.moduleCompletion.length === 0 ? (
            <EmptyState title="No module activity yet" />
          ) : (
            <ul className="space-y-2">
              {d.moduleCompletion.map((m) => (
                <li key={m.id} className="text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">
                      {m.title} <span className="text-xs text-muted-foreground">· {m.program}</span>
                    </span>
                    <span className="tabular-nums">{formatPercent(m.averageCompletion)}</span>
                  </div>
                  <Progress value={m.averageCompletion ?? 0} label={`${m.title} completion`} className="mt-1" />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Section title="Quiz performance">
        {d.quizPerformance.length === 0 ? (
          <EmptyState title="No published quizzes" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quiz</TableHead>
                <TableHead className="text-right">Submitted attempts</TableHead>
                <TableHead className="text-right">Average</TableHead>
                <TableHead className="text-right">Pass mark</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.quizPerformance.map((q) => (
                <TableRow key={q.id}>
                  <TableCell>
                    <Link href={`/trainer/quizzes/${q.id}`} className="hover:underline">
                      {q.title}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{q.attempts}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(q.average, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums">{q.passingPercent}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
