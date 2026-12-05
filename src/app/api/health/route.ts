import { prisma } from "@/lib/database/prisma";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** Liveness and database readiness for load balancers and container health checks. No auth, no details. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logger.error("health.database_unavailable", { err });
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
