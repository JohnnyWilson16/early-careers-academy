import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/utils/format";

type Variant = "default" | "mark" | "neutral" | "success" | "warning" | "danger" | "info";

const MAP: Record<string, Variant> = {
  ACTIVE: "success",
  INVITED: "info",
  DEACTIVATED: "neutral",
  PLANNED: "info",
  COMPLETED: "neutral",
  ARCHIVED: "neutral",
  DRAFT: "neutral",
  PUBLISHED: "success",
  NOT_SUBMITTED: "neutral",
  SUBMITTED: "info",
  UNDER_REVIEW: "warning",
  REVISION_REQUESTED: "mark",
  ACCEPTED: "mark",
  IN_PROGRESS: "warning",
  AUTO_SUBMITTED: "info",
  PENDING: "warning",
  READY: "success",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant={MAP[status] ?? "neutral"}>{humanize(status)}</Badge>;
}
