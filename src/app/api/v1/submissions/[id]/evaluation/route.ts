import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { evaluationSchema } from "@/lib/validation/schemas";
import { evaluateSubmission } from "@/server/services/evaluation-service";

export const PATCH = withApi(async ({ req, actor, params }) =>
  evaluateSubmission(actor, parseId(params.id, "Submission"), await parseBody(req, evaluationSchema)), { permission: "submissions:evaluate" });
