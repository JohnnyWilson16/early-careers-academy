import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { SubmissionListPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Submissions" };

export default async function Page({ searchParams }: PageProps<"/admin/submissions">) {
  const actor = await requirePageActor("ADMIN");
  const sp = flat(await searchParams);
  return <SubmissionListPage actor={actor} basePath="/admin/submissions" title="Submissions" description="Latest submission from each intern for each assignment." scope="all" searchParams={sp} />;
}
