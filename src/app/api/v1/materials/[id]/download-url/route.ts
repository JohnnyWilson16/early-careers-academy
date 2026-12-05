import { withApi, parseId } from "@/server/http/api-handler";
import { getMaterialDownloadUrl } from "@/server/services/material-service";

export const GET = withApi(async ({ actor, params }) => getMaterialDownloadUrl(actor, parseId(params.id, "Material")), {
  rateLimit: { name: "download", max: 120, windowSeconds: 600 },
});
