import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getInternDashboard } from "@/server/services/analytics-service";
import { formatDateTime, formatDays, formatPercent } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { EmptyState } from "@/components/shared/empty-state";
import { PlainText } from "@/components/shared/plain-text";
import { WorkItem, WorkList } from "@/components/shared/work-list";
import { WeekRuler } from "@/components/shared/week-ruler";
import { Button } from "@/components/ui/button";
import { ProgramProgressList } from "@/features/learning/progress-summary";

export const metadata = { title: "Home" };

export default async function InternDashboard() {
  const actor = await requirePageActor("INTERN");
  const d = await getInternDashboard(actor);
  const now = new Date();
  const nextModule = d.progress.programs.flatMap((p) => p.modules.map((m) => ({ ...m, program: p.title }))).find((m) => m.totalItems > 0 && m.completedItems < m.totalItems);
  const upToDate = !nextModule && d.pendingQuizzes.length === 0 && d.pendingAssignments.length === 0;
  const feedback = d.latestFeedback[0];
  const running = d.inProgressAttempt;
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Hello, ${actor.name.split(" ")[0]}`} />
      {running && (
        <div role="status" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 px-4 py-3">
          <p className="text-sm">
            <span className="font-medium">Quiz in progress: {running.quiz.title}.</span> The timer is running. It ends {formatDateTime(running.expiresAt)}.
          </p>
          <Button asChild>
            <Link href={`/intern/attempts/${running.id}/take`}>Resume quiz</Link>
          </Button>
        </div>
      )}
      {d.cohorts.map((c) => (
        <div key={c.id} className="mb-8">
          <WeekRuler
            as="h2"
            name={c.name}
            start={c.startDate}
            end={c.endDate}
            marks={d.upcomingDeadlines.map((x) => ({ date: x.dueAt, label: `${x.title} ${x.kind === "quiz" ? "closes" : "is due"}`, href: x.kind === "quiz" ? `/intern/quizzes/${x.id}` : `/intern/assignments/${x.id}` }))}
          />
        </div>
      ))}
      <Section title="Next for you">
        {upToDate ? (
          <EmptyState title="You are up to date" description="New materials, quizzes and assignments appear here when your trainer publishes them." />
        ) : (
          <WorkList label="Next for you">
            {nextModule && (
              <WorkItem
                href={`/intern/modules/${nextModule.id}`}
                title={`Continue ${nextModule.title}`}
                detail={nextModule.program}
                note={`${nextModule.completedItems} of ${nextModule.totalItems} done`}
              />
            )}
            {d.pendingAssignments.map((a) => (
              <WorkItem
                key={a.id}
                href={`/intern/assignments/${a.id}`}
                title={a.title}
                detail={a.status === "REVISION_REQUESTED" ? "Assignment. Your mentor asked for a revision." : "Assignment"}
                note={a.dueAt > now ? `Due in ${formatDays(now, a.dueAt)}` : "Past the deadline"}
              />
            ))}
            {d.pendingQuizzes.map((q) => (
              <WorkItem key={q.id} href={`/intern/quizzes/${q.id}`} title={q.title} detail="Quiz" note={q.availableUntil ? `Closes in ${formatDays(now, q.availableUntil)}` : "No closing date"} />
            ))}
          </WorkList>
        )}
      </Section>
      {feedback && (
        <Section
          title="Latest feedback"
          actions={
            <Link href="/intern/submissions" className="text-sm link">
              All submissions
            </Link>
          }
        >
          <figure className="rounded-sheet border border-border bg-card p-5">
            <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <span>
                <span className="font-medium">{feedback.evaluator.name}</span>
                <span className="text-muted-foreground"> on </span>
                <Link href={`/intern/assignments/${feedback.submission.assignment.id}`} className="font-medium hover:underline">
                  {feedback.submission.assignment.title}
                </Link>
              </span>
              {feedback.score != null && (
                <span className="text-lg font-semibold tabular-nums text-mark">
                  {feedback.score}/{feedback.submission.assignment.maxMarks}
                </span>
              )}
            </figcaption>
            <blockquote>
              <PlainText text={feedback.feedback} voice />
            </blockquote>
          </figure>
        </Section>
      )}
      <Section title="My programs">
        <ProgramProgressList progress={d.progress} programHref={(id) => `/intern/learning/${id}`} />
      </Section>
      {d.recentScores.length > 0 && (
        <Section title="Recent quiz results">
          <ul className="divide-y divide-border border-y border-border text-sm">
            {d.recentScores.map((s) => (
              <li key={s.id} className="flex min-h-11 items-center justify-between gap-2 px-1">
                <Link href={`/intern/attempts/${s.id}`} className="hover:underline">
                  {s.title}
                </Link>
                <span className="tabular-nums">{s.percentage === null ? <span className="text-muted-foreground">Not released</span> : formatPercent(s.percentage, 1)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section
        title="So far"
        actions={
          <Link href="/intern/progress" className="text-sm link">
            My progress
          </Link>
        }
      >
        <StatGrid>
          <Stat label="Completion" value={formatPercent(d.progress.completion)} hint={`${d.progress.completedItems} of ${d.progress.totalItems} items`} />
          <Stat label="Quiz average" value={formatPercent(d.progress.quizAverage, 1)} hint="Released results only" />
          <Stat label="Assignment average" value={formatPercent(d.progress.assignmentAverage, 1)} hint={`${d.progress.assignmentsEvaluated} evaluated`} />
        </StatGrid>
      </Section>
    </div>
  );
}
