import { withApi } from "@/server/http/api-handler";
import { requirePermission } from "@/server/authorization/guards";
import { getInternDashboard } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor }) => {
  requirePermission(actor, "learning:access");
  return getInternDashboard(actor);
});
