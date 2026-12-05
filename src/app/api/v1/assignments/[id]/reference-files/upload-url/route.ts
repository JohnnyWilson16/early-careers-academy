import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { fileUploadRequestSchema } from "@/lib/validation/schemas";
import { requestReferenceUpload } from "@/server/services/assignment-service";

export const POST = withApi(
  async ({ req, actor, params }) =>
    requestReferenceUpload(actor, parseId(params.id, "Assignment"), await parseBody(req, fileUploadRequestSchema)),
  { permission: "assignments:manage", rateLimit: { name: "upload", max: 60, windowSeconds: 600 } },
);
