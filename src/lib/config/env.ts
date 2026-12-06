import "server-only";
import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    BETTER_AUTH_URL: z.string().url(),
    APP_URL: z.string().url(),
    SESSION_MAX_AGE_HOURS: z.coerce.number().int().positive().default(12),
    INVITATION_TTL_HOURS: z.coerce.number().int().positive().default(72),
    STORAGE_DRIVER: z.enum(["s3", "local"]).default("local"),
    STORAGE_SIGNING_SECRET: z.string().min(32).optional(),
    LOCAL_STORAGE_DIR: z.string().default(".data/uploads"),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().default("auto"),
    S3_ENDPOINT: z.string().url().optional(),
    S3_PUBLIC_ENDPOINT: z.string().url().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_FORCE_PATH_STYLE: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
    SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    EMAIL_DRIVER: z.enum(["console", "none"]).default("console"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
    /** Bearer token for POST /api/internal/jobs (scheduler on platforms without a job runner). Unset = endpoint off. */
    JOBS_SECRET: z.string().min(32).optional(),
    /** Header that holds the client IP for rate limits. Set it to the header your edge proxy overwrites. */
    CLIENT_IP_HEADER: z
      .string()
      .regex(/^[A-Za-z0-9-]+$/, "CLIENT_IP_HEADER must be a header name")
      .default("x-forwarded-for")
      .transform((v) => v.toLowerCase()),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === "s3") {
      for (const key of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when STORAGE_DRIVER=s3` });
      }
    }
    if (env.STORAGE_DRIVER === "local") {
      if (env.NODE_ENV === "production") {
        ctx.addIssue({ code: "custom", path: ["STORAGE_DRIVER"], message: "The local storage driver is for development and tests only" });
      }
      if (!env.STORAGE_SIGNING_SECRET) {
        ctx.addIssue({ code: "custom", path: ["STORAGE_SIGNING_SECRET"], message: "STORAGE_SIGNING_SECRET is required when STORAGE_DRIVER=local" });
      }
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated server configuration. Fails fast with a readable message when a variable is missing. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cached = parsed.data;
  return cached;
}
