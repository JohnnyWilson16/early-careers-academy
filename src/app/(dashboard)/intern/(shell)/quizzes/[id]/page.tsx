import Link from "next/link";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getQuizForIntern } from "@/server/services/quiz-service";
import { formatDateTime, humanize } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PlainText } from "@/components/shared/plain-text";
import { Stat, StatGrid } from "@/components/shared/stat";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StartQuizButton } from "@/features/quizzes/start-quiz-button";

export const metadata = { title: "Quiz" };

export default async function Page({ params }: PageProps<"/intern/quizzes/[id]">) {
  const actor = await requirePageActor("INTERN");
  const { id } = await params;
  const quiz = await loadOr404(() => getQuizForIntern(actor, id));
  const finished = quiz.attempts.filter((a) => a.status !== "IN_PROGRESS");
  return (
    <>
      <PageHeader title={quiz.title} description={quiz.module.title} back={{ href: "/intern/quizzes", label: "Quizzes" }} />
      <StatGrid className="mb-6">
        <Stat label="Questions" value={quiz._count.questions} hint={`${quiz.totalMarks} marks`} />
        <Stat label="Time limit" value={`${quiz.timeLimitMinutes} min`} />
        <Stat label="Attempts left" value={quiz.attemptsRemaining} hint={`of ${quiz.maxAttempts}`} />
        <Stat label="Pass mark" value={`${quiz.passingPercent}%`} />
      </StatGrid>
      <Section title="Instructions">
        <PlainText text={quiz.instructions ?? "Read each question carefully. Your answers are saved as you go."} />
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>The timer runs on the server. Closing the page does not pause it.</li>
          <li>When time runs out, your saved answers are submitted automatically.</li>
          {quiz.availableUntil && <li>The quiz closes {formatDateTime(quiz.availableUntil)}.</li>}
        </ul>
      </Section>
      <div className="mb-8">
        {quiz.inProgressAttemptId ? (
          <Button size="lg" asChild>
            <Link href={`/intern/attempts/${quiz.inProgressAttemptId}/take`}>Resume attempt</Link>
          </Button>
        ) : !quiz.isOpen ? (
          <Alert variant="warning">{quiz.availableFrom && quiz.availableFrom > new Date() ? `This quiz opens ${formatDateTime(quiz.availableFrom)}.` : "This quiz is closed."}</Alert>
        ) : quiz.attemptsRemaining === 0 ? (
          <Alert>You have used all attempts for this quiz.</Alert>
        ) : (
          <StartQuizButton quizId={quiz.id} label={finished.length ? "Start new attempt" : "Start quiz"} timeLimitMinutes={quiz.timeLimitMinutes} attemptsRemaining={quiz.attemptsRemaining} />
        )}
      </div>
      {finished.length > 0 && (
        <Section title="Your attempts">
          <ul className="divide-y divide-border rounded-lg border border-border">
            {finished.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  Attempt {a.attemptNumber} · {humanize(a.status)} {formatDateTime(a.submittedAt)}
                </span>
                <Link href={`/intern/attempts/${a.id}`} className="text-primary hover:underline">
                  View result
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
