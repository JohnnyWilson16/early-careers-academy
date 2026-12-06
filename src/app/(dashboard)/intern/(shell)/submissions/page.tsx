import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listSubmissions } from "@/server/services/submission-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Pager } from "@/components/shared/pager";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "My submissions" };

export default async function Page({ searchParams }: PageProps<"/intern/submissions">) {
  const actor = await requirePageActor("INTERN");
  const sp = flat(await searchParams);
  const subs = await listSubmissions(actor, { scope: "mine" }, pageParams(sp));
  return (
    <>
      <PageHeader title="My submissions" description="Every version you submitted, with its evaluation status." />
      {subs.items.length === 0 ? (
        <EmptyState title="No submissions yet" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Assignment</TableHead>
              <TableHead className="hidden sm:table-cell text-right">Version</TableHead>
              <TableHead className="hidden sm:table-cell">Submitted</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subs.items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link href={`/intern/assignments/${s.assignment.id}`} className="font-medium hover:underline">
                    {s.assignment.title}
                  </Link>
                </TableCell>
                <TableCell className="hidden sm:table-cell text-right tabular-nums">v{s.version}</TableCell>
                <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{formatDateTime(s.submittedAt)}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-1">
                    <StatusBadge status={s.status} /> {s.isLate && <Badge variant="warning">Late</Badge>}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{s.evaluation?.score != null ? `${s.evaluation.score}/${s.assignment.maxMarks}` : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={subs.nextCursor} searchParams={sp} basePath="/intern/submissions" />
    </>
  );
}
