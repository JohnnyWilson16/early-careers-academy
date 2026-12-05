import { AppShell } from "@/components/layout/app-shell";
import { requirePageActor } from "@/lib/auth/page-guard";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor("ADMIN");
  return (
    <AppShell actor={actor} role="ADMIN">
      {children}
    </AppShell>
  );
}
