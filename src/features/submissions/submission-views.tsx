import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { Actor } from "@/server/authorization/actor";
import { getSubmission, listSubmissions } from "@/server/services/submission-service";
import { cohortWhereForActor } from "@/server/authorization/scope";
import { prisma } from "@/lib/database/prisma";
import { loadOr404 } from "@/lib/auth/page-guard";
import { submissionListQuerySchema } from "@/lib/validation/schemas";
import { pageParams } from "@/lib/utils/search-params";
import { formatBytes, formatDateTime, formatDays } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PlainText } from "@/components/shared/plain-text";
import { Pager } from "@/components/shared/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DownloadButton } from "@/features/materials/download-button";
import { EvaluationPanel } from "@/features/evaluations/evaluation-panel";

/** Filterable submission list for staff. `scope=review` shows only work the actor may evaluate. */
export async function SubmissionListPage({
  actor,
  basePath,
  title,
  description,
  scope,
  searchParams,
}: {
  actor: Actor;
  basePath: string;
  title: string;
  description: string;
  scope: "review" | "all";
  searchParams: Record<string, string | undefined>;
}) {
  const parsed = submissionListQuerySchema.safeParse({ ...searchParams, scope });
  const query = parsed.success ? parsed.data : submissionListQuerySchema.parse({ scope });
  const queue = scope === "review";
  const now = new Date();
  const [subs, cohorts] = await Promise.all([
    listSubmissions(actor, { ...query, waiting: queue }, pageParams(searchParams)),
    prisma.cohort.findMany({ where: await cohortWhereForActor(actor), select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title={title} description={description} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        {query.assignmentId && <input type="hidden" name="assignmentId" value={query.assignmentId} />}
        {query.internId && <input type="hidden" name="internId" value={query.internId} />}
        <NativeSelect name="status" defaultValue={query.status ?? ""} className="w-48" aria-label="Filter by status">
          <option value="">{queue ? "Waiting for review" : "Any status"}</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under review</option>
          <option value="REVISION_REQUESTED">Revision requested</option>
          <option value="ACCEPTED">Accepted</option>
        </NativeSelect>
        <NativeSelect name="cohortId" defaultValue={query.cohortId ?? ""} className="w-64" aria-label="Filter by cohort">
          <option value="">All cohorts</option>
          {cohorts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filter
        </Button>
        {(query.assignmentId || query.internId || query.status || query.cohortId) && (
          <Button variant="ghost" asChild>
            <Link href={basePath}>Clear filters</Link>
          </Button>
        )}
      </form>
      {subs.items.length === 0 ? (
        <EmptyState
          title={queue && !query.status && !query.cohortId ? "No submissions wait for you" : "No submissions match"}
          description={queue && !query.status && !query.cohortId ? "New submissions from your interns appear here. Select a status to see finished work." : "Change the status or the cohort."}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Intern</TableHead>
              <TableHead>Assignment</TableHead>
              <TableHead>Cohort</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Submitted</TableHead>
              <TableHead className="text-right">Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subs.items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link href={`${basePath}/${s.id}`} className="font-medium hover:underline">
                    {s.intern.name}
                  </Link>
                  {s.version > 1 && <span className="ml-1 text-xs text-muted-foreground">v{s.version}</span>}
                </TableCell>
                <TableCell className="text-sm">{s.assignment.title}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{s.assignment.cohort.name}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-1">
                    <StatusBadge status={s.status} />
                    {s.isLate && <Badge variant="warning">Late</Badge>}
                  </span>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {s.status === "SUBMITTED" || s.status === "UNDER_REVIEW" ? `Waiting ${formatDays(s.submittedAt, now)}` : formatDateTime(s.submittedAt)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{s.evaluation?.score != null ? `${s.evaluation.score}/${s.assignment.maxMarks}` : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager nextCursor={subs.nextCursor} searchParams={searchParams} basePath={basePath} />
    </>
  );
}

/** Submission review page: content, files, history, and the evaluation form when allowed. */
export async function SubmissionReviewPage({ actor, backHref, backLabel = "Submissions", submissionId }: { actor: Actor; backHref: string; backLabel?: string; submissionId: string }) {
  const s = await loadOr404(() => getSubmission(actor, submissionId));
  // After a save the reviewer goes straight to the next waiting submission.
  const canEvaluate = !s.evaluation && s.permissions.canEvaluate;
  const next = canEvaluate ? (await listSubmissions(actor, { scope: "review", waiting: true }, { limit: 2 })).items.find((x) => x.id !== s.id) : undefined;
  return (
    <>
      <PageHeader
        title={`${s.intern.name}: ${s.assignment.title}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status} /> Version {s.version} · submitted {formatDateTime(s.submittedAt)}
            {s.isLate && <Badge variant="warning">Late (deadline {formatDateTime(s.assignment.dueAt)})</Badge>}
          </span>
        }
        back={{ href: backHref, label: backLabel }}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Submitted work</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {s.textResponse && <PlainText text={s.textResponse} className="rounded-md bg-muted/40 p-3" />}
              {s.url && (
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                  <ExternalLink className="size-4" /> {s.url}
                </a>
              )}
              {s.files.length > 0 && (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {s.files.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span>
                        {f.fileName} <span className="text-xs text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
                      </span>
                      <DownloadButton path={`/api/v1/submissions/${s.id}/files/${f.id}/download-url`} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Section title="Assignment instructions">
            <PlainText text={s.assignment.instructions} className="text-muted-foreground" />
          </Section>
          <Section title="Version history">
            <ol className="space-y-3">
              {s.history.map((h) => (
                <li key={h.id} className="rounded-md border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">Version {h.version}</span>
                    <StatusBadge status={h.status} />
                    {h.isLate && <Badge variant="warning">Late</Badge>}
                    <span className="text-muted-foreground">{formatDateTime(h.submittedAt)}</span>
                    {h.id !== s.id && (
                      <Link href={`${backHref}/${h.id}`} className="text-primary hover:underline">
                        Open
                      </Link>
                    )}
                  </div>
                  {h.evaluation && (
                    <div className="mt-2 text-muted-foreground">
                      {h.evaluation.evaluator.name}: {h.evaluation.score != null ? `${h.evaluation.score}/${s.assignment.maxMarks} · ` : ""}
                      <PlainText text={h.evaluation.feedback} className="inline" />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Section>
        </div>
        <div className="space-y-4">
          {s.evaluation ? (
            <Card>
              <CardHeader>
                <CardTitle>Evaluation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  <StatusBadge status={s.evaluation.decision} /> by {s.evaluation.evaluator.name} on {formatDateTime(s.evaluation.evaluatedAt)}
                </p>
                {s.evaluation.score != null && (
                  <p className="text-2xl font-semibold tabular-nums">
                    {s.evaluation.score}
                    <span className="text-base text-muted-foreground">/{s.assignment.maxMarks}</span>
                  </p>
                )}
                <PlainText text={s.evaluation.feedback} />
              </CardContent>
            </Card>
          ) : s.permissions.canEvaluate ? (
            <EvaluationPanel submissionId={s.id} maxMarks={s.assignment.maxMarks} status={s.status} nextHref={next ? `${backHref}/${next.id}` : undefined} />
          ) : (
            <Card>
              <CardContent className="pt-5 text-sm text-muted-foreground">
                {s.isLatest ? "Not evaluated yet. You do not review this assignment." : "This is an older version. Open the latest version to evaluate."}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="space-y-1 pt-5 text-sm">
              <p>
                <span className="text-muted-foreground">Cohort:</span> {s.assignment.cohort.name}
              </p>
              <p>
                <span className="text-muted-foreground">Program:</span> {s.assignment.module.program.title} / {s.assignment.module.title}
              </p>
              <p>
                <span className="text-muted-foreground">Deadline:</span> {formatDateTime(s.assignment.dueAt)}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
