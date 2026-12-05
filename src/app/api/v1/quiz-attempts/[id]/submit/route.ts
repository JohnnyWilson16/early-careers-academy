import { withApi, parseId } from "@/server/http/api-handler";
import { submitAttempt } from "@/server/services/quiz-attempt-service";

export const POST = withApi(async ({ actor, params }) => {
  const result = await submitAttempt(actor, parseId(params.id, "Attempt"));
  return Response.json({ data: result }, { status: 200 });
}, { permission: "quizzes:attempt" });
