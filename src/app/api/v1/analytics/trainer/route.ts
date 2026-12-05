import { withApi } from "@/server/http/api-handler";
import { getTrainerAnalytics } from "@/server/services/analytics-service";

export const GET = withApi(async ({ actor }) => getTrainerAnalytics(actor));
