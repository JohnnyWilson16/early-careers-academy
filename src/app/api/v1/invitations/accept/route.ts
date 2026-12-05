import { withPublicApi, parseBody } from "@/server/http/api-handler";
import { acceptInvitationSchema } from "@/lib/validation/schemas";
import { acceptInvitation } from "@/server/services/invitation-service";

/** Public: activates an invited account. Rate limited per IP. The client signs in afterwards. */
export const POST = withPublicApi(
  async ({ req, ip }) => {
    const input = await parseBody(req, acceptInvitationSchema);
    return acceptInvitation(input.token, input.password, ip);
  },
  { rateLimit: { name: "accept-invite", max: 10, windowSeconds: 900 } },
);
