"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage, uploadToSignedUrl } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ReferenceFileUpload({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  async function upload() {
    if (!file) return;
    setBusy(true);
    try {
      const meta = { fileName: file.name, mimeType: file.type, sizeBytes: file.size };
      const { key, upload } = await api<{ key: string; upload: { url: string; method: "PUT"; headers: Record<string, string> } }>(
        `/api/v1/assignments/${assignmentId}/reference-files/upload-url`,
        { method: "POST", body: meta },
      );
      await uploadToSignedUrl(upload, file);
      await api(`/api/v1/assignments/${assignmentId}/reference-files`, { method: "POST", body: { key, ...meta } });
      toast.success("Reference file attached");
      setFile(null);
      setInputKey((k) => k + 1); // a new input: the same file can be picked again
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input key={inputKey} type="file" className="max-w-xs" aria-label="Reference file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <Button variant="outline" size="sm" disabled={!file || busy} onClick={upload}>
        {busy ? "Uploading…" : "Attach file"}
      </Button>
    </div>
  );
}
