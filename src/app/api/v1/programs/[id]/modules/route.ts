import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { createModuleSchema } from "@/lib/validation/schemas";
import { createModule } from "@/server/services/program-service";

export const POST = withApi(async ({ req, actor, params }) =>
  createModule(actor, parseId(params.id, "Program"), await parseBody(req, createModuleSchema)), { permission: "programs:manage" });
