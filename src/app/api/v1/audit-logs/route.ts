import { withApi, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { listAuditLogs } from "@/server/services/settings-service";

const query = paginationSchema.extend({ action: z.string().max(60).optional(), entityType: z.string().max(60).optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listAuditLogs(actor, q, { action: q.action, entityType: q.entityType });
}, { permission: "audit:read" });
