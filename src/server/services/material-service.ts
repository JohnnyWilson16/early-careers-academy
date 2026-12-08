import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/database/prisma";
import type { MaterialType } from "@/generated/prisma/client";
import { detectFileKind, extensionOf, MATERIAL_UPLOAD_KINDS, sanitizeFileName, type FileKind } from "@/lib/validation/files";
import type { Actor } from "@/server/authorization/actor";
import { hasPermission } from "@/server/authorization/guards";
import { loadModuleForIntern, loadModuleForManage, readableProgramWhere } from "@/server/authorization/scope";
import { InvalidStateError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { getStorage, maxUploadBytes, storageTtl } from "@/server/storage/storage";
import { audit } from "./audit-service";
import { internIdsInCohorts, notifyUsers } from "./notification-service";

const KIND_TO_TYPE: Partial<Record<FileKind, MaterialType>> = {
  PDF: "PDF",
  DOCUMENT: "DOCUMENT",
  PRESENTATION: "PRESENTATION",
  IMAGE: "IMAGE",
};

/** Materials for a module. Staff who manage the program see drafts; interns see published, ready items only. */
export async function listModuleMaterials(actor: Actor, moduleId: string) {
  if (hasPermission(actor, "programs:manage")) {
    await loadModuleForManage(actor, moduleId);
    return prisma.learningMaterial.findMany({ where: { moduleId }, orderBy: { position: "asc" } });
  }
  if (hasPermission(actor, "learning:access")) {
    await loadModuleForIntern(actor, moduleId);
    const materials = await prisma.learningMaterial.findMany({
      where: { moduleId, isPublished: true, OR: [{ uploadStatus: null }, { uploadStatus: "READY" }] },
      orderBy: { position: "asc" },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        url: true,
        content: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        position: true,
        progress: { where: { userId: actor.userId }, select: { completedAt: true } },
      },
    });
    return materials.map(({ progress, ...m }) => ({ ...m, completedAt: progress[0]?.completedAt ?? null }));
  }
  const where = await readableProgramWhere(actor);
  const mod = await prisma.module.findFirst({ where: { id: moduleId, program: where } });
  if (!mod) throw new NotFoundError("Module");
  return prisma.learningMaterial.findMany({ where: { moduleId, isPublished: true }, orderBy: { position: "asc" } });
}

async function nextPosition(moduleId: string) {
  const last = await prisma.learningMaterial.aggregate({ where: { moduleId }, _max: { position: true } });
  return (last._max.position ?? -1) + 1;
}

async function notifyMaterialPublished(moduleId: string, title: string) {
  const mod = await prisma.module.findUniqueOrThrow({
    where: { id: moduleId },
    select: { isPublished: true, program: { select: { id: true, status: true, cohorts: { select: { cohortId: true } } } } },
  });
  if (mod.program.status !== "PUBLISHED" || !mod.isPublished) return;
  const interns = await internIdsInCohorts(prisma, mod.program.cohorts.map((c) => c.cohortId));
  await notifyUsers(prisma, interns, {
    type: "MATERIAL_PUBLISHED",
    title: `New learning material: ${title}`,
    body: `A new material was published in your training program.`,
    link: `/intern/modules/${moduleId}`,
  });
}

export async function createLinkOrTextMaterial(
  actor: Actor,
  moduleId: string,
  input:
    | { type: "VIDEO_LINK" | "EXTERNAL_LINK"; title: string; description?: string | null; url: string }
    | { type: "TEXT"; title: string; description?: string | null; content: string },
) {
  await loadModuleForManage(actor, moduleId);
  const position = await nextPosition(moduleId);
  const material = await prisma.$transaction(async (tx) => {
    const m = await tx.learningMaterial.create({
      data: {
        moduleId,
        title: input.title,
        description: input.description ?? null,
        type: input.type,
        url: input.type === "TEXT" ? null : input.url,
        content: input.type === "TEXT" ? input.content : null,
        position,
        isPublished: true,
        publishedAt: new Date(),
        createdById: actor.userId,
      },
    });
    await audit(tx, actor, "material.created", "LearningMaterial", m.id, { moduleId, type: m.type });
    return m;
  });
  await notifyMaterialPublished(moduleId, material.title);
  return material;
}

