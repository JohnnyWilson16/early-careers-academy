import Link from "next/link";
import type { getInternAnalytics } from "@/server/services/analytics-service";
import { formatDateTime, formatPercent, humanize } from "@/lib/utils/format";
import { Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProgramProgressList } from "@/features/learning/progress-summary";

/** Individual progress and performance report. Completion and scores are shown separately. */
export function InternReport({ data, submissionHref, attemptHref }: { data: Awaited<ReturnType<typeof getInternAnalytics>>; submissionHref?: (id: string) => string; attemptHref?: (id: string) => string }) {
  const p = data.progress;
  return (
    <>
      <StatGrid className="mb-8">
        <Stat label="Completion" value={formatPercent(p.completion)} hint={`${p.completedItems} of ${p.totalItems} items`} />
        <Stat label="Quizzes completed" value={p.quizzesCompleted} />
        <Stat label="Quiz average" value={formatPercent(p.quizAverage, 1)} hint="Best attempt per quiz" />
        <Stat label="Assignment average" value={formatPercent(p.assignmentAverage, 1)} hint={`${p.assignmentsEvaluated} evaluated`} />
      </StatGrid>
      <Section title="Learning progress">
        <ProgramProgressList progress={p} />
      </Section>
      <Section title="Quiz history">
        {data.quizHistory.length === 0 ? (
          <EmptyState title="No quiz attempts yet" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quiz</TableHead>
                <TableHead className="text-right">Attempt</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.quizHistory.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{attemptHref ? <Link href={attemptHref(a.id)} className="hover:underline">{a.quiz.title}</Link> : a.quiz.title}</TableCell>
                  <TableCell className="text-right tabular-nums">#{a.attemptNumber}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDateTime(a.submittedAt)} {a.status === "AUTO_SUBMITTED" && <span className="text-xs">({humanize(a.status)})</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{a.score === null ? "Not released" : `${a.score}/${a.maxScore} (${formatPercent(a.percentage, 1)})`}</TableCell>
                  <TableCell>{a.passed === null ? "—" : a.passed ? <Badge variant="success">Pass</Badge> : <Badge variant="danger">Below pass mark</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
      <Section title="Assignments">
        {data.submissions.length === 0 ? (
          <EmptyState title="No submissions yet" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assignment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.submissions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>{submissionHref ? <Link href={submissionHref(s.id)} className="hover:underline">{s.assignment.title}</Link> : s.assignment.title}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1">
                      <StatusBadge status={s.status} /> {s.isLate && <Badge variant="warning">Late</Badge>} {s.version > 1 && <span className="text-xs text-muted-foreground">v{s.version}</span>}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDateTime(s.submittedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.evaluation?.score != null ? `${s.evaluation.score}/${s.assignment.maxMarks}` : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
