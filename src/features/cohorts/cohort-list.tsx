import Link from "next/link";
import type { listCohorts } from "@/server/services/cohort-service";
import { formatDate } from "@/lib/utils/format";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function CohortList({ cohorts, basePath, emptyHint }: { cohorts: Awaited<ReturnType<typeof listCohorts>>["items"]; basePath: string; emptyHint: string }) {
  if (cohorts.length === 0) return <EmptyState title="No cohorts" description={emptyHint} />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Cohort</TableHead>
          <TableHead>Dates</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Interns</TableHead>
          <TableHead className="text-right">Trainers</TableHead>
          <TableHead className="text-right">Mentors</TableHead>
          <TableHead className="text-right">Programs</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cohorts.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <Link href={`${basePath}/${c.id}`} className="font-medium hover:underline">
                {c.name}
              </Link>
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {formatDate(c.startDate)} – {formatDate(c.endDate)}
            </TableCell>
            <TableCell>
              <StatusBadge status={c.status} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{c.internCount}</TableCell>
            <TableCell className="text-right tabular-nums">{c.trainerCount}</TableCell>
            <TableCell className="text-right tabular-nums">{c.mentorCount}</TableCell>
            <TableCell className="text-right tabular-nums">{c.programCount}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
