import { withApi, parseBody, parseId } from "@/server/http/api-handler";
import { createLinkMaterialSchema } from "@/lib/validation/schemas";
import { createLinkOrTextMaterial, listModuleMaterials } from "@/server/services/material-service";

export const GET = withApi(async ({ actor, params }) => listModuleMaterials(actor, parseId(params.id, "Module")));

/** Creates link and text materials. Files use /materials/upload-url + /materials/:id/confirm-upload. */
export const POST = withApi(async ({ req, actor, params }) =>
  createLinkOrTextMaterial(actor, parseId(params.id, "Module"), await parseBody(req, createLinkMaterialSchema)), { permission: "programs:manage" });
