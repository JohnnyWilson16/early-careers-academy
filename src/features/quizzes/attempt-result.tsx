import { CheckCircle2, XCircle } from "lucide-react";
import type { getAttemptResult } from "@/server/services/quiz-attempt-service";
import { formatDateTime, formatPercent, humanize } from "@/lib/utils/format";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

export function AttemptResult({ result }: { result: Awaited<ReturnType<typeof getAttemptResult>> }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div>
            <p className="text-sm text-muted-foreground">
              Attempt {result.attemptNumber}, {humanize(result.status).toLowerCase()} {formatDateTime(result.submittedAt)}
            </p>
            {result.resultReleased ? (
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {result.score}/{result.maxScore} <span className="text-lg text-muted-foreground">({formatPercent(result.percentage, 1)})</span>
              </p>
            ) : (
              <p className="mt-1 text-lg font-medium">Submitted</p>
            )}
          </div>
          {result.resultReleased && (result.passed ? <Badge variant="success">Passed (pass mark {result.quiz.passingPercent}%)</Badge> : <Badge variant="danger">Below pass mark ({result.quiz.passingPercent}%)</Badge>)}
        </CardContent>
      </Card>
      {!result.resultReleased && (
        <Alert>{result.quiz.resultVisibility === "AFTER_CLOSE" ? "Your score is released after the quiz closes." : "Your trainer does not show scores for this quiz. Mentors can see your result."}</Alert>
      )}
      {result.answersHeld && <Alert>The correct answers appear after your last attempt, or when the quiz closes.</Alert>}
      {result.questions && (
        <ol className="space-y-3">
          {result.questions.map((q, i) => {
            const correct = q.marksAwarded > 0;
            return (
              <li key={q.id} className="rounded-lg border border-border p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">
                    {i + 1}. {q.prompt}
                  </p>
                  <span className={cn("flex shrink-0 items-center gap-1 text-xs", correct ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
                    {correct ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {q.marksAwarded}/{q.marks}
                  </span>
                </div>
                <ul className="space-y-1 text-sm">
                  {q.options.map((o) => {
                    const picked = q.selectedOptionIds.includes(o.id);
                    return (
                      <li key={o.id} className={cn("rounded px-2 py-1", o.isCorrect && "bg-emerald-50 dark:bg-emerald-950", picked && !o.isCorrect && "bg-red-50 dark:bg-red-950")}>
                        <span aria-hidden>{picked ? "● " : "○ "}</span>
                        {picked && <span className="sr-only">Your answer: </span>}
                        {o.label}
                        {o.isCorrect && <span className="ml-2 text-xs text-emerald-700 dark:text-emerald-400">correct</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
