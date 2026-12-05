import { withApi, parseId } from "@/server/http/api-handler";
import { getSubmissionFileUrl } from "@/server/services/submission-service";

export const GET = withApi(async ({ actor, params }) =>
  getSubmissionFileUrl(actor, parseId(params.id, "Submission"), parseId(params.fileId, "File")),
);
