import { AppShell } from "@/components/layout/app-shell";
import { requirePageActor } from "@/lib/auth/page-guard";
import type { RoleKey } from "@/server/authorization/permissions";

/** Pages shared by every role (profile, notifications). The sidebar follows the user's primary role. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor();
  const order: RoleKey[] = ["ADMIN", "TRAINER", "MENTOR", "INTERN"];
  const role = order.find((r) => actor.roles.includes(r)) ?? "INTERN";
  return (
    <AppShell actor={actor} role={role}>
      {children}
    </AppShell>
  );
}
