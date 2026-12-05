import { withApi, parseId } from "@/server/http/api-handler";
import { getSubmission } from "@/server/services/submission-service";

export const GET = withApi(async ({ actor, params }) => getSubmission(actor, parseId(params.id, "Submission")));
