import { withApi, parseId } from "@/server/http/api-handler";
import { startAttempt } from "@/server/services/quiz-attempt-service";

/** Starts a new attempt or returns the open one (idempotent for refreshes and double clicks). */
export const POST = withApi(async ({ actor, params }) => {
  const { attempt, resumed } = await startAttempt(actor, parseId(params.id, "Quiz"));
  return Response.json(
    { data: { id: attempt.id, attemptNumber: attempt.attemptNumber, startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, resumed } },
    { status: resumed ? 200 : 201 },
  );
}, { permission: "quizzes:attempt" });
