import { Suspense } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { ROLE_LABELS, type RoleKey } from "@/server/authorization/permissions";
import { unreadNotificationCount } from "@/server/services/notification-service";
import { NAV } from "./nav-config";
import { SidebarNav } from "./sidebar-nav";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { cookies } from "next/headers";
import { THEME_COOKIE } from "@/lib/theme";

function NotificationBell({ unread }: { unread: number }) {
  return (
    <Link
      href="/notifications"
      className="relative rounded-md p-2 text-muted-foreground pointer-coarse:p-3 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell className="size-5" />
      {unread > 0 && (
        <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

/** Authenticated application frame. `role` picks the sidebar for the area being viewed. */
export async function AppShell({
  actor,
  role,
  children,
}: {
  actor: Actor;
  role: RoleKey;
  children: React.ReactNode;
}) {
  const groups = NAV[role];
  const theme =
    (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  // One round trip for both: the shell needs them before it can render.
  const [org, unread] = await Promise.all([
    prisma.organization.findUnique({ where: { id: actor.organizationId }, select: { name: true } }),
    unreadNotificationCount(actor.userId),
  ]);
  const title = `${org?.name ?? "Training"}, ${ROLE_LABELS[role]}`;
  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="hidden w-60 shrink-0 border-r border-border bg-sidebar lg:block">
        <div className="sticky top-0 flex h-screen flex-col gap-6 overflow-y-auto p-4">
          <Link href="/" className="px-2.5 pt-1">
            <Logo className="mb-3 h-5" />
            <span className="block text-sm font-semibold">{org?.name}</span>
            <span className="block text-xs text-muted-foreground">
              Intern training
            </span>
          </Link>
          <Suspense>
            <SidebarNav groups={groups} />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <Suspense>
              <MobileNav groups={groups} title={title} />
            </Suspense>
            <Link href="/" className="lg:hidden">
              <Logo className="h-4" />
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle initial={theme} />
            <NotificationBell unread={unread} />
            <UserMenu
              name={actor.name}
              email={actor.email}
              roleLabel={ROLE_LABELS[role]}
            />
          </div>
        </header>
        <main
          id="main"
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
