import Link from "next/link";
import { formatDate, formatWeekOf } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const WEEK = 7 * 86_400_000;

export interface RulerMark {
  date: Date;
  label: string;
  href: string;
}

/** A cohort drawn as its real weeks. The current week is inked; deadlines hang on the week they fall in. */
export function WeekRuler({ name, start, end, marks = [], now = new Date(), as: Heading = "h3" }: { name: string; start: Date; end: Date; marks?: RulerMark[]; now?: Date; as?: "h2" | "h3" }) {
  const weeks = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / WEEK));
  const weekOf = (d: Date) => Math.floor((d.getTime() - start.getTime()) / WEEK);
  const current = now < start || now > end ? -1 : Math.min(weeks - 1, weekOf(now));
  const placed = marks.map((m) => ({ ...m, week: weekOf(m.date) })).filter((m) => m.week >= 0 && m.week < weeks);
  return (
    <section aria-label={`${name} timeline`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <Heading className="font-medium">{name}</Heading>
        <p className="text-sm text-muted-foreground">
          {formatWeekOf(start, end, now)}, {formatDate(start)} to {formatDate(end)}
        </p>
      </div>
      {weeks <= 26 && (
        <div className="overflow-x-auto">
          <ol className="grid border-y border-border" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(2.25rem, 1fr))` }}>
            {Array.from({ length: weeks }, (_, i) => {
              const due = placed.filter((m) => m.week === i).length;
              return (
                <li
                  key={i}
                  aria-current={i === current ? "step" : undefined}
                  className={cn(
                    "flex h-11 flex-col items-center justify-center border-l border-border text-xs tabular-nums first:border-l-0",
                    i === current ? "bg-primary font-semibold text-primary-foreground" : i < current ? "bg-muted text-muted-foreground" : "text-foreground",
                  )}
                >
                  <span>
                    <span className="sr-only">Week </span>
                    {i + 1}
                  </span>
                  {due > 0 && <span aria-hidden className={cn("mt-0.5 size-1.5 rounded-full", i === current ? "bg-primary-foreground" : "bg-foreground")} />}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {placed.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {placed.map((m) => (
            <li key={m.href}>
              <span className="text-muted-foreground">
                Week {m.week + 1}, {formatDate(m.date)}:
              </span>{" "}
              <Link href={m.href} className="link">
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