/** Step 1 of a file upload: validate, create a PENDING material row, return a short-lived signed PUT URL. */
export async function requestMaterialUpload(
  actor: Actor,
  input: { moduleId: string; title: string; description?: string | null; fileName: string; mimeType: string; sizeBytes: number },
) {
  await loadModuleForManage(actor, input.moduleId);
  const kind = detectFileKind(input.fileName, input.mimeType, MATERIAL_UPLOAD_KINDS);
  if (!kind) throw new ValidationError("This file type is not allowed. Use PDF, DOC/DOCX, PPT/PPTX or an image.");
  if (input.sizeBytes > maxUploadBytes()) {
    throw new ValidationError(`The file is larger than the ${Math.round(maxUploadBytes() / 1024 / 1024)} MB limit.`);
  }
  const key = `org/${actor.organizationId}/materials/${randomUUID()}.${extensionOf(input.fileName)}`;
  const position = await nextPosition(input.moduleId);
  const material = await prisma.learningMaterial.create({
    data: {
      moduleId: input.moduleId,
      title: input.title,
      description: input.description ?? null,
      type: KIND_TO_TYPE[kind]!,
      position,
      isPublished: false,
      storageKey: key,
      fileName: sanitizeFileName(input.fileName),
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      uploadStatus: "PENDING",
      createdById: actor.userId,
    },
  });
  const upload = await getStorage().createUploadUrl(key, input.mimeType, input.sizeBytes, storageTtl());
  return { materialId: material.id, upload };
}

/** Step 2: verify the object exists with the declared size, then mark the material ready and published. */
export async function confirmMaterialUpload(actor: Actor, materialId: string) {
  const material = await prisma.learningMaterial.findUnique({ where: { id: materialId } });
  if (!material || !material.storageKey) throw new NotFoundError("Material");
  await loadModuleForManage(actor, material.moduleId);
  if (material.uploadStatus === "READY") return material;
  const info = await getStorage().headObject(material.storageKey);
  if (!info) throw new InvalidStateError("The file has not been uploaded yet.");
  if (info.sizeBytes > maxUploadBytes() || info.sizeBytes !== material.sizeBytes) {
    await getStorage().deleteObject(material.storageKey);
    throw new ValidationError("The uploaded file does not match the declared size.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const m = await tx.learningMaterial.update({
      where: { id: materialId },
      data: { uploadStatus: "READY", isPublished: true, publishedAt: new Date() },
    });
    await audit(tx, actor, "material.created", "LearningMaterial", materialId, { moduleId: m.moduleId, type: m.type, upload: true });
    return m;
  });
  await notifyMaterialPublished(updated.moduleId, updated.title);
  return updated;
}

export async function updateMaterial(
  actor: Actor,
  materialId: string,
  input: { title?: string; description?: string | null; isPublished?: boolean },
) {
  const material = await prisma.learningMaterial.findUnique({ where: { id: materialId } });
  if (!material) throw new NotFoundError("Material");
  await loadModuleForManage(actor, material.moduleId);
  if (input.isPublished && material.uploadStatus === "PENDING") throw new InvalidStateError("Finish the upload before publishing.");
  return prisma.$transaction(async (tx) => {
    const m = await tx.learningMaterial.update({
      where: { id: materialId },
      data: {
        title: input.title,
        description: input.description,
        isPublished: input.isPublished,
        ...(input.isPublished && !material.publishedAt ? { publishedAt: new Date() } : {}),
      },
    });
    await audit(tx, actor, "material.updated", "LearningMaterial", materialId, { fields: Object.keys(input) });
    return m;
  });
}

/**
 * Issues a short-lived signed download URL after checking access:
 * staff who manage or report on the program, or an intern with access to a published module.
 */
export async function getMaterialDownloadUrl(actor: Actor, materialId: string) {
  const material = await prisma.learningMaterial.findUnique({ where: { id: materialId } });
  if (!material || !material.storageKey) throw new NotFoundError("Material");
  if (hasPermission(actor, "programs:manage")) {
    await loadModuleForManage(actor, material.moduleId);
  } else if (hasPermission(actor, "learning:access")) {
    await loadModuleForIntern(actor, material.moduleId);
    if (!material.isPublished || material.uploadStatus !== "READY") throw new NotFoundError("Material");
  } else {
    const where = await readableProgramWhere(actor);
    // Staff with read access (mentors) get the files their interns can get: published module, published program.
    const mod = await prisma.module.findFirst({ where: { id: material.moduleId, isPublished: true, program: { AND: [where, { status: "PUBLISHED" }] } } });
    if (!mod || !material.isPublished) throw new NotFoundError("Material");
  }
  if (material.uploadStatus !== "READY") throw new InvalidStateError("The file upload is not complete.");
  const ttl = storageTtl();
  const url = await getStorage().createDownloadUrl(material.storageKey, material.fileName ?? "material", ttl);
  return { url, expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
}

/** Marks a material complete for the intern. Idempotent through the (material, user) unique key. */
export async function completeMaterial(actor: Actor, materialId: string) {
  const material = await prisma.learningMaterial.findUnique({ where: { id: materialId } });
  if (!material) throw new NotFoundError("Material");
  await loadModuleForIntern(actor, material.moduleId);
  if (!material.isPublished || material.uploadStatus === "PENDING") throw new NotFoundError("Material");
  const progress = await prisma.materialProgress.upsert({
    where: { materialId_userId: { materialId, userId: actor.userId } },
    create: { materialId, userId: actor.userId },
    update: {},
  });
  return { materialId, completedAt: progress.completedAt };
}
