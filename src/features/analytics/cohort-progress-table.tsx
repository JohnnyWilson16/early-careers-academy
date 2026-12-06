import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";
import { formatPercent, formatWeekOf } from "@/lib/utils/format";

export interface CohortRow {
  id: string;
  name: string;
  internCount: number;
  averageCompletion: number | null;
  averageQuiz: number | null;
  averageAssignment: number | null;
  pendingEvaluations: number;
  startDate?: Date;
  endDate?: Date;
}

export function CohortProgressTable({ rows, hrefBase }: { rows: CohortRow[]; hrefBase: string }) {
  if (rows.length === 0) return <EmptyState title="No active cohorts" description="Set a cohort's status to Active to track it here." />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Cohort</TableHead>
          <TableHead className="text-right">Interns</TableHead>
          <TableHead className="w-48">Avg. completion</TableHead>
          <TableHead className="text-right">Avg. quiz</TableHead>
          <TableHead className="text-right">Avg. assignment</TableHead>
          <TableHead className="text-right">Awaiting review</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <Link href={`${hrefBase}/${c.id}`} className="font-medium hover:underline">
                {c.name}
              </Link>
              {c.startDate && c.endDate && <div className="text-xs text-muted-foreground">{formatWeekOf(c.startDate, c.endDate)}</div>}
            </TableCell>
            <TableCell className="text-right tabular-nums">{c.internCount}</TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Progress value={c.averageCompletion ?? 0} label={`${c.name} average completion`} />
                <span className="w-12 text-right text-xs tabular-nums">{formatPercent(c.averageCompletion)}</span>
              </div>
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatPercent(c.averageQuiz)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatPercent(c.averageAssignment)}</TableCell>
            <TableCell className="text-right tabular-nums">{c.pendingEvaluations}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
