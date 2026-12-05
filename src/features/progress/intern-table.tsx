import Link from "next/link";
import type { getMentorAnalytics } from "@/server/services/analytics-service";
import { formatPercent } from "@/lib/utils/format";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function InternPerformanceTable({ interns, hrefBase }: { interns: Awaited<ReturnType<typeof getMentorAnalytics>>["interns"]; hrefBase: string }) {
  if (interns.length === 0) return <EmptyState title="No interns assigned" description="An administrator assigns mentors to cohorts." />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Intern</TableHead>
          <TableHead>Cohort</TableHead>
          <TableHead className="w-44">Completion</TableHead>
          <TableHead className="text-right">Quiz avg.</TableHead>
          <TableHead className="text-right">Assignment avg.</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {interns.map((i) => (
          <TableRow key={i.id}>
            <TableCell>
              <Link href={`${hrefBase}/${i.id}`} className="font-medium hover:underline">
                {i.name}
              </Link>
              <div className="text-xs text-muted-foreground">{i.email}</div>
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">{i.cohort.name}</TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Progress value={i.completion} label={`${i.name} completion`} />
                <span className="w-10 text-right text-xs tabular-nums">{formatPercent(i.completion)}</span>
              </div>
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatPercent(i.quizAverage, 1)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatPercent(i.assignmentAverage, 1)}</TableCell>
            <TableCell>{i.needsSupport && <Badge variant="warning">Needs support</Badge>}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
