import { withApi, parseBody } from "@/server/http/api-handler";
import { materialUploadUrlSchema } from "@/lib/validation/schemas";
import { requestMaterialUpload } from "@/server/services/material-service";

export const POST = withApi(async ({ req, actor }) => requestMaterialUpload(actor, await parseBody(req, materialUploadUrlSchema)), {
  permission: "programs:manage",
  rateLimit: { name: "upload", max: 60, windowSeconds: 600 },
});
