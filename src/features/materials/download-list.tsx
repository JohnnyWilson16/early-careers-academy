import { formatBytes } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { DownloadButton } from "./download-button";

export interface ListedFile {
  /** Stable key for the row. */
  id: string;
  fileName: string;
  sizeBytes: number;
  /** API path that returns a signed download URL. */
  downloadPath: string;
}

/** Downloadable files, one per row. */
export function DownloadList({ files, className }: { files: ListedFile[]; className?: string }) {
  return (
    <ul className={cn("divide-y divide-border rounded-md border border-border", className)}>
      {files.map((f) => (
        <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
          <span className="min-w-0 break-words">
            {f.fileName} <span className="whitespace-nowrap text-xs text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
          </span>
          <DownloadButton path={f.downloadPath} />
        </li>
      ))}
    </ul>
  );
}
