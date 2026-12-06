import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/config/env";
import { logger } from "@/lib/logger";
import { runAllJobs } from "@/server/jobs/run-jobs";

export const dynamic = "force-dynamic";

function sameSecret(given: string, expected: string): boolean {
  // Compare fixed-length digests so the comparison time does not depend on the input length.
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Runs the scheduled jobs for platforms whose scheduler calls HTTP (for example a Cloudflare
 * Cron Trigger). Off unless JOBS_SECRET is set. Answers 404 for a missing or wrong token.
 */
export async function POST(req: Request) {
  const secret = env().JOBS_SECRET;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !token || !sameSecret(token, secret)) {
    return Response.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
  }
  try {
    const result = await runAllJobs();
    return Response.json({ data: result ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logger.error("jobs.failed", { err });
    return Response.json({ error: { code: "INTERNAL_ERROR", message: "Jobs failed." } }, { status: 500 });
  }
}
