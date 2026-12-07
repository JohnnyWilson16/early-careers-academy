import Link from "next/link";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { getCohort } from "@/server/services/cohort-service";
import { formatDate } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { PlainText } from "@/components/shared/plain-text";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { AddMembersDialog } from "./add-members-dialog";
import { AssignProgramForm } from "./assign-program-form";
import { CohortFormDialog } from "./cohort-form-dialog";

type Cohort = Awaited<ReturnType<typeof getCohort>>;

async function candidatesFor(actor: Actor, cohort: Cohort, role: "INTERN" | "TRAINER" | "MENTOR") {
  const existing = cohort.members.filter((m) => m.role === role).map((m) => m.id);
  return prisma.user.findMany({
    where: { organizationId: actor.organizationId, status: { not: "DEACTIVATED" }, roles: { some: { role: { key: role } } }, id: { notIn: existing } },
    select: { id: true, name: true, email: true, status: true },
    orderBy: { name: "asc" },
    take: 500,
  });
}

/** Cohort page. Admins manage members and programs; trainers and mentors get a read-only view. */
export async function CohortDetail({ actor, cohort, basePath, canManage }: { actor: Actor; cohort: Cohort; basePath: string; canManage: boolean }) {
  const roles = ["INTERN", "TRAINER", "MENTOR"] as const;
  const candidates = canManage ? await Promise.all(roles.map((r) => candidatesFor(actor, cohort, r))) : null;
  const assignedIds = cohort.programs.map((p) => p.id);
  const programOptions = canManage
    ? await prisma.program.findMany({
        where: { organizationId: actor.organizationId, id: { notIn: assignedIds }, status: { not: "ARCHIVED" } },
        select: { id: true, title: true, status: true },
        orderBy: { title: "asc" },
      })
    : [];
  const userHref = (id: string, role: string) => (canManage ? `/admin/users/${id}` : role === "INTERN" ? `${basePath.replace(/\/cohorts$/, "")}/interns/${id}` : null);

  return (
    <>
      <PageHeader
        title={cohort.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {formatDate(cohort.startDate)} – {formatDate(cohort.endDate)} <StatusBadge status={cohort.status} />
          </span>
        }
        back={{ href: basePath, label: "Cohorts" }}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`${basePath.replace(/\/cohorts$/, "")}/analytics/cohorts/${cohort.id}`}>Cohort report</Link>
            </Button>
            {canManage && (
              <CohortFormDialog
                cohort={{
                  id: cohort.id,
                  name: cohort.name,
                  description: cohort.description,
                  status: cohort.status,
                  startDate: cohort.startDate.toISOString().slice(0, 10),
                  endDate: cohort.endDate.toISOString().slice(0, 10),
                }}
              />
            )}
          </>
        }
      />
      {cohort.description && <PlainText text={cohort.description} className="mb-6 text-muted-foreground" />}

      {roles.map((role, i) => {
        const members = cohort.members.filter((m) => m.role === role);
        const title = { INTERN: "Interns", TRAINER: "Trainers", MENTOR: "Mentors" }[role];
        return (
          <Section key={role} title={`${title} (${members.length})`} actions={canManage && candidates ? <AddMembersDialog cohortId={cohort.id} role={role} candidates={candidates[i]!} /> : null}>
            {members.length === 0 ? (
              <EmptyState title={`No ${title.toLowerCase()} yet`} />
            ) : (
              <Table label={title}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Added</TableHead>
                    {canManage && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => {
                    const href = userHref(m.id, role);
                    return (
                      <TableRow key={m.id}>
                        <TableCell>
                          {href ? (
                            <Link href={href} className="font-medium hover:underline">
                              {m.name}
                            </Link>
                          ) : (
                            <span className="font-medium">{m.name}</span>
                          )}
                          <div className="text-xs text-muted-foreground">{m.email}</div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={m.status} />
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(m.joinedAt)}</TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <ActionButton
                              variant="ghost"
                              size="sm"
                              method="DELETE"
                              path={`/api/v1/cohorts/${cohort.id}/members/${m.id}?role=${role}`}
                              confirm={`Remove ${m.name} from ${cohort.name}?`}
                              success="Member removed"
                            >
                              Remove
                            </ActionButton>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Section>
        );
      })}

      <Section title="Training programs" description="Interns see only programs assigned to their cohort.">
        {cohort.programs.length === 0 ? (
          <EmptyState title="No programs assigned" />
        ) : (
          <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
            {cohort.programs.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{p.title}</span>
                  <StatusBadge status={p.status} />
                </div>
                {canManage && (
                  <ActionButton
                    variant="ghost"
                    size="sm"
                    method="DELETE"
                    path={`/api/v1/cohorts/${cohort.id}/programs/${p.id}`}
                    confirm={`Unassign ${p.title}? Interns lose access to it.`}
                    success="Program unassigned"
                  >
                    Unassign
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
        {canManage && (
          <div className="mt-3">
            <AssignProgramForm cohortId={cohort.id} programs={programOptions} />
          </div>
        )}
      </Section>
    </>
  );
}
