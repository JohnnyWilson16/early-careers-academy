import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { userStatusSchema } from "@/lib/validation/schemas";
import { setUserStatus } from "@/server/services/user-service";

export const PATCH = withApi(async ({ req, actor, params }) => {
  const { status } = await parseBody(req, userStatusSchema);
  return setUserStatus(actor, parseId(params.id, "User"), status);
}, { permission: "users:manage" });
