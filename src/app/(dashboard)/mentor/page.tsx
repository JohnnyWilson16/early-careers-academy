import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getMentorAnalytics } from "@/server/services/analytics-service";
import { formatPercent } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat, StatGrid } from "@/components/shared/stat";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Mentor overview" };

export default async function MentorDashboard() {
  const actor = await requirePageActor("MENTOR");
  const d = await getMentorAnalytics(actor);
  const support = d.interns.filter((i) => i.needsSupport);
  return (
    <>
      <PageHeader
        title="Overview"
        description="Your interns and review work."
        actions={
          <Button asChild>
            <Link href="/mentor/reviews">Open review queue</Link>
          </Button>
        }
      />
      <StatGrid className="mb-8">
        <Stat label="Assigned interns" value={d.totals.interns} />
        <Stat label="Pending reviews" value={d.totals.pendingReviews} />
        <Stat label="Revision requests open" value={d.totals.revisionRequests} hint="Waiting for interns" />
        <Stat label="Evaluated this week" value={d.totals.evaluatedThisWeek} />
      </StatGrid>
      <Section title="Interns who may need support" description="Completion below 50% or quiz average below 50%.">
        {support.length === 0 ? (
          <EmptyState title="No interns flagged" description="Everyone is above the support thresholds." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Intern</TableHead>
                <TableHead>Cohort</TableHead>
                <TableHead className="text-right">Completion</TableHead>
                <TableHead className="text-right">Quiz avg.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {support.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <Link href={`/mentor/interns/${i.id}`} className="font-medium hover:underline">
                      {i.name}
                    </Link>{" "}
                    <Badge variant="warning">Needs support</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{i.cohort.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(i.completion)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(i.quizAverage, 1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
