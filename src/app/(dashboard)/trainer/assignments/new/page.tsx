import { requirePageActor } from "@/lib/auth/page-guard";
import { NewAssignmentPage } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "New assignment" };

export default async function Page({ searchParams }: PageProps<"/trainer/assignments/new">) {
  const actor = await requirePageActor("TRAINER");
  const sp = await searchParams;
  return <NewAssignmentPage actor={actor} basePath="/trainer" moduleId={typeof sp.moduleId === "string" ? sp.moduleId : undefined} />;
}
