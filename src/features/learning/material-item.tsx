"use client";
import { useState } from "react";
import { CheckCircle2, ExternalLink, FileText, Link2, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/shared/action-button";
import { DownloadButton } from "@/features/materials/download-button";
import { formatBytes, humanize } from "@/lib/utils/format";

export interface InternMaterial {
  id: string;
  title: string;
  description: string | null;
  type: string;
  url: string | null;
  content: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  completedAt: Date | string | null;
}

const ICON = { VIDEO_LINK: PlayCircle, EXTERNAL_LINK: Link2 } as Record<string, typeof FileText>;

/** `readOnly` hides the completion controls, for staff who read the material but do not take the training. */
export function MaterialItem({ material, readOnly }: { material: InternMaterial; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const Icon = ICON[material.type] ?? FileText;
  const done = Boolean(material.completedAt);
  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="font-medium">{material.title}</p>
            <p className="text-xs text-muted-foreground">
              {humanize(material.type)}
              {material.fileName ? `, ${material.fileName}, ${formatBytes(material.sizeBytes)}` : ""}
            </p>
            {material.description && <p className="mt-1 text-sm text-muted-foreground">{material.description}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {material.type === "TEXT" && (
            <Button variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? "Hide" : "Read"}
            </Button>
          )}
          {material.url && (
            <Button variant="outline" size="sm" asChild>
              <a href={material.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open
              </a>
            </Button>
          )}
          {material.fileName && <DownloadButton path={`/api/v1/materials/${material.id}/download-url`} label="Open file" />}
          {readOnly ? null : done ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="size-3.5" /> Completed
            </Badge>
          ) : (
            <ActionButton size="sm" path={`/api/v1/materials/${material.id}/complete`} success="Marked as completed">
              Mark as completed
            </ActionButton>
          )}
        </div>
      </div>
      {open && material.content && <div className="mt-4 whitespace-pre-wrap break-words rounded-md bg-muted/40 p-4 text-sm leading-relaxed">{material.content}</div>}
    </li>
  );
}
