import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { updateAssignmentSchema } from "@/lib/validation/schemas";
import { getAssignment, updateAssignment } from "@/server/services/assignment-service";

export const GET = withApi(async ({ actor, params }) => getAssignment(actor, parseId(params.id, "Assignment")));

export const PATCH = withApi(async ({ req, actor, params }) =>
  updateAssignment(actor, parseId(params.id, "Assignment"), await parseBody(req, updateAssignmentSchema)), { permission: "assignments:manage" });
