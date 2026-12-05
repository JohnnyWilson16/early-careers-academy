import { withApi, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { listNotifications } from "@/server/services/notification-service";

const query = paginationSchema.extend({ unread: z.enum(["true", "false"]).optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listNotifications(actor, q, q.unread === "true");
});
