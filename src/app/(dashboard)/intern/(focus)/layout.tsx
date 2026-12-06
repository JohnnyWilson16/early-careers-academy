import { requirePageActor } from "@/lib/auth/page-guard";

/** Bare frame for a timed quiz: no sidebar, no notifications, nothing to click by mistake. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePageActor("INTERN");
  return <div className="min-h-screen">{children}</div>;
}
