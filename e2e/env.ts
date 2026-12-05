/** Environment for the end-to-end server. Test-only values, not secrets. */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://itp:itp_local_password@localhost:5432/itp_e2e";

export const e2eEnv: Record<string, string> = {
  DATABASE_URL: E2E_DATABASE_URL,
  BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-000001",
  BETTER_AUTH_URL: E2E_BASE_URL,
  APP_URL: E2E_BASE_URL,
  // `next start` runs with NODE_ENV=production, which requires real S3-compatible storage.
  STORAGE_DRIVER: "s3",
  S3_BUCKET: process.env.E2E_S3_BUCKET ?? "itp-e2e",
  S3_REGION: process.env.E2E_S3_REGION ?? "us-east-1",
  S3_ENDPOINT: process.env.E2E_S3_ENDPOINT ?? "http://localhost:9000",
  S3_FORCE_PATH_STYLE: "true",
  S3_ACCESS_KEY_ID: process.env.E2E_S3_ACCESS_KEY_ID ?? "itp-local-access",
  S3_SECRET_ACCESS_KEY: process.env.E2E_S3_SECRET_ACCESS_KEY ?? "itp-local-secret-key",
  EMAIL_DRIVER: "console",
  LOG_LEVEL: "warn",
  SEED_DEMO_PASSWORD: "Demo-Password-2026",
};

export const DEMO_PASSWORD = e2eEnv.SEED_DEMO_PASSWORD!;
