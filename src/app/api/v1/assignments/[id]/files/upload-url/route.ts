import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { fileUploadRequestSchema } from "@/lib/validation/schemas";
import { requestSubmissionFileUpload } from "@/server/services/submission-service";

export const POST = withApi(
  async ({ req, actor, params }) =>
    requestSubmissionFileUpload(actor, parseId(params.id, "Assignment"), await parseBody(req, fileUploadRequestSchema)),
  { permission: "assignments:submit", rateLimit: { name: "upload", max: 60, windowSeconds: 600 } },
);
