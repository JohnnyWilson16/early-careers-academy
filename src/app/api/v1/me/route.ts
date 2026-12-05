import { withApi, parseBody } from "@/server/http/api-handler";
import { updateProfileSchema } from "@/lib/validation/schemas";
import { getMe, updateMe } from "@/server/services/user-service";

export const GET = withApi(async ({ actor }) => getMe(actor));

export const PATCH = withApi(async ({ req, actor }) => updateMe(actor, await parseBody(req, updateProfileSchema)));
