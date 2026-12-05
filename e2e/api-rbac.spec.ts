import { expect, test, type APIRequestContext } from "@playwright/test";
import { anonymousApi, apiAs, browserContext, data, signInUi } from "./helpers";

/**
 * Role restrictions verified with direct HTTP requests that bypass the UI.
 * Uses the development seed: AI/ML cohort (trainer, mentor, intern, intern2, intern3) and
 * Web cohort (trainer2, mentor2, intern4).
 */

interface Page<T> {
  items: T[];
}
type Row = { id: string; name?: string; title?: string; email?: string };

let admin: APIRequestContext;
let trainer: APIRequestContext;
let trainer2: APIRequestContext;
let mentor: APIRequestContext;
let mentor2: APIRequestContext;
let intern: APIRequestContext;
let intern4: APIRequestContext;
const ids: Record<string, string> = {};

test.beforeAll(async () => {
  admin = await apiAs("admin@demo.local");
  trainer = await apiAs("trainer@demo.local");
  trainer2 = await apiAs("trainer2@demo.local");
  mentor = await apiAs("mentor@demo.local");
  mentor2 = await apiAs("mentor2@demo.local");
  intern = await apiAs("intern@demo.local");
  intern4 = await apiAs("intern4@demo.local");

  const cohorts = await data<Page<Row>>(await admin.get("/api/v1/cohorts"));
  ids.aiCohort = cohorts.items.find((c) => c.name?.startsWith("AI/ML"))!.id;
  const users = await data<Page<Row>>(await admin.get("/api/v1/users?limit=100"));
  ids.intern2 = users.items.find((u) => u.email === "intern2@demo.local")!.id;
  ids.intern = users.items.find((u) => u.email === "intern@demo.local")!.id;
  const programs = await data<Page<Row>>(await admin.get("/api/v1/programs"));
  ids.program = programs.items.find((p) => p.title === "Python for Software Engineering")!.id;
  const program = await data<{ modules: Row[] }>(await admin.get(`/api/v1/programs/${ids.program}`));
  ids.module = program.modules[0]!.id;
  const materials = await data<Row[]>(await admin.get(`/api/v1/modules/${ids.module}/materials`));
  ids.material = materials[0]!.id;
  const quizzes = await data<Page<Row>>(await admin.get("/api/v1/quizzes"));
  ids.quiz = quizzes.items.find((q) => q.title === "Python Fundamentals Check")!.id;
  const subs = await data<Page<{ id: string; intern: { id: string } }>>(await admin.get("/api/v1/submissions?scope=all"));
  ids.intern2Submission = subs.items.find((s) => s.intern.id === ids.intern2)!.id;
});

test.afterAll(async () => {
  for (const c of [admin, trainer, trainer2, mentor, mentor2, intern, intern4]) await c?.dispose();
});

test("unauthenticated requests are rejected", async () => {
  const anon = await anonymousApi();
  for (const path of ["/api/v1/me", "/api/v1/users", "/api/v1/progress/me", `/api/v1/materials/${ids.material}/download-url`]) {
    const res = await anon.get(path);
    expect(res.status(), path).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBeTruthy();
    expect(body.error.requestId).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/at .*\.(js|ts):\d+/); // no stack traces
  }
  expect((await anon.post("/api/v1/cohorts", { data: {} })).status()).toBe(401);
  await anon.dispose();
});

test("cross-site writes are rejected", async () => {
  const res = await admin.post("/api/v1/cohorts", {
    headers: { Origin: "https://evil.example" },
    data: { name: "CSRF", startDate: "2027-01-01", endDate: "2027-02-01" },
  });
  expect(res.status()).toBe(403);
});

test("an intern cannot use admin, trainer or mentor endpoints", async () => {
  const forbidden: [string, string, unknown?][] = [
    ["GET", "/api/v1/users"],
    ["POST", "/api/v1/users/invitations", { name: "X", email: "x@demo.local", role: "INTERN" }],
    ["GET", "/api/v1/analytics/admin"],
    ["GET", "/api/v1/audit-logs"],
    ["POST", "/api/v1/programs", { title: "My program" }],
    ["POST", "/api/v1/cohorts", { name: "Mine", startDate: "2027-01-01", endDate: "2027-02-01" }],
    ["GET", `/api/v1/reports/cohorts/${ids.aiCohort}`],
    ["PATCH", `/api/v1/submissions/${ids.intern2Submission}/evaluation`, { decision: "ACCEPTED", score: 20, feedback: "Self-graded" }],
    ["PATCH", "/api/v1/settings", { name: "Hacked" }],
  ];
  for (const [method, path, body] of forbidden) {
    const res = await intern.fetch(path, { method, data: body });
    expect(res.status(), `${method} ${path}`).toBe(403);
  }
});

