import { withApi, parseId } from "@/server/http/api-handler";
import { resendInvitation } from "@/server/services/user-service";

export const POST = withApi(async ({ actor, params }) => resendInvitation(actor, parseId(params.id, "User")), {
  permission: "users:manage",
  rateLimit: { name: "invite", max: 30, windowSeconds: 3600 },
});
