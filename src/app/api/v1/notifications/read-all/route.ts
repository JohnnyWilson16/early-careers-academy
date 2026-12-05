import { withApi } from "@/server/http/api-handler";
import { markAllNotificationsRead } from "@/server/services/notification-service";

export const POST = withApi(async ({ actor }) => markAllNotificationsRead(actor));
