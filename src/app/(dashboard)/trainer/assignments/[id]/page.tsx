import { requirePageActor } from "@/lib/auth/page-guard";
import { AssignmentDetailPage } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "Assignment" };

export default async function Page({ params }: PageProps<"/trainer/assignments/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  return <AssignmentDetailPage actor={actor} basePath="/trainer" assignmentId={id} reviewPath="/trainer/submissions" />;
}
