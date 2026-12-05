import { withApi, parseId } from "@/server/http/api-handler";
import { exportCohortReportCsv } from "@/server/services/analytics-service";

/** CSV download of a cohort assessment report. */
export const GET = withApi(
  async ({ actor, params }) => {
    const { csv, fileName } = await exportCohortReportCsv(actor, parseId(params.id, "Cohort"));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  },
  { permission: "reports:export", rateLimit: { name: "export", max: 30, windowSeconds: 600 } },
);
