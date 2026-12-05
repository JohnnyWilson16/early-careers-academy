import { withApi, parseBody, parseQuery } from "@/server/http/api-handler";
import { paginationSchema } from "@/server/http/pagination";
import { z } from "zod";
import { createAssignmentSchema } from "@/lib/validation/schemas";
import { createAssignment, listAssignments } from "@/server/services/assignment-service";

const query = paginationSchema.extend({ cohortId: z.string().uuid().optional(), moduleId: z.string().uuid().optional() });

export const GET = withApi(async ({ req, actor }) => {
  const q = parseQuery(req, query);
  return listAssignments(actor, q, { cohortId: q.cohortId, moduleId: q.moduleId });
});

export const POST = withApi(async ({ req, actor }) => createAssignment(actor, await parseBody(req, createAssignmentSchema)), { permission: "assignments:manage" });
