import { requirePageActor } from "@/lib/auth/page-guard";
import { flat } from "@/lib/utils/search-params";
import { SubmissionListPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Review queue" };

export default async function Page({ searchParams }: PageProps<"/mentor/reviews">) {
  const actor = await requirePageActor("MENTOR");
  const sp = flat(await searchParams);
  return <SubmissionListPage actor={actor} basePath="/mentor/reviews" title="Review queue" description="Submissions that wait for your evaluation, oldest first." scope="review" searchParams={sp} />;
}
