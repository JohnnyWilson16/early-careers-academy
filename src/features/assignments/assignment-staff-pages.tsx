import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { isAdmin } from "@/server/authorization/guards";
import { cohortIdsForUser, loadModuleForManage } from "@/server/authorization/scope";
import { getAssignment, loadAssignmentForManage, type listAssignments, type ReferenceFile } from "@/server/services/assignment-service";
import { loadOr404 } from "@/lib/auth/page-guard";
import { formatBytes, formatDateTime } from "@/lib/utils/format";
import { PlainText } from "@/components/shared/plain-text";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { Stat, StatGrid } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DownloadButton } from "@/features/materials/download-button";
import { AssignmentForm, type CohortOption } from "./assignment-form";
import { ReferenceFileUpload } from "./reference-file-upload";

async function cohortOptions(actor: Actor, programId: string): Promise<CohortOption[]> {
  const trained = isAdmin(actor) ? null : await cohortIdsForUser(actor.userId, ["TRAINER"]);
  const cohorts = await prisma.cohort.findMany({
    where: { organizationId: actor.organizationId, programs: { some: { programId } }, ...(trained ? { id: { in: trained } } : {}) },
    select: {
      id: true,
      name: true,
      members: { where: { role: { in: ["MENTOR", "TRAINER"] }, user: { status: "ACTIVE" } }, select: { role: true, user: { select: { id: true, name: true } } } },
    },
    orderBy: { name: "asc" },
  });
  return cohorts.map((c) => ({ id: c.id, name: c.name, evaluators: c.members.map((m) => ({ id: m.user.id, name: m.user.name, role: m.role })) }));
}

export function StaffAssignmentTable({ assignments, basePath }: { assignments: Awaited<ReturnType<typeof listAssignments>>["items"]; basePath: string }) {
  if (assignments.length === 0) return <EmptyState title="No assignments yet" description="Open a program and use “New assignment” on a module." />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Assignment</TableHead>
          <TableHead>Cohort</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Deadline</TableHead>
          <TableHead className="text-right">Submissions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {assignments.map((a) => (
          <TableRow key={a.id}>
            <TableCell>
              <Link href={`${basePath}/assignments/${a.id}`} className="font-medium hover:underline">
                {a.title}
              </Link>
              <div className="text-xs text-muted-foreground">{"module" in a ? `${a.module.program.title} / ${a.module.title}` : null}</div>
            </TableCell>
            <TableCell className="text-sm">{"cohort" in a ? (a.cohort as { name: string }).name : "—"}</TableCell>
            <TableCell>
              <StatusBadge status={a.status} />
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">{formatDateTime(a.dueAt)}</TableCell>
            <TableCell className="text-right tabular-nums">{"_count" in a ? (a._count as { submissions: number }).submissions : "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export async function NewAssignmentPage({ actor, basePath, moduleId }: { actor: Actor; basePath: string; moduleId?: string }) {
  if (!moduleId) notFound();
  const mod = await loadOr404(() => loadModuleForManage(actor, moduleId));
  const cohorts = await cohortOptions(actor, mod.programId);
  return (
    <>
      <PageHeader title="New assignment" description={`${mod.program.title} / ${mod.title}`} back={{ href: `${basePath}/programs/${mod.programId}`, label: "Program" }} />
      <AssignmentForm basePath={basePath} moduleId={moduleId} cohorts={cohorts} />
    </>
  );
}

export async function AssignmentDetailPage({ actor, basePath, assignmentId, reviewPath }: { actor: Actor; basePath: string; assignmentId: string; reviewPath: string }) {
  const a = await loadOr404(() => getAssignment(actor, assignmentId));
  if (!("internCount" in a)) notFound();
  const canManage = actor.permissions.has("assignments:manage") && (await loadAssignmentForManage(actor, assignmentId).then(() => true, () => false));
  const full = await prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId }, select: { referenceFiles: true, moduleId: true, module: { select: { programId: true } } } });
  const files = full.referenceFiles as unknown as ReferenceFile[];
  const cohorts = canManage ? await cohortOptions(actor, full.module.programId) : [];
  const marksLocked = (await prisma.submissionEvaluation.count({ where: { submission: { assignmentId } } })) > 0;
  const counts = a.statusCounts as Record<string, number>;
  const submitted = Object.values(counts).reduce((s, n) => s + n, 0);
  return (
    <>
      <PageHeader
        title={a.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={a.status} /> {a.cohort.name}. Due {formatDateTime(a.dueAt)}. {a.maxMarks} marks.
            {a.evaluator ? ` ${a.evaluator.name} reviews.` : " Any cohort mentor reviews."}
          </span>
        }
        back={{ href: `${basePath}/programs/${full.module.programId}`, label: "Program" }}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`${reviewPath}?assignmentId=${a.id}`}>View submissions</Link>
            </Button>
            {canManage && a.status !== "PUBLISHED" && (
              <ActionButton path={`/api/v1/assignments/${a.id}`} method="PATCH" body={{ status: "PUBLISHED" }} success="Assignment published. Interns were notified.">
                Publish assignment
              </ActionButton>
            )}
            {canManage && a.status === "PUBLISHED" && (
              <ActionButton variant="outline" path={`/api/v1/assignments/${a.id}`} method="PATCH" body={{ status: "DRAFT" }} confirm="Unpublish? Interns can no longer see or submit it." success="Assignment unpublished">
                Unpublish
              </ActionButton>
            )}
          </>
        }
      />
      <StatGrid className="mb-8">
        <Stat label="Interns in cohort" value={a.internCount} />
        <Stat label="Not submitted" value={Math.max(0, a.internCount - submitted)} />
        <Stat label="Awaiting review" value={(counts.SUBMITTED ?? 0) + (counts.UNDER_REVIEW ?? 0)} />
        <Stat label="Accepted" value={counts.ACCEPTED ?? 0} hint={`${counts.REVISION_REQUESTED ?? 0} sent back for revision`} />
      </StatGrid>
      <Section title="Reference files">
        {files.length === 0 ? (
          <p className="mb-3 text-sm text-muted-foreground">No reference files.</p>
        ) : (
          <ul className="mb-3 divide-y divide-border rounded-md border border-border">
            {files.map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  {f.fileName} <span className="text-xs text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
                </span>
                <DownloadButton path={`/api/v1/assignments/${a.id}/reference-files?key=${encodeURIComponent(f.key)}`} />
              </li>
            ))}
          </ul>
        )}
        {canManage && <ReferenceFileUpload assignmentId={a.id} />}
      </Section>
      {canManage ? (
        <Section title="Details">
          <AssignmentForm
            basePath={basePath}
            cohorts={cohorts.length ? cohorts : [{ id: a.cohortId, name: a.cohort.name, evaluators: [] }]}
            marksLocked={marksLocked}
            assignment={{ ...a, evaluatorId: a.evaluatorId }}
          />
        </Section>
      ) : (
        <Section title="Instructions">
          <PlainText text={a.instructions} voice />
        </Section>
      )}
    </>
  );
}
