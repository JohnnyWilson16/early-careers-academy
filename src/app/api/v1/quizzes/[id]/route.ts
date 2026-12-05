import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateQuizSchema } from "@/lib/validation/schemas";
import { hasPermission } from "@/server/authorization/guards";
import { getQuizForIntern, getQuizForManage, updateQuiz } from "@/server/services/quiz-service";

/** Staff who manage quizzes get the full definition; interns get settings and their own attempts only. */
export const GET = withApi(async ({ actor, params }) => {
  const id = parseId(params.id, "Quiz");
  return hasPermission(actor, "quizzes:manage") ? getQuizForManage(actor, id) : getQuizForIntern(actor, id);
});

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateQuiz(actor, parseId(params.id, "Quiz"), await parseBody(req, updateQuizSchema)), { permission: "quizzes:manage" });
