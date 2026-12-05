import { withApi, parseId } from "@/server/http/api-handler";
import { getAttemptResult } from "@/server/services/quiz-attempt-service";

export const GET = withApi(async ({ actor, params }) => getAttemptResult(actor, parseId(params.id, "Attempt")));
