import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { createSubmissionSchema } from "@/lib/validation/schemas";
import { createSubmission } from "@/server/services/submission-service";

export const POST = withApi(async ({ req, actor, params }) =>
  createSubmission(actor, parseId(params.id, "Assignment"), await parseBody(req, createSubmissionSchema)), { permission: "assignments:submit" });
