import { beforeAll, describe, expect, it } from "vitest";

const SECRET = "jobs-secret-for-tests-0000000000000001";
let POST: (req: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.JOBS_SECRET = SECRET;
  ({ POST } = await import("@/app/api/internal/jobs/route"));
});

const call = (auth?: string) =>
  POST(new Request("http://localhost/api/internal/jobs", { method: "POST", headers: auth ? { authorization: auth } : {} }));

describe("POST /api/internal/jobs", () => {
  it("hides itself without the right token", async () => {
    expect((await call()).status).toBe(404);
    expect((await call("Bearer wrong")).status).toBe(404);
  });

  it("runs the jobs with the right token", async () => {
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.attempts).toHaveProperty("finalized");
    expect(body.data.reminders).toBeTruthy();
  });
});
