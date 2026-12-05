import { withApi } from "@/server/http/api-handler";
import { getAdminAnalytics } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor }) => getAdminAnalytics(actor), { permission: "analytics:read" });
