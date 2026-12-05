import { withApi, parseBody } from "@/server/http/api-handler";
import { updateSettingsSchema } from "@/lib/validation/schemas";
import { getOrganization, updateOrganization } from "@/server/services/settings-service";

export const GET = withApi(async ({ actor }) => getOrganization(actor));

export const PATCH = withApi(async ({ req, actor }) => updateOrganization(actor, await parseBody(req, updateSettingsSchema)), { permission: "settings:manage" });
