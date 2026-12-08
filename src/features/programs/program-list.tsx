import Link from "next/link";
import type { listPrograms } from "@/server/services/program-service";
import { formatDate } from "@/lib/utils/format";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function ProgramList({
  programs,
  basePath,
  emptyHint = "Create a program, add modules and materials, then publish it.",
}: {
  programs: Awaited<ReturnType<typeof listPrograms>>["items"];
  basePath: string;
  emptyHint?: string;
}) {
  if (programs.length === 0) return <EmptyState title="No training programs" description={emptyHint} />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Program</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Modules</TableHead>
          <TableHead>Cohorts</TableHead>
          <TableHead>Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {programs.map((p) => (
          <TableRow key={p.id}>
            <TableCell>
              <Link href={`${basePath}/programs/${p.id}`} className="font-medium hover:underline">
                {p.title}
              </Link>
              <div className="text-xs text-muted-foreground">by {p.createdBy.name}</div>
            </TableCell>
            <TableCell>
              <StatusBadge status={p.status} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{p.moduleCount}</TableCell>
            <TableCell className="text-sm">{p.cohorts.length ? p.cohorts.map((c) => c.name).join(", ") : <span className="text-muted-foreground">Not assigned</span>}</TableCell>
            <TableCell className="text-sm text-muted-foreground">{formatDate(p.updatedAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
