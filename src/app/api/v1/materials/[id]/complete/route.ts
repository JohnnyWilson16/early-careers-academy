import { withApi, parseId } from "@/server/http/api-handler";
import { completeMaterial } from "@/server/services/material-service";

export const POST = withApi(async ({ actor, params }) => completeMaterial(actor, parseId(params.id, "Material")), { permission: "learning:access" });
