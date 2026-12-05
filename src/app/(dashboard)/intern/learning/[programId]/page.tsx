import Link from "next/link";
import { loadOr404, requirePageActor } from "@/lib/auth/page-guard";
import { getInternProgram } from "@/server/services/program-service";
import { getMyProgress } from "@/server/services/progress-service";
import { formatDateTime, formatPercent } from "@/lib/utils/format";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PlainText } from "@/components/shared/plain-text";
import { EmptyState } from "@/components/shared/empty-state";
import { Progress } from "@/components/ui/progress";

export const metadata = { title: "Program" };

export default async function ProgramPage({ params }: PageProps<"/intern/learning/[programId]">) {
  const actor = await requirePageActor("INTERN");
  const { programId } = await params;
  const { program, modules, upcoming } = await loadOr404(() => getInternProgram(actor, programId));
  const progress = (await getMyProgress(actor)).programs.find((p) => p.id === programId);
  return (
    <>
      <PageHeader title={program.title} back={{ href: "/intern/learning", label: "My learning" }} description={progress ? `${formatPercent(progress.completion)} complete` : undefined} />
      {progress && <Progress value={progress.completion} label="Program completion" className="mb-6" />}
      <PlainText text={program.description} className="mb-6 max-w-3xl text-muted-foreground" />
      <Section title="Modules">
        {modules.length === 0 ? (
          <EmptyState title="No modules available yet" />
        ) : (
          <ol className="space-y-3">
            {modules.map((m, i) => {
              const mp = progress?.modules.find((x) => x.id === m.id);
              return (
                <li key={m.id}>
                  <Link href={`/intern/modules/${m.id}`} className="block rounded-lg border border-border p-4 transition-colors hover:bg-muted/40">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Module {i + 1}</p>
                        <p className="font-medium">{m.title}</p>
                      </div>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {mp && mp.completion !== null ? `${mp.completedItems}/${mp.totalItems} done` : "No items"}
                      </span>
                    </div>
                    {mp && mp.completion !== null && <Progress value={mp.completion} label={`${m.title} completion`} className="mt-3" />}
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
        {upcoming.length > 0 && (
          <div className="mt-4 text-sm text-muted-foreground">
            Coming later: {upcoming.map((u) => `${u.title} (from ${formatDateTime(u.availableFrom)})`).join(", ")}
          </div>
        )}
      </Section>
    </>
  );
}
