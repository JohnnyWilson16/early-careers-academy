interface Env {
  APP_URL: string;
  JOBS_SECRET: string;
}

// A free-tier app server can sleep. The first request after a sleep can take about a minute.
const TIMEOUT_MS = 120_000;

async function runJobs(env: Env): Promise<void> {
  const url = new URL("/api/internal/jobs", env.APP_URL);
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${env.JOBS_SECRET}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await res.text();
  if (!res.ok) {
    // A thrown error marks the cron run as failed in the Cloudflare dashboard.
    throw new Error(`jobs request failed: HTTP ${res.status} ${body.slice(0, 500)}`);
  }
  console.log(JSON.stringify({ level: "info", msg: "jobs.ok", body: body.slice(0, 500) }));
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runJobs(env));
  },
} satisfies ExportedHandler<Env>;
