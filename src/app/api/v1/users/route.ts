import { withApi, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { userListQuerySchema } from "@/lib/validation/schemas";
import { listUsers } from "@/server/services/user-service";

export const GET = withApi(async ({ req, actor }) => {
  const query = parseQuery(req, userListQuerySchema.merge(paginationSchema));
  return listUsers(actor, query, query);
}, { permission: "users:read" });
