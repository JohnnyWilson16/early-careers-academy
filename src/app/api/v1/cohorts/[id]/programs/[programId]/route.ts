import { withApi, parseId } from "@/server/http/api-handler";
import { unassignProgramFromCohort } from "@/server/services/cohort-service";

export const DELETE = withApi(async ({ actor, params }) =>
  unassignProgramFromCohort(actor, parseId(params.id, "Cohort"), parseId(params.programId, "Program")), { permission: "programs:assign" });
