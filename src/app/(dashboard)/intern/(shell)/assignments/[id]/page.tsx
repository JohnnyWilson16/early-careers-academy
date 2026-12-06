import { notFound } from "next/navigation";
import { env } from "@/lib/config/env";
import { prisma } from "@/lib/database/prisma";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getAssignment, type ReferenceFile } from "@/server/services/assignment-service";
import { formatBytes, formatDateTime } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PlainText } from "@/components/shared/plain-text";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DownloadButton } from "@/features/materials/download-button";
import { SubmissionForm } from "@/features/submissions/submission-form";

export const metadata = { title: "Assignment" };

export default async function Page({ params }: PageProps<"/intern/assignments/[id]">) {
  const actor = await requirePageActor("INTERN");
  const { id } = await params;
  const a = await loadOr404(() => getAssignment(actor, id));
  if (!("submissions" in a)) notFound();
  const refs = (await prisma.assignment.findUniqueOrThrow({ where: { id }, select: { referenceFiles: true } })).referenceFiles as unknown as ReferenceFile[];
  const latest = a.submissions[0] ?? null;
  const formats = [a.allowText && "text", a.allowUrl && "link", a.allowFile && "files"].filter(Boolean).join(", ");
  return (
    <>
      <PageHeader
        title={a.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {a.module.program.title} / {a.module.title} · due {formatDateTime(a.dueAt)} · {a.maxMarks} marks · submit as {formats}
            {a.pastDue && <Badge variant="warning">Deadline passed</Badge>}
          </span>
        }
        back={{ href: "/intern/assignments", label: "Assignments" }}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Section title="Instructions">
            <PlainText text={a.instructions} />
          </Section>
          {refs.length > 0 && (
            <Section title="Reference files">
              <ul className="divide-y divide-border rounded-md border border-border">
                {refs.map((f) => (
                  <li key={f.key} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      {f.fileName} <span className="text-xs text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
                    </span>
                    <DownloadButton path={`/api/v1/assignments/${a.id}/reference-files?key=${encodeURIComponent(f.key)}`} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {latest?.evaluation && (
            <Section title={`Feedback from ${latest.evaluation.evaluator.name}`}>
              <figure className="rounded-lg border border-border p-5">
                <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <StatusBadge status={latest.status} /> {formatDateTime(latest.evaluation.evaluatedAt)}
                  </span>
                  {latest.evaluation.score != null && (
                    <span className="text-2xl font-semibold tabular-nums">
                      {latest.evaluation.score}/{a.maxMarks}
                    </span>
                  )}
                </figcaption>
                <blockquote>
                  <PlainText text={latest.evaluation.feedback} className="max-w-prose text-base!" />
                </blockquote>
              </figure>
            </Section>
          )}
          <Section title={latest?.status === "REVISION_REQUESTED" ? "Submit a revision" : latest ? "Status" : "Your submission"}>
            {a.canSubmit ? (
              <SubmissionForm
                assignmentId={a.id}
                allowText={a.allowText}
                allowUrl={a.allowUrl}
                allowFile={a.allowFile}
                maxUploadMb={env().MAX_UPLOAD_MB}
                isResubmission={latest?.status === "REVISION_REQUESTED"}
                late={a.pastDue}
              />
            ) : latest ? (
              <Alert>
                {latest.status === "ACCEPTED" ? "Your submission was accepted." : latest.status === "REVISION_REQUESTED" ? "The deadline has passed and late submissions are not allowed." : "Submitted. Your mentor will review it."}
              </Alert>
            ) : (
              <Alert variant="warning">The deadline has passed and late submissions are not allowed.</Alert>
            )}
          </Section>
        </div>
        <div>
          <Card>
            <CardHeader>
              <CardTitle>Submission history</CardTitle>
            </CardHeader>
            <CardContent>
              {a.submissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Not submitted yet.</p>
              ) : (
                <ol className="space-y-4">
                  {a.submissions.map((s) => (
                    <li key={s.id} className="space-y-2 border-b border-border pb-4 text-sm last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Version {s.version}</span>
                        <StatusBadge status={s.status} />
                        {s.isLate && <Badge variant="warning">Late</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">Submitted {formatDateTime(s.submittedAt)}</p>
                      {s.textResponse && <PlainText text={s.textResponse} className="rounded bg-muted/40 p-2" />}
                      {s.url && (
                        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-primary hover:underline">
                          {s.url}
                        </a>
                      )}
                      {s.files.length > 0 && <p className="text-xs text-muted-foreground">{s.files.map((f) => f.fileName).join(", ")}</p>}
                      {s.evaluation && s.id !== latest?.id && (
                        <div className="rounded-md bg-muted/50 p-3">
                          <p className="text-xs text-muted-foreground">
                            Feedback from {s.evaluation.evaluator.name} · {formatDateTime(s.evaluation.evaluatedAt)}
                          </p>
                          {s.evaluation.score != null && (
                            <p className="font-semibold tabular-nums">
                              {s.evaluation.score}/{a.maxMarks}
                            </p>
                          )}
                          <PlainText text={s.evaluation.feedback} />
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
