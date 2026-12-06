import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listAssignments } from "@/server/services/assignment-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Pager } from "@/components/shared/pager";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Assignments" };

export default async function Page({ searchParams }: PageProps<"/intern/assignments">) {
  const actor = await requirePageActor("INTERN");
  const sp = flat(await searchParams);
  const list = await listAssignments(actor, pageParams(sp));
  return (
    <>
      <PageHeader title="Assignments" description="Practical tasks for your cohort, ordered by deadline." />
      {list.items.length === 0 ? (
        <EmptyState title="No assignments yet" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Assignment</TableHead>
              <TableHead className="hidden sm:table-cell">Module</TableHead>
              <TableHead>Deadline</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((a) => {
              const latest = "latestSubmission" in a ? a.latestSubmission : null;
              return (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/intern/assignments/${a.id}`} className="font-medium hover:underline">
                      {a.title}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{a.module.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDateTime(a.dueAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={latest?.status ?? "NOT_SUBMITTED"} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={list.nextCursor} searchParams={sp} basePath="/intern/assignments" />
    </>
  );
}
