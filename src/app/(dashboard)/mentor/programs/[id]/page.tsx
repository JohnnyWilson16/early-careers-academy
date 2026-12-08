import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getProgramForStaff } from "@/server/services/program-service";
import { plural } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PlainText } from "@/components/shared/plain-text";
import { MaterialItem } from "@/features/learning/material-item";

export const metadata = { title: "Program" };

export default async function ProgramPage({ params }: PageProps<"/mentor/programs/[id]">) {
  const actor = await requirePageActor("MENTOR");
  const { id } = await params;
  const program = await loadOr404(() => getProgramForStaff(actor, id));
  return (
    <>
      <PageHeader title={program.title} description={`Read only. ${plural(program.modules.length, "published module")}.`} back={{ href: "/mentor/programs", label: "Programs" }} />
      <PlainText text={program.description} className="mb-6 max-w-3xl text-muted-foreground" />
      {program.modules.length === 0 && <EmptyState title="No published modules" description="The trainer has not published a module in this program yet." />}
      {program.modules.map((m, i) => (
        <Section key={m.id} title={`Module ${i + 1}: ${m.title}`} description={m.description ?? undefined}>
          {m.materials.length === 0 ? (
            <p className="text-sm text-muted-foreground">No published materials.</p>
          ) : (
            <ul className="space-y-3">
              {m.materials.map((mat) => (
                <MaterialItem key={mat.id} material={{ ...mat, completedAt: null }} readOnly />
              ))}
            </ul>
          )}
        </Section>
      ))}
    </>
  );
}
