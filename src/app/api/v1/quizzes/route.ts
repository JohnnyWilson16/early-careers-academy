import { withApi, parseBody, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { createQuizSchema } from "@/lib/validation/schemas";
import { createQuiz, listQuizzes } from "@/server/services/quiz-service";

const query = paginationSchema.extend({ moduleId: z.string().uuid().optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listQuizzes(actor, q, q.moduleId);
});

export const POST = withApi(async ({ req, actor }) => createQuiz(actor, await parseBody(req, createQuizSchema)), { permission: "quizzes:manage" });
