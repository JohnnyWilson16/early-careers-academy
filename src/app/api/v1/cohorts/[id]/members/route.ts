import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { addCohortMembersSchema } from "@/lib/validation/schemas";
import { addCohortMembers } from "@/server/services/cohort-service";

export const POST = withApi(async ({ req, actor, params }) =>
  addCohortMembers(actor, parseId(params.id, "Cohort"), await parseBody(req, addCohortMembersSchema)), { permission: "cohorts:manage" });
