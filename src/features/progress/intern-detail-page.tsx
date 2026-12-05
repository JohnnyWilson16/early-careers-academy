import type { Actor } from "@/server/authorization/actor";
import { getInternAnalytics } from "@/server/services/analytics-service";
import { loadOr404 } from "@/lib/auth/page-guard";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { InternReport } from "./intern-report";

export async function InternDetailPage({ actor, internId, backHref, submissionHref }: { actor: Actor; internId: string; backHref: string; submissionHref: (id: string) => string }) {
  const data = await loadOr404(() => getInternAnalytics(actor, internId));
  return (
    <>
      <PageHeader
        title={data.intern.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {data.intern.email} <StatusBadge status={data.intern.status} /> {data.cohorts.map((c) => c.name).join(", ")}
          </span>
        }
        back={{ href: backHref, label: "Back" }}
      />
      <InternReport data={data} submissionHref={submissionHref} />
    </>
  );
}
