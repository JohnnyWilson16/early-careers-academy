import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listInternQuizzes } from "@/server/services/quiz-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime, formatPercent } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Pager } from "@/components/shared/pager";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Quizzes" };

export default async function Page({ searchParams }: PageProps<"/intern/quizzes">) {
  const actor = await requirePageActor("INTERN");
  const sp = flat(await searchParams);
  const quizzes = await listInternQuizzes(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Quizzes" description="Quizzes from your assigned modules." />
      {quizzes.items.length === 0 ? (
        <EmptyState title="No quizzes yet" description="Quizzes appear here when your trainer publishes them." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Quiz</TableHead>
              <TableHead className="hidden sm:table-cell">Module</TableHead>
              <TableHead className="hidden sm:table-cell">Closes</TableHead>
              <TableHead className="hidden sm:table-cell text-right">Attempts</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quizzes.items.map((q) => {
              const done = q.attempts.filter((a) => a.status !== "IN_PROGRESS");
              const best = done.reduce<number | null>((m, a) => (a.percentage === null ? m : Math.max(m ?? 0, Number(a.percentage))), null);
              return (
                <TableRow key={q.id}>
                  <TableCell>
                    <Link href={`/intern/quizzes/${q.id}`} className="font-medium hover:underline">
                      {q.title}
                    </Link>
                    <div className="text-xs text-muted-foreground sm:hidden">
                      {q.attempts.length} of {q.maxAttempts} attempts used
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{q.module.title}</TableCell>
                  <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{formatDateTime(q.availableUntil)}</TableCell>
                  <TableCell className="hidden sm:table-cell text-right tabular-nums">
                    {q.attempts.length}/{q.maxAttempts}
                  </TableCell>
                  <TableCell>
                    {q.attempts.some((a) => a.status === "IN_PROGRESS") ? (
                      <Badge variant="warning">In progress</Badge>
                    ) : done.length ? (
                      <Badge variant="success">Completed{best !== null && q.resultVisibility === "IMMEDIATE" ? ` · best ${formatPercent(best)}` : ""}</Badge>
                    ) : (
                      <Badge variant="neutral">Not started</Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={quizzes.nextCursor} searchParams={sp} basePath="/intern/quizzes" />
    </>
  );
}
