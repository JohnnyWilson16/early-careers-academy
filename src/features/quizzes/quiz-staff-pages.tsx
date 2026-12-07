import Link from "next/link";
import { notFound } from "next/navigation";
import type { Actor } from "@/server/authorization/actor";
import { getQuizForManage, listQuizResults, listQuizzes } from "@/server/services/quiz-service";
import { loadModuleForManage } from "@/server/authorization/scope";
import { loadOr404 } from "@/lib/auth/page-guard";
import { formatDateTime, formatPercent, humanize } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { QuizBuilder } from "./quiz-builder";

type QuizList = Awaited<ReturnType<typeof listQuizzes>>["items"];

export function StaffQuizTable({ quizzes, basePath }: { quizzes: QuizList; basePath: string }) {
  if (quizzes.length === 0) return <EmptyState title="No quizzes yet" description="Open a program and use “New quiz” on a module." />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Quiz</TableHead>
          <TableHead>Program / module</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Questions</TableHead>
          <TableHead className="text-right">Attempts</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {quizzes.map((q) => (
          <TableRow key={q.id}>
            <TableCell>
              <Link href={`${basePath}/quizzes/${q.id}`} className="font-medium hover:underline">
                {q.title}
              </Link>
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {q.module.program.title} / {q.module.title}
            </TableCell>
            <TableCell>
              <StatusBadge status={q.status} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{q._count.questions}</TableCell>
            <TableCell className="text-right tabular-nums">{"attempts" in q._count ? (q._count as { attempts: number }).attempts : "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export async function NewQuizPage({ actor, basePath, moduleId }: { actor: Actor; basePath: string; moduleId?: string }) {
  if (!moduleId) notFound();
  const mod = await loadOr404(() => loadModuleForManage(actor, moduleId));
  return (
    <>
      <PageHeader title="New quiz" description={`${mod.program.title} / ${mod.title}`} back={{ href: `${basePath}/programs/${mod.programId}`, label: "Program" }} />
      <QuizBuilder basePath={basePath} moduleId={moduleId} />
    </>
  );
}

export async function QuizDetailPage({ actor, basePath, quizId }: { actor: Actor; basePath: string; quizId: string }) {
  const [quiz, results] = await Promise.all([loadOr404(() => getQuizForManage(actor, quizId)), loadOr404(() => listQuizResults(actor, quizId, { limit: 50 }))]);
  const locked = quiz._count.attempts > 0;
  return (
    <>
      <PageHeader
        title={quiz.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={quiz.status} /> {quiz.module.program.title} / {quiz.module.title}
          </span>
        }
        back={{ href: `${basePath}/programs/${quiz.module.program.id}`, label: "Program" }}
        actions={
          quiz.status !== "PUBLISHED" ? (
            <ActionButton path={`/api/v1/quizzes/${quiz.id}/publish`} success="Quiz published. Interns were notified.">
              Publish quiz
            </ActionButton>
          ) : (
            <Badge variant="success">Live for assigned interns</Badge>
          )
        }
      />
      <QuizBuilder
        basePath={basePath}
        locked={locked}
        quiz={{
          ...quiz,
          questions: quiz.questions.map((q) => ({ type: q.type, prompt: q.prompt, marks: q.marks, options: q.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })) })),
        }}
      />
      <div className="mt-10">
        <Section title="Results" description={`Submitted attempts from your interns. Pass mark ${quiz.passingPercent}%.`}>
          {results.items.length === 0 ? (
            <EmptyState title="No submitted attempts yet" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Intern</TableHead>
                  <TableHead className="text-right">Attempt</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.user.name}</TableCell>
                    <TableCell className="text-right tabular-nums">#{a.attemptNumber}</TableCell>
                    <TableCell className="text-sm">{humanize(a.status)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {a.score}/{a.maxScore}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(a.percentage === null ? null : Number(a.percentage), 1)}</TableCell>
                    <TableCell>{a.passed ? <Badge variant="success">Pass</Badge> : <Badge variant="danger">Below pass mark</Badge>}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDateTime(a.submittedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      </div>
    </>
  );
}
