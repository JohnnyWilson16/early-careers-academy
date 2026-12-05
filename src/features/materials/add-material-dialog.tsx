"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage, uploadToSignedUrl } from "@/lib/api-client";
import { detectFileKind, MATERIAL_UPLOAD_KINDS } from "@/lib/validation/files";
import { createLinkMaterialSchema } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/forms/field";

type Kind = "FILE" | "VIDEO_LINK" | "EXTERNAL_LINK" | "TEXT";

/**
 * Adds a material to a module. Files go straight to private storage via a signed URL:
 * 1) request upload URL, 2) PUT the file, 3) confirm so the server verifies the object.
 */
export function AddMaterialDialog({ moduleId, maxUploadMb }: { moduleId: string; maxUploadMb: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("FILE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setTitle("");
    setDescription("");
    setUrl("");
    setContent("");
    setFile(null);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (kind === "FILE") {
        if (!file) throw new Error("Choose a file.");
        if (!detectFileKind(file.name, file.type, MATERIAL_UPLOAD_KINDS)) throw new Error("Use PDF, DOC/DOCX, PPT/PPTX or an image.");
        if (file.size > maxUploadMb * 1024 * 1024) throw new Error(`The file is larger than ${maxUploadMb} MB.`);
        const { materialId, upload } = await api<{ materialId: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } }>(
          "/api/v1/materials/upload-url",
          { method: "POST", body: { moduleId, title: title || file.name, description, fileName: file.name, mimeType: file.type, sizeBytes: file.size } },
        );
        await uploadToSignedUrl(upload, file);
        await api(`/api/v1/materials/${materialId}/confirm-upload`, { method: "POST" });
      } else {
        const body = kind === "TEXT" ? { type: kind, title, description, content } : { type: kind, title, description, url };
        const parsed = createLinkMaterialSchema.safeParse(body);
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the fields.");
        await api(`/api/v1/modules/${moduleId}/materials`, { method: "POST", body: parsed.data });
      }
      toast.success("Material added");
      setOpen(false);
      reset();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o || reset())}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Add material
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add learning material</DialogTitle>
          <DialogDescription>Files are stored privately. Interns get short-lived download links.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Type" htmlFor="kind">
            <NativeSelect id="kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              <option value="FILE">Upload file (PDF, DOC/DOCX, PPT/PPTX, image)</option>
              <option value="VIDEO_LINK">Video link</option>
              <option value="EXTERNAL_LINK">External resource link</option>
              <option value="TEXT">Text / Markdown</option>
            </NativeSelect>
          </Field>
          <Field label={kind === "FILE" ? "Title (optional, defaults to file name)" : "Title"} htmlFor="mtitle">
            <Input id="mtitle" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Short description (optional)" htmlFor="mdesc">
            <Input id="mdesc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {kind === "FILE" && (
            <Field label="File" htmlFor="mfile" hint={`Maximum ${maxUploadMb} MB.`}>
              <Input id="mfile" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
          )}
          {(kind === "VIDEO_LINK" || kind === "EXTERNAL_LINK") && (
            <Field label="Link (https://)" htmlFor="murl">
              <Input id="murl" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </Field>
          )}
          {kind === "TEXT" && (
            <Field label="Content" htmlFor="mcontent" hint="Shown as plain text with line breaks.">
              <Textarea id="mcontent" rows={8} value={content} onChange={(e) => setContent(e.target.value)} />
            </Field>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Add material"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
