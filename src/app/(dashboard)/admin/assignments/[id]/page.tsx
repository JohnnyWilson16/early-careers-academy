import { requirePageActor } from "@/lib/auth/page-guard";
import { AssignmentDetailPage } from "@/features/assignments/assignment-staff-pages";

export const metadata = { title: "Assignment" };

export default async function Page({ params }: PageProps<"/admin/assignments/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  return <AssignmentDetailPage actor={actor} basePath="/admin" assignmentId={id} reviewPath="/admin/submissions" />;
}
