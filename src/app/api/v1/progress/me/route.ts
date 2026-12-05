import { withApi } from "@/server/http/api-handler";
import { getMyProgress } from "@/server/services/progress-service";

export const GET = withApi(async ({ actor }) => getMyProgress(actor));
