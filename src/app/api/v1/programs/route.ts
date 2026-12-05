import { withApi, parseBody, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { createProgramSchema } from "@/lib/validation/schemas";
import { createProgram, listPrograms } from "@/server/services/program-service";

const query = paginationSchema.extend({ status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listPrograms(actor, q, q.status);
});

export const POST = withApi(async ({ req, actor }) => createProgram(actor, await parseBody(req, createProgramSchema)), { permission: "programs:manage" });
