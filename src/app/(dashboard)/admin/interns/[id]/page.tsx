import { requirePageActor } from "@/lib/auth/page-guard";
import { InternDetailPage } from "@/features/progress/intern-detail-page";

export const metadata = { title: "Intern" };

export default async function Page({ params }: PageProps<"/admin/interns/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  return <InternDetailPage actor={actor} internId={id} backHref="/admin/users?role=INTERN" submissionHref={(s) => `/admin/submissions/${s}`} />;
}
