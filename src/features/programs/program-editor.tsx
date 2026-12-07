import Link from "next/link";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import { env } from "@/lib/config/env";
import type { getProgramForManage } from "@/server/services/program-service";
import { formatDateTime, formatBytes, humanize, plural } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { PlainText } from "@/components/shared/plain-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AddMaterialDialog } from "@/features/materials/add-material-dialog";
import { DownloadButton } from "@/features/materials/download-button";
import { AddModuleForm, ProgramFormDialog } from "./program-dialogs";

type Program = Awaited<ReturnType<typeof getProgramForManage>>;

/** Program → modules → materials editor, plus links to the module's quizzes and assignments. */
export function ProgramEditor({ program, basePath }: { program: Program; basePath: string }) {
  const maxUploadMb = env().MAX_UPLOAD_MB;
  const published = program.status === "PUBLISHED";
  return (
    <>
      <PageHeader
        title={program.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={program.status} /> Created by {program.createdBy.name}
            {program.cohorts.length > 0 && <> Assigned to {program.cohorts.map((c) => c.cohort.name).join(", ")}</>}
          </span>
        }
        back={{ href: `${basePath}/programs`, label: "Training programs" }}
        actions={
          <>
            <ProgramFormDialog basePath={basePath} program={{ id: program.id, title: program.title, description: program.description }} />
            {published ? (
              <ActionButton
                variant="outline"
                path={`/api/v1/programs/${program.id}`}
                method="PATCH"
                body={{ status: "DRAFT" }}
                confirm="Unpublish this program? Interns lose access until you publish it again."
                success="Program unpublished"
              >
                Unpublish
              </ActionButton>
            ) : (
              <ActionButton path={`/api/v1/programs/${program.id}`} method="PATCH" body={{ status: "PUBLISHED" }} success="Program published. Assigned interns were notified.">
                Publish program
              </ActionButton>
            )}
          </>
        }
      />
      {program.description && <PlainText text={program.description} className="mb-6 max-w-3xl text-muted-foreground" />}
      {program.cohorts.length === 0 && (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          This program is not assigned to a cohort yet. An administrator assigns programs from the cohort page.
        </p>
      )}

      <Section title={`Modules (${program.modules.length})`}>
        {program.modules.length === 0 && <EmptyState title="No modules yet" description="Add the first module below." />}
        <ol className="space-y-4">
          {program.modules.map((m, i) => (
            <li key={m.id}>
              <Card>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Module {i + 1}</p>
                    <h3 className="font-semibold">{m.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <StatusBadge status={m.isPublished ? "PUBLISHED" : "DRAFT"} />
                      {m.availableFrom && <span>Available from {formatDateTime(m.availableFrom)}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <ActionButton variant="ghost" size="icon" aria-label="Move module up" disabled={i === 0} path={`/api/v1/modules/${m.id}`} method="PATCH" body={{ position: i - 1 }} success="Module moved">
                      <ArrowUp />
                    </ActionButton>
                    <ActionButton
                      variant="ghost"
                      size="icon"
                      aria-label="Move module down"
                      disabled={i === program.modules.length - 1}
                      path={`/api/v1/modules/${m.id}`}
                      method="PATCH"
                      body={{ position: i + 1 }}
                      success="Module moved"
                    >
                      <ArrowDown />
                    </ActionButton>
                    <ActionButton variant="outline" size="sm" path={`/api/v1/modules/${m.id}`} method="PATCH" body={{ isPublished: !m.isPublished }} success={m.isPublished ? "Module hidden" : "Module published"}>
                      {m.isPublished ? "Hide module" : "Publish module"}
                    </ActionButton>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h4 className="text-sm font-medium">Materials</h4>
                      <AddMaterialDialog moduleId={m.id} maxUploadMb={maxUploadMb} />
                    </div>
                    {m.materials.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No materials yet.</p>
                    ) : (
                      <ul className="divide-y divide-border rounded-md border border-border">
                        {m.materials.map((mat) => (
                          <li key={mat.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div className="min-w-0">
                              <span className="text-sm font-medium">{mat.title}</span>{" "}
                              <Badge variant="neutral">{humanize(mat.type)}</Badge>{" "}
                              {mat.uploadStatus === "PENDING" ? <StatusBadge status="PENDING" /> : <StatusBadge status={mat.isPublished ? "PUBLISHED" : "DRAFT"} />}
                              {mat.fileName && (
                                <span className="ml-1 text-xs text-muted-foreground">
                                  {mat.fileName}, {formatBytes(mat.sizeBytes)}
                                </span>
                              )}
                            </div>
                            <div className="flex gap-1">
                              {mat.storageKey && mat.uploadStatus === "READY" && <DownloadButton path={`/api/v1/materials/${mat.id}/download-url`} />}
                              {mat.url && (
                                <Button variant="outline" size="sm" asChild>
                                  <a href={mat.url} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink /> Open
                                  </a>
                                </Button>
                              )}
                              {mat.uploadStatus !== "PENDING" && (
                                <ActionButton variant="ghost" size="sm" path={`/api/v1/materials/${mat.id}`} method="PATCH" body={{ isPublished: !mat.isPublished }} success={mat.isPublished ? "Material hidden" : "Material published"}>
                                  {mat.isPublished ? "Hide" : "Publish"}
                                </ActionButton>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-medium">Quizzes</h4>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`${basePath}/quizzes/new?moduleId=${m.id}`}>New quiz</Link>
                        </Button>
                      </div>
                      {m.quizzes.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No quizzes.</p>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {m.quizzes.map((q) => (
                            <li key={q.id} className="flex items-center justify-between gap-2">
                              <Link href={`${basePath}/quizzes/${q.id}`} className="hover:underline">
                                {q.title}
                              </Link>
                              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                {plural(q._count.questions, "question")} <StatusBadge status={q.status} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-medium">Assignments</h4>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`${basePath}/assignments/new?moduleId=${m.id}`}>New assignment</Link>
                        </Button>
                      </div>
                      {m.assignments.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No assignments.</p>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {m.assignments.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2">
                              <Link href={`${basePath}/assignments/${a.id}`} className="hover:underline">
                                {a.title}
                              </Link>
                              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                {a.cohort.name} <StatusBadge status={a.status} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
        <div className="mt-4">
          <AddModuleForm programId={program.id} />
        </div>
      </Section>
    </>
  );
}
