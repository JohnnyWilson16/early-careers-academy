import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listMyEvaluations } from "@/server/services/evaluation-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Pager } from "@/components/shared/pager";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Evaluation history" };

export default async function Page({ searchParams }: PageProps<"/mentor/history">) {
  const actor = await requirePageActor("MENTOR");
  const sp = flat(await searchParams);
  const list = await listMyEvaluations(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Evaluation history" description="Evaluations you recorded, newest first." />
      {list.items.length === 0 ? (
        <EmptyState title="No evaluations yet" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Intern</TableHead>
              <TableHead>Assignment</TableHead>
              <TableHead>Decision</TableHead>
              <TableHead className="text-right">Score</TableHead>
              <TableHead>Evaluated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <Link href={`/mentor/reviews/${e.submission.id}`} className="font-medium hover:underline">
                    {e.submission.intern.name}
                  </Link>
                </TableCell>
                <TableCell className="text-sm">
                  {e.submission.assignment.title} <span className="text-xs text-muted-foreground">v{e.submission.version}</span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={e.decision} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{e.score != null ? `${e.score}/${e.submission.assignment.maxMarks}` : "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDateTime(e.evaluatedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={list.nextCursor} searchParams={sp} basePath="/mentor/history" />
    </>
  );
}
