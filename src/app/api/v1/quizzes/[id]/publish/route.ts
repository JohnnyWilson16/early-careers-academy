import { withApi, parseId } from "@/server/http/api-handler";
import { publishQuiz } from "@/server/services/quiz-service";

export const POST = withApi(async ({ actor, params }) => publishQuiz(actor, parseId(params.id, "Quiz")), { permission: "quizzes:manage" });
