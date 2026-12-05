import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateProgramSchema } from "@/lib/validation/schemas";
import { hasPermission } from "@/server/authorization/guards";
import { getInternProgram, getProgramForManage, getProgramForStaff, updateProgram } from "@/server/services/program-service";

export const GET = withApi(async ({ actor, params }) => {
  const id = parseId(params.id, "Program");
  if (hasPermission(actor, "programs:manage")) return getProgramForManage(actor, id);
  if (hasPermission(actor, "learning:access")) return getInternProgram(actor, id);
  return getProgramForStaff(actor, id);
});

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateProgram(actor, parseId(params.id, "Program"), await parseBody(req, updateProgramSchema)), { permission: "programs:manage" });
