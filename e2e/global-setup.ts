import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { E2E_DATABASE_URL, e2eEnv } from "./env";

/** Resets the end-to-end database, seeds RBAC and demo data, and prepares the storage bucket. */
export default async function globalSetup() {
  if (!/e2e|test/i.test(new URL(E2E_DATABASE_URL).pathname)) {
    throw new Error("Refusing to reset a database whose name does not contain 'e2e' or 'test'.");
  }
  const env: NodeJS.ProcessEnv = { ...process.env, ...e2eEnv, NODE_ENV: "development" as const };
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env, stdio: "inherit" });
  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (rows.length) await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} CASCADE`);
  } finally {
    await client.end();
  }
  execFileSync("npx", ["prisma", "db", "seed"], { env, stdio: "inherit" });
  execFileSync("npx", ["tsx", "scripts/storage-init.ts"], { env, stdio: "inherit" });
}
