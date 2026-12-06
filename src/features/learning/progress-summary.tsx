import Link from "next/link";
import type { InternProgress } from "@/server/services/progress-service";
import { formatPercent } from "@/lib/utils/format";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";

/** Program and module completion bars. `programHref` is omitted for staff views. */
export function ProgramProgressList({ progress, programHref }: { progress: InternProgress; programHref?: (id: string) => string }) {
  if (progress.programs.length === 0) return <EmptyState title="No programs assigned" description="Programs appear here when they are assigned to the cohort and published." />;
  return (
    <div className="space-y-4">
      {progress.programs.map((p) => (
        <div key={p.id} className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            {programHref ? (
              <Link href={programHref(p.id)} className="font-medium hover:underline">
                {p.title}
              </Link>
            ) : (
              <span className="font-medium">{p.title}</span>
            )}
            <span className="text-sm tabular-nums text-muted-foreground">
              {p.completedItems} of {p.totalItems} items, {formatPercent(p.completion)}
            </span>
          </div>
          <Progress value={p.completion} label={`${p.title} completion`} />
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {p.modules.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{m.title}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {m.completion === null ? "No items" : m.completedItems === m.totalItems ? "Complete" : `${m.completedItems}/${m.totalItems}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
