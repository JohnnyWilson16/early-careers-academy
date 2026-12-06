import type { listAnnouncements } from "@/server/services/announcement-service";
import { formatDateTime } from "@/lib/utils/format";
import { EmptyState } from "@/components/shared/empty-state";
import { PlainText } from "@/components/shared/plain-text";
import { Badge } from "@/components/ui/badge";

export function AnnouncementList({ items }: { items: Awaited<ReturnType<typeof listAnnouncements>>["items"] }) {
  if (items.length === 0) return <EmptyState title="No announcements" />;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="rounded-lg border border-border p-4">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{a.title}</h3>
            <Badge variant="neutral">{a.cohort ? a.cohort.name : "Everyone"}</Badge>
          </div>
          <p className="mb-2 text-xs text-muted-foreground">
            {a.author.name}, {formatDateTime(a.createdAt)}
          </p>
          <PlainText text={a.body} voice className="text-base" />
        </li>
      ))}
    </ul>
  );
}
