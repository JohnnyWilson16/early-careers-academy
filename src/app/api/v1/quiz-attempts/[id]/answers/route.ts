import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { saveAnswersSchema } from "@/lib/validation/schemas";
import { saveAnswers } from "@/server/services/quiz-attempt-service";

export const PATCH = withApi(async ({ req, actor, params }) => {
  const { answers } = await parseBody(req, saveAnswersSchema);
  return saveAnswers(actor, parseId(params.id, "Attempt"), answers);
}, { permission: "quizzes:attempt" });
