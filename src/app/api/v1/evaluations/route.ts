import { withApi, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { listMyEvaluations } from "@/server/services/evaluation-service";

export const GET = withApi(async ({ req, actor }) => listMyEvaluations(actor, parseQuery(req, paginationSchema)));
