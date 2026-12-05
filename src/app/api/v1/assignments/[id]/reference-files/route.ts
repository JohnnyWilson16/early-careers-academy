import { withApi, parseBody, parseQuery, parseId } from "@/server/http/api-handler";
import { z } from "zod";
import { addReferenceFile, getReferenceFileUrl } from "@/server/services/assignment-service";

const body = z.object({
  key: z.string().min(10).max(500),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(150),
  sizeBytes: z.number().int().positive(),
});

export const POST = withApi(async ({ req, actor, params }) =>
  addReferenceFile(actor, parseId(params.id, "Assignment"), await parseBody(req, body)), { permission: "assignments:manage" });

/** GET ?key=... returns a short-lived download URL for one reference file. */
export const GET = withApi(async ({ req, actor, params }) => {
  const { key } = parseQuery(req, z.object({ key: z.string().min(10).max(500) }));
  return getReferenceFileUrl(actor, parseId(params.id, "Assignment"), key);
});
