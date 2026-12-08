// The portal serves one company in India, so every date and time shows in India time.
// ponytail: one zone for all users. Add a zone per organization or user when a second country joins.
const TIME_ZONE = "Asia/Kolkata";

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: TIME_ZONE });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  const text = d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
  return `${text} IST`;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function humanize(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const DAY = 86_400_000;

/** "today", "1 day", "5 days": whole days between two instants, for waiting times and deadlines. */
export function formatDays(from: Date, to: Date): string {
  const days = Math.floor(Math.abs(to.getTime() - from.getTime()) / DAY);
  return days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`;
}

/** "Week 2 of 6" for a dated period, or when it starts or ended. */
export function formatWeekOf(start: Date, end: Date, now = new Date()): string {
  if (now < start) return `Starts ${formatDate(start)}`;
  if (now > end) return `Ended ${formatDate(end)}`;
  const total = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (7 * DAY)));
  const week = Math.min(total, Math.floor((now.getTime() - start.getTime()) / (7 * DAY)) + 1);
  return `Week ${week} of ${total}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
