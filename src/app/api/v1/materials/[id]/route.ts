import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateMaterialSchema } from "@/lib/validation/schemas";
import { updateMaterial } from "@/server/services/material-service";

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateMaterial(actor, parseId(params.id, "Material"), await parseBody(req, updateMaterialSchema)), { permission: "programs:manage" });
