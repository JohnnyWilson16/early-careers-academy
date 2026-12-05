import { withApi, parseId } from "@/server/http/api-handler";
import { getCohortReport } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor, params }) => getCohortReport(actor, parseId(params.id, "Cohort")));
