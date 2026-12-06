import "server-only";
import { prisma } from "@/lib/database/prisma";
import { RateLimitError } from "@/server/errors/app-error";

/**
 * Fixed-window rate limiter backed by PostgreSQL, so limits hold across stateless app instances.
 * Uses one atomic upsert (parameterized tagged template, no string concatenation).
 */
export async function enforceRateLimit(key: string, max: number, windowSeconds: number) {
  if (process.env.NODE_ENV === "test" || (process.env.DISABLE_RATE_LIMIT === "true" && process.env.NODE_ENV !== "production")) return;
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const fullKey = `api:${key}`;
  const rows = await prisma.$queryRaw<{ count: number; last_request: bigint }[]>`
    INSERT INTO rate_limits (id, key, count, last_request)
    VALUES (gen_random_uuid(), ${fullKey}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.last_request < ${windowStart} THEN 1 ELSE rate_limits.count + 1 END,
      last_request = CASE WHEN rate_limits.last_request < ${windowStart} THEN ${now} ELSE rate_limits.last_request END
    RETURNING count, last_request`;
  const row = rows[0];
  if (row && row.count > max) {
    const retry = Math.max(1, Math.ceil((Number(row.last_request) + windowSeconds * 1000 - now) / 1000));
    throw new RateLimitError(retry);
  }
}
