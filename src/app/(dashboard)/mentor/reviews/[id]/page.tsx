import { requirePageActor } from "@/lib/auth/page-guard";
import { SubmissionReviewPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Submission" };

export default async function Page({ params }: PageProps<"/mentor/reviews/[id]">) {
  const actor = await requirePageActor("MENTOR");
  const { id } = await params;
  return <SubmissionReviewPage actor={actor} backHref="/mentor/reviews" backLabel="Review queue" submissionId={id} />;
}
