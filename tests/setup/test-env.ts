/**
 * Environment for integration tests. Uses TEST_DATABASE_URL, never the development database.
 * Values here are test-only and are not secrets.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://itp:itp_local_password@localhost:5432/itp_test";

export const testEnv: Record<string, string> = {
  NODE_ENV: "test",
  DATABASE_URL: TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-0001",
  BETTER_AUTH_URL: "http://localhost:3100",
  APP_URL: "http://localhost:3100",
  STORAGE_DRIVER: "local",
  LOCAL_STORAGE_DIR: ".data/test-uploads",
  STORAGE_SIGNING_SECRET: "test-storage-signing-secret-000000000001",
  EMAIL_DRIVER: "none",
  LOG_LEVEL: "error",
};
