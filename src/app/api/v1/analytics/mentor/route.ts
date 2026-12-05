import { withApi } from "@/server/http/api-handler";
import { getMentorAnalytics } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor }) => getMentorAnalytics(actor));
