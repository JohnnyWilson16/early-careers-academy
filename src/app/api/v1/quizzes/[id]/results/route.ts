import { withApi, parseQuery, parseId } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { listQuizResults } from "@/server/services/quiz-service";

export const GET = withApi(async ({ req, actor, params }) =>
  listQuizResults(actor, parseId(params.id, "Quiz"), parseQuery(req, paginationSchema)),
);
