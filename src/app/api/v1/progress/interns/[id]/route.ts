import { withApi, parseId } from "@/server/http/api-handler";
import { getInternProgress } from "@/server/services/progress-service";

export const GET = withApi(async ({ actor, params }) => getInternProgress(actor, parseId(params.id, "Intern")));
