import Link from "next/link";
import { Download } from "lucide-react";
import type { Actor } from "@/server/authorization/actor";
import { getCohortReport } from "@/server/services/analytics-service";
import { loadOr404 } from "@/lib/auth/page-guard";
import { formatDate, formatDateTime, formatPercent } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export async function CohortReportPage({ actor, cohortId, backHref, internHref }: { actor: Actor; cohortId: string; backHref: string; internHref: (id: string) => string }) {
  const report = await loadOr404(() => getCohortReport(actor, cohortId));
  const canExport = actor.permissions.has("reports:export");
  return (
    <>
      <PageHeader
        title={`${report.cohort.name} – report`}
        description={`${formatDate(report.cohort.startDate)} – ${formatDate(report.cohort.endDate)}`}
        back={{ href: backHref, label: "Back" }}
        actions={
          canExport ? (
            <Button variant="outline" asChild>
              <a href={`/api/v1/reports/cohorts/${cohortId}`} download>
                <Download /> Export CSV
              </a>
            </Button>
          ) : null
        }
      />
      <StatGrid className="mb-6">
        <Stat label="Interns" value={report.summary.internCount} />
        <Stat label="Avg. completion" value={formatPercent(report.summary.averageCompletion, 1)} />
        <Stat label="Avg. quiz score" value={formatPercent(report.summary.averageQuiz, 1)} />
        <Stat label="Avg. assignment score" value={formatPercent(report.summary.averageAssignment, 1)} />
      </StatGrid>
      {report.rows.length === 0 ? (
        <EmptyState title="No interns in this cohort" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Intern</TableHead>
              <TableHead className="w-44">Completion</TableHead>
              <TableHead className="text-right">Quiz avg.</TableHead>
              <TableHead className="text-right">Assignment avg.</TableHead>
              <TableHead className="text-right">Submitted</TableHead>
              <TableHead className="text-right">Accepted</TableHead>
              <TableHead className="text-right">Awaiting review</TableHead>
              <TableHead>Last sign-in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.rows.map((r) => (
              <TableRow key={r.internId}>
                <TableCell>
                  <Link href={internHref(r.internId)} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Progress value={r.completion} label={`${r.name} completion`} />
                    <span className="w-10 text-right text-xs tabular-nums">{formatPercent(r.completion)}</span>
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(r.quizAverage, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(r.assignmentAverage, 1)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.assignmentsSubmitted}/{r.assignmentsPublished}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.assignmentsAccepted}</TableCell>
                <TableCell className="text-right tabular-nums">{r.awaitingReview}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDateTime(r.lastLoginAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
