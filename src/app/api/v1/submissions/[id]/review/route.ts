import { withApi, parseId } from "@/server/http/api-handler";
import { startReview } from "@/server/services/evaluation-service";

export const POST = withApi(async ({ actor, params }) => startReview(actor, parseId(params.id, "Submission")), { permission: "submissions:evaluate" });
