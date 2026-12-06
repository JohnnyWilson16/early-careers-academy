import "server-only";
import { randomUUID } from "node:crypto";
import { ZodError, type z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { env } from "@/lib/config/env";
import { clientIpFromHeaders } from "@/lib/http/client-ip";
import { logger } from "@/lib/logger";
import { getActorFromHeaders, type Actor } from "@/server/authorization/actor";
import { requireAnyPermission } from "@/server/authorization/guards";
import type { PermissionKey } from "@/server/authorization/permissions";
import { AppError, BadRequestError, ForbiddenError, RateLimitError, UnauthenticatedError } from "@/server/errors/app-error";
import { enforceRateLimit } from "./rate-limit";

type Params = Record<string, string | string[] | undefined>;

interface HandlerContext {
  req: Request;
  actor: Actor;
  params: Record<string, string>;
  requestId: string;
}

interface Options {
  /**
   * Coarse permission gate, checked before the body is parsed so unauthorized callers get 403
   * rather than validation details. Services still enforce permissions and resource scope.
   */
  permission?: PermissionKey | PermissionKey[];
  /** Optional per-user rate limit for sensitive endpoints. */
  rateLimit?: { name: string; max: number; windowSeconds: number };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** CSRF defence for cookie-authenticated, state-changing requests: require a same-origin request. */
function assertSameOrigin(req: Request) {
  if (SAFE_METHODS.has(req.method)) return;
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") throw new ForbiddenError("Cross-site request rejected.");
  const origin = req.headers.get("origin");
  if (!origin) {
    if (fetchSite) return; // modern browser that sent same-origin fetch metadata
    throw new ForbiddenError("Missing Origin header.");
  }
  const allowed = new Set([new URL(req.url).origin]);
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  if (!allowed.has(origin)) throw new ForbiddenError("Cross-origin request rejected.");
}

export function errorResponse(err: unknown, requestId: string): Response {
  if (err instanceof AppError) {
    const headers: Record<string, string> = {};
    if (err instanceof RateLimitError) headers["Retry-After"] = String(err.retryAfterSeconds);
    return Response.json(
      { error: { code: err.code, message: err.message, details: err.details, requestId } },
      { status: err.status, headers },
    );
  }
  if (err instanceof ZodError) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "The request contains invalid fields.",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          requestId,
        },
      },
      { status: 422 },
    );
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return Response.json(
        { error: { code: "CONFLICT", message: "A record with these values already exists.", requestId } },
        { status: 409 },
      );
    }
    if (err.code === "P2025") {
      return Response.json({ error: { code: "NOT_FOUND", message: "Resource not found.", requestId } }, { status: 404 });
    }
  }
  logger.error("api.unhandled_error", { requestId, err });
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Try again later.", requestId } },
    { status: 500 },
  );
}

/**
 * Wraps every protected /api/v1 handler: CSRF check, authentication, optional rate limit,
 * consistent JSON envelope, and centralized error mapping.
 */
export function withApi<R>(
  handler: (ctx: HandlerContext) => Promise<R>,
  options: Options = {},
): (req: Request, ctx: { params: Promise<Params> }) => Promise<Response> {
  return async (req, routeCtx) => {
    const requestId = randomUUID();
    try {
      assertSameOrigin(req);
      const actor = await getActorFromHeaders(req.headers);
      if (!actor) throw new UnauthenticatedError();
      if (options.permission) {
        requireAnyPermission(actor, Array.isArray(options.permission) ? options.permission : [options.permission]);
      }
      if (options.rateLimit) {
        const { name, max, windowSeconds } = options.rateLimit;
        await enforceRateLimit(`${name}:${actor.userId}`, max, windowSeconds);
      }
      const raw = (await routeCtx?.params) ?? {};
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw)) if (typeof v === "string") params[k] = v;
      const result = await handler({ req, actor, params, requestId });
      if (result instanceof Response) return result;
      const status = req.method === "POST" ? 201 : 200;
      return Response.json({ data: result ?? null }, { status, headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}

/** Parses a JSON body with a Zod schema. Malformed JSON becomes a 400. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new BadRequestError("Request body must be valid JSON.");
  }
  return schema.parse(body);
}

export function parseQuery<S extends z.ZodType>(req: Request, schema: S): z.infer<S> {
  const url = new URL(req.url);
  return schema.parse(Object.fromEntries(url.searchParams.entries()));
}

export function parseId(value: string | undefined, label = "Resource"): string {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!value || !uuid.test(value)) throw new AppError("NOT_FOUND", 404, `${label} not found.`);
  return value;
}

interface PublicContext {
  req: Request;
  params: Record<string, string>;
  requestId: string;
  ip: string;
}

/** For the few unauthenticated endpoints (invitation acceptance). Same CSRF, rate limit and error rules. */
export function withPublicApi<R>(
  handler: (ctx: PublicContext) => Promise<R>,
  options: { rateLimit: { name: string; max: number; windowSeconds: number } },
): (req: Request, ctx: { params: Promise<Params> }) => Promise<Response> {
  return async (req, routeCtx) => {
    const requestId = randomUUID();
    try {
      assertSameOrigin(req);
      const ip = clientIpFromHeaders(req.headers, env().CLIENT_IP_HEADER) ?? "unknown";
      const { name, max, windowSeconds } = options.rateLimit;
      await enforceRateLimit(`${name}:${ip}`, max, windowSeconds);
      const raw = (await routeCtx?.params) ?? {};
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw)) if (typeof v === "string") params[k] = v;
      const result = await handler({ req, params, requestId, ip });
      if (result instanceof Response) return result;
      return Response.json({ data: result ?? null }, { status: 200, headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}
