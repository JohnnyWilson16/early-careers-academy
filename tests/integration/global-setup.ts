import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { TEST_DATABASE_URL, testEnv } from "../setup/test-env";

/** Applies migrations to the test database and removes rows from earlier runs. */
export default async function setup() {
  if (!/test/i.test(new URL(TEST_DATABASE_URL).pathname)) {
    throw new Error("Refusing to run integration tests: the database name must contain 'test'.");
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, ...testEnv },
    stdio: "inherit",
  });
  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (rows.length) {
      await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await client.end();
  }
}
