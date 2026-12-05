import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getInternDashboard } from "@/server/services/analytics-service";
import { formatDateTime, formatPercent } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { StatusBadge } from "@/components/shared/status-badge";
import { PlainText } from "@/components/shared/plain-text";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProgramProgressList } from "@/features/learning/progress-summary";

export const metadata = { title: "Dashboard" };

export default async function InternDashboard() {
  const actor = await requirePageActor("INTERN");
  const d = await getInternDashboard(actor);
  const completedModules = d.progress.programs.flatMap((p) => p.modules).filter((m) => m.totalItems > 0 && m.completedItems === m.totalItems).length;
  const pendingModules = d.progress.programs.flatMap((p) => p.modules).filter((m) => m.totalItems > 0 && m.completedItems < m.totalItems).length;
  return (
    <>
      <PageHeader title={`Hello, ${actor.name.split(" ")[0]}`} description="Your training at a glance." />
      <StatGrid className="mb-8">
        <Stat label="Overall completion" value={formatPercent(d.progress.completion)} hint={`${d.progress.completedItems} of ${d.progress.totalItems} items`} />
        <Stat label="Modules" value={`${completedModules} done`} hint={`${pendingModules} in progress`} />
        <Stat label="Quiz average" value={formatPercent(d.progress.quizAverage, 1)} hint="Released results only" />
        <Stat label="Assignment average" value={formatPercent(d.progress.assignmentAverage, 1)} hint={`${d.progress.assignmentsEvaluated} evaluated`} />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="My programs">
            <ProgramProgressList progress={d.progress} programHref={(id) => `/intern/learning/${id}`} />
          </Section>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Upcoming deadlines</CardTitle>
            </CardHeader>
            <CardContent>
              {d.upcomingDeadlines.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing due soon.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {d.upcomingDeadlines.map((x) => (
                    <li key={`${x.kind}-${x.id}`}>
                      <Link href={x.kind === "quiz" ? `/intern/quizzes/${x.id}` : `/intern/assignments/${x.id}`} className="font-medium hover:underline">
                        {x.title}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {x.kind === "quiz" ? "Quiz closes" : "Due"} {formatDateTime(x.dueAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>To do</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {d.pendingQuizzes.length === 0 && d.pendingAssignments.length === 0 && <p className="text-muted-foreground">You are up to date.</p>}
              {d.pendingQuizzes.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2">
                  <Link href={`/intern/quizzes/${q.id}`} className="hover:underline">
                    {q.title}
                  </Link>
                  <Badge variant="info">Quiz</Badge>
                </div>
              ))}
              {d.pendingAssignments.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2">
                  <Link href={`/intern/assignments/${a.id}`} className="hover:underline">
                    {a.title}
                  </Link>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent scores</CardTitle>
            </CardHeader>
            <CardContent>
              {d.recentScores.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quiz attempts yet.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {d.recentScores.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <Link href={`/intern/attempts/${s.id}`} className="hover:underline">
                        {s.title}
                      </Link>
                      <span className="tabular-nums">{s.percentage === null ? <span className="text-muted-foreground">Not released</span> : formatPercent(s.percentage, 1)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Latest feedback</CardTitle>
            </CardHeader>
            <CardContent>
              {d.latestFeedback.length === 0 ? (
                <p className="text-sm text-muted-foreground">No feedback yet.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {d.latestFeedback.map((f, i) => (
                    <li key={i}>
                      <Link href={`/intern/assignments/${f.submission.assignment.id}`} className="font-medium hover:underline">
                        {f.submission.assignment.title}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {f.evaluator.name} · {f.score != null ? `${f.score}/${f.submission.assignment.maxMarks}` : "no score"}
                      </div>
                      <PlainText text={f.feedback.length > 180 ? `${f.feedback.slice(0, 180)}…` : f.feedback} className="mt-1 text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
