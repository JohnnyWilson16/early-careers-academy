import { withApi, parseId } from "@/server/http/api-handler";
import { getAttemptForIntern } from "@/server/services/quiz-attempt-service";

export const GET = withApi(async ({ actor, params }) => getAttemptForIntern(actor, parseId(params.id, "Attempt")));
