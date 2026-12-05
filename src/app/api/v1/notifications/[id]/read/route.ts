import { withApi, parseId } from "@/server/http/api-handler";
import { markNotificationRead } from "@/server/services/notification-service";

export const PATCH = withApi(async ({ actor, params }) => markNotificationRead(actor, parseId(params.id, "Notification")));
