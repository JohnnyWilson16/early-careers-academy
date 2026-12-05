import { requirePageActor } from "@/lib/auth/page-guard";
import { SubmissionReviewPage } from "@/features/submissions/submission-views";

export const metadata = { title: "Submission" };

export default async function Page({ params }: PageProps<"/admin/submissions/[id]">) {
  const actor = await requirePageActor("ADMIN");
  const { id } = await params;
  return <SubmissionReviewPage actor={actor} backHref="/admin/submissions" submissionId={id} />;
}
