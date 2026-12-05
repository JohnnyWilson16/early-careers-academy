import { withApi, parseQuery, parseId } from "@/server/http/api-handler";
import { z } from "zod";
import { removeCohortMember } from "@/server/services/cohort-service";

const query = z.object({ role: z.enum(["INTERN", "TRAINER", "MENTOR"]).optional() });

export const DELETE = withApi(async ({ req, actor, params }) => {
  const { role } = parseQuery(req, query);
  return removeCohortMember(actor, parseId(params.id, "Cohort"), parseId(params.userId, "User"), role);
}, { permission: "cohorts:manage" });
