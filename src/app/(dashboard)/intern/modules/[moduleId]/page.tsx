import Link from "next/link";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { loadModuleForIntern } from "@/server/authorization/scope";
import { listModuleMaterials } from "@/server/services/material-service";
import { listInternQuizzes } from "@/server/services/quiz-service";
import { listAssignments } from "@/server/services/assignment-service";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PlainText } from "@/components/shared/plain-text";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { MaterialItem, type InternMaterial } from "@/features/learning/material-item";

export const metadata = { title: "Module" };

export default async function ModulePage({ params }: PageProps<"/intern/modules/[moduleId]">) {
  const actor = await requirePageActor("INTERN");
  const { moduleId } = await params;
  const mod = await loadOr404(() => loadModuleForIntern(actor, moduleId));
  const [materials, quizzes, assignments] = await Promise.all([
    listModuleMaterials(actor, moduleId) as Promise<InternMaterial[]>,
    listInternQuizzes(actor, { limit: 50 }, moduleId),
    listAssignments(actor, { limit: 50 }, { moduleId }),
  ]);
  return (
    <>
      <PageHeader title={mod.title} back={{ href: `/intern/learning/${mod.programId}`, label: mod.program.title }} />
      <PlainText text={mod.description} className="mb-6 max-w-3xl text-muted-foreground" />
      <Section title="Learning materials">
        {materials.length === 0 ? (
          <EmptyState title="No materials published yet" />
        ) : (
          <ul className="space-y-3">
            {materials.map((m) => (
              <MaterialItem key={m.id} material={m} />
            ))}
          </ul>
        )}
      </Section>
      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Quizzes">
          {quizzes.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No quizzes in this module.</p>
          ) : (
            <ul className="space-y-2">
              {quizzes.items.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <Link href={`/intern/quizzes/${q.id}`} className="font-medium hover:underline">
                    {q.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">{q.attempts.some((a) => a.status !== "IN_PROGRESS") ? "Attempted" : "Not attempted"}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Assignments">
          {assignments.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assignments in this module.</p>
          ) : (
            <ul className="space-y-2">
              {assignments.items.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <div>
                    <Link href={`/intern/assignments/${a.id}`} className="font-medium hover:underline">
                      {a.title}
                    </Link>
                    <div className="text-xs text-muted-foreground">Due {formatDateTime(a.dueAt)}</div>
                  </div>
                  <StatusBadge status={"latestSubmission" in a && a.latestSubmission ? a.latestSubmission.status : "NOT_SUBMITTED"} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
