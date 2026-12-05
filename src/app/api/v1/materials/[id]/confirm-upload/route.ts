import { withApi, parseId } from "@/server/http/api-handler";
import { confirmMaterialUpload } from "@/server/services/material-service";

export const POST = withApi(async ({ actor, params }) => confirmMaterialUpload(actor, parseId(params.id, "Material")), { permission: "programs:manage" });