test("an intern cannot read another intern's records", async () => {
  expect((await intern.get(`/api/v1/progress/interns/${ids.intern2}`)).status()).toBe(404);
  expect((await intern.get(`/api/v1/analytics/interns/${ids.intern2}`)).status()).not.toBe(200);
  expect((await intern.get(`/api/v1/submissions/${ids.intern2Submission}`)).status()).toBe(404);
  expect((await intern.get(`/api/v1/users/${ids.intern2}`)).status()).toBe(403);
  const mine = await data<Page<{ id: string }>>(await intern.get("/api/v1/submissions?scope=all"));
  expect(mine.items.map((s) => s.id)).not.toContain(ids.intern2Submission);
});

test("an intern cannot promote themselves", async () => {
  const res = await intern.patch(`/api/v1/users/${ids.intern}`, { data: { roles: ["ADMIN"] } });
  expect(res.status()).toBe(403);
  const me = await data<{ roles: string[] }>(await intern.get("/api/v1/me"));
  expect(me.roles).toEqual(["INTERN"]);
});

test("an intern outside the cohort cannot reach the program or its materials", async () => {
  expect((await intern4.get(`/api/v1/programs/${ids.program}`)).status()).toBe(404);
  expect((await intern4.get(`/api/v1/modules/${ids.module}/materials`)).status()).toBe(404);
  expect((await intern4.get(`/api/v1/materials/${ids.material}/download-url`)).status()).toBe(404);
  expect((await intern4.post(`/api/v1/materials/${ids.material}/complete`)).status()).toBe(404);
  expect((await intern4.post(`/api/v1/quizzes/${ids.quiz}/attempts`)).status()).toBe(404);
});

test("quiz answers are not exposed to interns before submission", async () => {
  const quiz = await intern.get(`/api/v1/quizzes/${ids.quiz}`);
  expect(quiz.status()).toBe(200);
  expect(await quiz.text()).not.toContain("isCorrect");
});

test("a trainer cannot reach another trainer's cohort or admin functions", async () => {
  expect((await trainer2.get(`/api/v1/cohorts/${ids.aiCohort}`)).status()).toBe(404);
  expect((await trainer2.get(`/api/v1/analytics/cohorts/${ids.aiCohort}`)).status()).toBe(404);
  expect((await trainer2.patch(`/api/v1/programs/${ids.program}`, { data: { title: "Hijacked" } })).status()).toBe(404);
  expect((await trainer.get("/api/v1/audit-logs")).status()).toBe(403);
  expect((await trainer.patch(`/api/v1/users/${ids.intern2}/status`, { data: { status: "DEACTIVATED" } })).status()).toBe(403);
});

test("a mentor cannot publish content or evaluate outside their cohort", async () => {
  expect((await mentor.post("/api/v1/programs", { data: { title: "Mentor program" } })).status()).toBe(403);
  expect((await mentor.post(`/api/v1/quizzes/${ids.quiz}/publish`)).status()).toBe(403);
  expect((await mentor.patch("/api/v1/settings", { data: { name: "x" } })).status()).toBe(403);
  const res = await mentor2.patch(`/api/v1/submissions/${ids.intern2Submission}/evaluation`, {
    data: { decision: "ACCEPTED", score: 10, feedback: "Not my intern" },
  });
  expect(res.status()).toBe(404);
});

test("invalid ids and invalid bodies return clean errors", async () => {
  expect((await admin.get("/api/v1/cohorts/not-a-uuid")).status()).toBe(404);
  const res = await admin.post("/api/v1/cohorts", { data: { name: "" } });
  expect(res.status()).toBe(422);
  const body = await res.json();
  expect(body.error.code).toBe("VALIDATION_ERROR");
});

test("an intern who opens an admin page is sent to their own dashboard", async ({ browser }) => {
  const ctx = await browserContext(browser);
  const page = await ctx.newPage();
  await signInUi(page, "intern@demo.local");
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/intern$/);
  await page.goto("/mentor/reviews");
  await expect(page).toHaveURL(/\/intern$/);
  await ctx.close();
});

test("a signed-out visitor is sent to the login page", async ({ browser }) => {
  const ctx = await browserContext(browser);
  const page = await ctx.newPage();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
  await ctx.close();
});

test("sign-in is rate limited per client", async () => {
  const anon = await anonymousApi();
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) {
    const res = await anon.post("/api/auth/sign-in/email", { data: { email: "admin@demo.local", password: "wrong-password" } });
    statuses.push(res.status());
  }
  expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
  expect(statuses.at(-1)).toBe(429);
  await anon.dispose();
});
