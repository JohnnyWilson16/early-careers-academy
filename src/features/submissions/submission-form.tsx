"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { api, errorMessage, uploadToSignedUrl } from "@/lib/api-client";
import { detectFileKind, SUBMISSION_UPLOAD_KINDS } from "@/lib/validation/files";
import { formatBytes } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/forms/field";

interface Uploaded {
  id: string;
  name: string;
  size: number;
}

/** Intern submission form. Files upload to private storage first; the submission references them by id. */
export function SubmissionForm({
  assignmentId,
  allowText,
  allowUrl,
  allowFile,
  maxUploadMb,
  isResubmission,
  late,
}: {
  assignmentId: string;
  allowText: boolean;
  allowUrl: boolean;
  allowFile: boolean;
  maxUploadMb: number;
  isResubmission: boolean;
  late: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addFile(file: File) {
    setError(null);
    if (!detectFileKind(file.name, file.type, SUBMISSION_UPLOAD_KINDS)) return setError("This file type is not allowed. Use PDF, Office documents, images, ZIP or text files.");
    if (file.size > maxUploadMb * 1024 * 1024) return setError(`The file is larger than ${maxUploadMb} MB.`);
    setUploading(true);
    try {
      const { fileId, upload } = await api<{ fileId: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } }>(
        `/api/v1/assignments/${assignmentId}/files/upload-url`,
        { method: "POST", body: { fileName: file.name, mimeType: file.type, sizeBytes: file.size } },
      );
      await uploadToSignedUrl(upload, file);
      setFiles((f) => [...f, { id: fileId, name: file.name, size: file.size }]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!text.trim() && !url.trim() && files.length === 0) return setError("Add a response, a link or a file.");
    if (url && !url.startsWith("https://")) return setError("Use an https:// link.");
    setSubmitting(true);
    try {
      await api(`/api/v1/assignments/${assignmentId}/submissions`, {
        method: "POST",
        body: { textResponse: text.trim() || null, url: url.trim() || null, fileIds: files.map((f) => f.id) },
      });
      toast.success("Submission received");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {late && <Alert variant="warning">The deadline has passed. This submission will be marked late.</Alert>}
      {isResubmission && <Alert>Your mentor asked for a revision. This creates a new version. Earlier versions stay in your history.</Alert>}
      {allowText && (
        <Field label="Your response" htmlFor="text">
          <Textarea id="text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      {allowUrl && (
        <Field label="Link (for example, a repository)" htmlFor="url">
          <Input id="url" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
      )}
      {allowFile && (
        <Field label="Files" htmlFor="file" hint={`Up to 10 files, ${maxUploadMb} MB each.`}>
          <Input
            id="file"
            type="file"
            disabled={uploading || files.length >= 10}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void addFile(f);
              e.target.value = "";
            }}
          />
        </Field>
      )}
      {uploading && <p className="text-sm text-muted-foreground">Uploading…</p>}
      {files.length > 0 && (
        <ul className="space-y-1 text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5">
              <span>
                {f.name} <span className="text-xs text-muted-foreground">{formatBytes(f.size)}</span>
              </span>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      <Button type="submit" disabled={submitting || uploading}>
        {submitting ? "Submitting…" : isResubmission ? "Submit revision" : "Submit assignment"}
      </Button>
    </form>
  );
}
