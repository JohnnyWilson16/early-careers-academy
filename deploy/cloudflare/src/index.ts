import { Container, getRandom } from "@cloudflare/containers";

interface Env {
  APP: DurableObjectNamespace<AppContainer>;
  // vars
  APP_URL: string;
  STORAGE_DRIVER: string;
  S3_BUCKET: string;
  S3_REGION: string;
  S3_ENDPOINT: string;
  S3_FORCE_PATH_STYLE: string;
  EMAIL_DRIVER: string;
  LOG_LEVEL: string;
  SESSION_MAX_AGE_HOURS: string;
  INVITATION_TTL_HOURS: string;
  MAX_UPLOAD_MB: string;
  SIGNED_URL_TTL_SECONDS: string;
  CONTAINER_INSTANCES: string;
  // secrets
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  S3_ACCESS_KEY_ID: string;
  S3_SECRET_ACCESS_KEY: string;
  JOBS_SECRET: string;
}

/** Passes the Worker's vars and secrets to the Next.js server as process environment. */
function containerEnv(env: Env): Record<string, string> {
  return {
    NODE_ENV: "production",
    PORT: "3000",
    HOSTNAME: "0.0.0.0",
    DATABASE_URL: env.DATABASE_URL,
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: env.APP_URL,
    APP_URL: env.APP_URL,
    STORAGE_DRIVER: env.STORAGE_DRIVER,
    S3_BUCKET: env.S3_BUCKET,
    S3_REGION: env.S3_REGION,
    S3_ENDPOINT: env.S3_ENDPOINT,
    S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE,
    S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY,
    EMAIL_DRIVER: env.EMAIL_DRIVER,
    LOG_LEVEL: env.LOG_LEVEL,
    SESSION_MAX_AGE_HOURS: env.SESSION_MAX_AGE_HOURS,
    INVITATION_TTL_HOURS: env.INVITATION_TTL_HOURS,
    MAX_UPLOAD_MB: env.MAX_UPLOAD_MB,
    SIGNED_URL_TTL_SECONDS: env.SIGNED_URL_TTL_SECONDS,
    JOBS_SECRET: env.JOBS_SECRET,
  };
}

export class AppContainer extends Container<Env> {
  defaultPort = 3000;
  // Keep the server warm between requests. The app keeps no state on disk or in memory.
  sleepAfter = "30m";
  pingEndpoint = "localhost/api/health";

  constructor(ctx: DurableObjectState<Env>, env: Env) {
    super(ctx, env);
    this.envVars = containerEnv(env);
  }
}

function instanceCount(env: Env): number {
  const n = Number(env.CONTAINER_INSTANCES);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Rate limits use the client IP. Replace any client-sent value with the address Cloudflare saw.
    const headers = new Headers(request.headers);
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) headers.set("x-forwarded-for", ip);
    else headers.delete("x-forwarded-for");
    headers.set("x-forwarded-proto", "https");
    const container = await getRandom(env.APP, instanceCount(env));
    return container.fetch(new Request(request, { headers }));
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const container = await getRandom(env.APP, instanceCount(env));
    const run = container
      .fetch(
        new Request(`${env.APP_URL}/api/internal/jobs`, {
          method: "POST",
          headers: { authorization: `Bearer ${env.JOBS_SECRET}` },
        }),
      )
      .then(async (res) => {
        if (!res.ok) console.error(JSON.stringify({ level: "error", msg: "jobs.http_failed", status: res.status, body: await res.text() }));
      });
    ctx.waitUntil(run);
  },
} satisfies ExportedHandler<Env>;
