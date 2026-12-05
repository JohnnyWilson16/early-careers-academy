import { withApi, parseBody } from "@/server/http/api-handler";
import { inviteUserSchema } from "@/lib/validation/schemas";
import { inviteUser } from "@/server/services/user-service";

export const POST = withApi(async ({ req, actor }) => inviteUser(actor, await parseBody(req, inviteUserSchema)), {
  permission: "users:manage",
  rateLimit: { name: "invite", max: 30, windowSeconds: 3600 },
});
