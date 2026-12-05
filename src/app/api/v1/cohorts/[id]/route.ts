import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateCohortSchema } from "@/lib/validation/schemas";
import { getCohort, updateCohort } from "@/server/services/cohort-service";

export const GET = withApi(async ({ actor, params }) => getCohort(actor, parseId(params.id, "Cohort")));

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateCohort(actor, parseId(params.id, "Cohort"), await parseBody(req, updateCohortSchema)), { permission: "cohorts:manage" });
