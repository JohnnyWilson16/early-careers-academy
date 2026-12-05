import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { cohortProgramSchema } from "@/lib/validation/schemas";
import { assignProgramToCohort } from "@/server/services/cohort-service";

export const POST = withApi(async ({ req, actor, params }) => {
  const { programId } = await parseBody(req, cohortProgramSchema);
  return assignProgramToCohort(actor, parseId(params.id, "Cohort"), programId);
}, { permission: "programs:assign" });
