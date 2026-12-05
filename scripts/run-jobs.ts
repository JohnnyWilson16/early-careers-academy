/**
 * Scheduled job entry point. Run every 5 minutes from cron / ECS scheduled task / Kubernetes CronJob:
 *   npm run jobs:run
 */
import "dotenv/config";
import { runAllJobs } from "@/server/jobs/run-jobs";
import { prisma } from "@/lib/database/prisma";

runAllJobs()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(JSON.stringify({ level: "error", msg: "jobs.failed", err: String(err) }));
    await prisma.$disconnect();
    process.exit(1);
  });
