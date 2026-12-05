import Link from "next/link";
import { requirePageActor } from "@/lib/auth/page-guard";
import { listNotifications } from "@/server/services/notification-service";
import { flat, pageParams } from "@/lib/utils/search-params";
import { formatDateTime } from "@/lib/utils/format";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ActionButton } from "@/components/shared/action-button";
import { Pager } from "@/components/shared/pager";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const actor = await requirePageActor();
  const sp = flat(await searchParams);
  const list = await listNotifications(actor, pageParams(sp, 30));
  return (
    <>
      <PageHeader
        title="Notifications"
        description={`${list.unreadCount} unread`}
        actions={
          list.unreadCount > 0 ? (
            <ActionButton variant="outline" path="/api/v1/notifications/read-all" success="All notifications marked as read">
              Mark all as read
            </ActionButton>
          ) : null
        }
      />
      {list.items.length === 0 ? (
        <EmptyState title="No notifications" description="You get notified about new programs, quizzes, assignments and feedback." />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {list.items.map((n) => (
            <li key={n.id} className={cn("flex flex-wrap items-start justify-between gap-2 px-4 py-3", !n.readAt && "bg-primary/5")}>
              <div className="min-w-0">
                <p className="text-sm font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
                <p className="text-sm text-muted-foreground">{n.body}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </div>
              {!n.readAt && (
                <ActionButton variant="ghost" size="sm" method="PATCH" path={`/api/v1/notifications/${n.id}/read`} success="Marked as read">
                  Mark as read
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager nextCursor={list.nextCursor} searchParams={sp} basePath="/notifications" />
    </>
  );
}
