import { requirePageActor } from "@/lib/auth/page-guard";
import { NewAssignmentPage } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "New assignment" };

export default async function Page({ searchParams }: PageProps<"/admin/assignments/new">) {
  const actor = await requirePageActor("ADMIN");
  const sp = await searchParams;
  return <NewAssignmentPage actor={actor} basePath="/admin" moduleId={typeof sp.moduleId === "string" ? sp.moduleId : undefined} />;
}
