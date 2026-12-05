import { requirePageActor } from "@/lib/auth/page-guard";
import { SubmissionReviewPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Submission" };

export default async function Page({ params }: PageProps<"/trainer/submissions/[id]">) {
  const actor = await requirePageActor("TRAINER");
  const { id } = await params;
  return <SubmissionReviewPage actor={actor} backHref="/trainer/submissions" submissionId={id} />;
}
