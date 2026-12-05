import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateUserSchema } from "@/lib/validation/schemas";
import { getUser, updateUser } from "@/server/services/user-service";

export const GET = withApi(async ({ actor, params }) => getUser(actor, parseId(params.id, "User")));

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateUser(actor, parseId(params.id, "User"), await parseBody(req, updateUserSchema)), { permission: "users:manage" });
