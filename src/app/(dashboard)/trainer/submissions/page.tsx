import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { SubmissionListPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Submissions" };

export default async function Page({ searchParams }: PageProps<"/trainer/submissions">) {
  const actor = await requirePageActor("TRAINER");
  const sp = flat(await searchParams);
  return <SubmissionListPage actor={actor} basePath="/trainer/submissions" title="Submissions" description="Submissions in the cohorts you train. You can evaluate only where you are the named evaluator." scope="all" searchParams={sp} />;
}
