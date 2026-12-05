import { withApi, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { submissionListQuerySchema } from "@/lib/validation/schemas";
import { listSubmissions } from "@/server/services/submission-service";

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, submissionListQuerySchema.merge(paginationSchema));
  return listSubmissions(actor, q, q);
});
