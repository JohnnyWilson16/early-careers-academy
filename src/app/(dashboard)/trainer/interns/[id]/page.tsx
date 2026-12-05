import { requirePageActor } from "@/lib/auth/page-guard";
import { InternDetailPage } from "@/features/progress/intern-detail-page";

export const metadata = { title: "Intern" };

export default async function Page({ params }: PageProps<"/trainer/interns/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  return <InternDetailPage actor={actor} internId={id} backHref="/trainer/interns" submissionHref={(s) => `/trainer/submissions/${s}`} />;
}
