import { withApi, parseBody, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { createCohortSchema } from "@/lib/validation/schemas";
import { createCohort, listCohorts } from "@/server/services/cohort-service";

const query = paginationSchema.extend({ status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED"]).optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listCohorts(actor, q, q.status);
});

export const POST = withApi(async ({ req, actor }) => createCohort(actor, await parseBody(req, createCohortSchema)), { permission: "cohorts:manage" });
