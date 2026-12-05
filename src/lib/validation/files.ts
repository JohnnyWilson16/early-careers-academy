/** File type allow-lists. Shared by client (early feedback) and server (enforcement). */
export const FILE_KINDS = {
  PDF: { extensions: ["pdf"], mimeTypes: ["application/pdf"] },
  DOCUMENT: {
    extensions: ["doc", "docx"],
    mimeTypes: ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  },
  PRESENTATION: {
    extensions: ["ppt", "pptx"],
    mimeTypes: [
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
  },
  IMAGE: { extensions: ["png", "jpg", "jpeg", "gif", "webp"], mimeTypes: ["image/png", "image/jpeg", "image/gif", "image/webp"] },
  ARCHIVE: { extensions: ["zip"], mimeTypes: ["application/zip", "application/x-zip-compressed"] },
  TEXT: { extensions: ["txt", "md"], mimeTypes: ["text/plain", "text/markdown"] },
} as const;

export type FileKind = keyof typeof FILE_KINDS;

export const MATERIAL_UPLOAD_KINDS: FileKind[] = ["PDF", "DOCUMENT", "PRESENTATION", "IMAGE"];
export const SUBMISSION_UPLOAD_KINDS: FileKind[] = ["PDF", "DOCUMENT", "PRESENTATION", "IMAGE", "ARCHIVE", "TEXT"];

export function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i === -1 ? "" : fileName.slice(i + 1).toLowerCase();
}

/** Returns the matching kind when both the extension and MIME type are allowed and agree. */
export function detectFileKind(fileName: string, mimeType: string, allowed: FileKind[]): FileKind | null {
  const ext = extensionOf(fileName);
  for (const kind of allowed) {
    const spec = FILE_KINDS[kind];
    if ((spec.extensions as readonly string[]).includes(ext) && (spec.mimeTypes as readonly string[]).includes(mimeType)) {
      return kind;
    }
  }
  return null;
}

/** Strips path separators and control characters. The storage key never uses this name. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "_").trim();
  return cleaned.slice(0, 200) || "file";
}
