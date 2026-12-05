import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateModuleSchema } from "@/lib/validation/schemas";
import { updateModule } from "@/server/services/program-service";

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateModule(actor, parseId(params.id, "Module"), await parseBody(req, updateModuleSchema)), { permission: "programs:manage" });
