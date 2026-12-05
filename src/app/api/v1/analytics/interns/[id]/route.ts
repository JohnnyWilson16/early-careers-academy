import { withApi, parseId } from "@/server/http/api-handler";
import { getInternAnalytics } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor, params }) => getInternAnalytics(actor, parseId(params.id, "Intern")));
