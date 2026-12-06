import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { apiAs, browserContext, data, signInUi } from "./helpers";

/**
 * MVP acceptance workflow (spec section 16), driven through the UI with persisted data.
 * Each role uses its own browser context. Seeded staff accounts: admin, trainer, mentor.
 */

const run = Date.now().toString(36);
const INTERN_NAME = `Nia Okoro ${run}`;
const INTERN_EMAIL = `nia.${run}@demo.local`;
const INTERN_PASSWORD = "Intern-Password-2026";
const COHORT = `Data Interns ${run}`;
const PROGRAM = `Data Engineering Basics ${run}`;
const MODULE_1 = "SQL Fundamentals";
const MODULE_2 = "Data Modelling";
const PDF = path.join(__dirname, "fixtures", "intro-to-python.pdf");
const QUIZ = `SQL Check ${run}`;
const ASSIGNMENT = `Write three queries ${run}`;
const FEEDBACK = "Clear queries. Add an index for the join next time.";

test.describe.configure({ mode: "serial" });

let adminCtx: BrowserContext;
let trainerCtx: BrowserContext;
let mentorCtx: BrowserContext;
let internCtx: BrowserContext;
let admin: Page;
let trainer: Page;
let mentor: Page;
let intern: Page;
let invitationLink = "";
let cohortUrl = "";
let programUrl = "";
let quizUrl = "";
let assignmentUrl = "";

test.beforeAll(async ({ browser }) => {
  adminCtx = await browserContext(browser);
  trainerCtx = await browserContext(browser);
  mentorCtx = await browserContext(browser);
  internCtx = await browserContext(browser);
  admin = await adminCtx.newPage();
  trainer = await trainerCtx.newPage();
  mentor = await mentorCtx.newPage();
  intern = await internCtx.newPage();
});

test.afterAll(async () => {
  for (const c of [adminCtx, trainerCtx, mentorCtx, internCtx]) await c?.close();
});

async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();
}

test("1. Admin logs in", async () => {
  await signInUi(admin, "admin@demo.local");
  await expect(admin).toHaveURL(/\/admin$/);
  await expect(admin.getByRole("heading", { level: 1 })).toBeVisible();
});

test("2. Admin invites an intern", async () => {
  await admin.goto("/admin/users");
  await admin.getByRole("button", { name: "Invite user" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByLabel("Full name").fill(INTERN_NAME);
  await dialog.getByLabel("Work email").fill(INTERN_EMAIL);
  await dialog.getByLabel("Role").selectOption("INTERN");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  const link = dialog.getByLabel("Invitation link");
  await expect(link).toHaveValue(/\/invitation\//);
  invitationLink = await link.inputValue();
  await dialog.getByRole("button", { name: "Done" }).click();

  // The intern activates the account through the one-time link.
  await intern.goto(invitationLink);
  await intern.getByLabel("New password").fill(INTERN_PASSWORD);
  await intern.getByLabel("Confirm password").fill(INTERN_PASSWORD);
  await intern.getByRole("button", { name: "Activate account" }).click();
  await expect(intern).toHaveURL(/\/intern$/);
  // Sign out so step 10 signs in with the new password.
  await internCtx.clearCookies();
});

test("3. Admin creates a cohort", async () => {
  await admin.goto("/admin/cohorts");
  await admin.getByRole("button", { name: "New cohort" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByLabel("Name").fill(COHORT);
  await dialog.getByLabel("Start date").fill("2026-12-01");
  await dialog.getByLabel("End date").fill("2027-02-28");
  await dialog.getByLabel("Status").selectOption("ACTIVE");
  await dialog.getByRole("button", { name: "Create cohort" }).click();
  await toast(admin, "Cohort created");
  // The new cohort opens directly.
  await expect(admin.getByRole("heading", { name: COHORT })).toBeVisible();
  cohortUrl = admin.url();
});

async function addMember(page: Page, role: "interns" | "trainers" | "mentors", name: string) {
  await page.getByRole("button", { name: `Add ${role}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(`Search ${role}`).fill(name);
  await dialog.getByText(name, { exact: false }).first().click();
  await dialog.getByRole("button", { name: /Add 1 selected/ }).click();
  await toast(page, `1 ${role} added`);
}

test("4. Admin adds the intern to the cohort", async () => {
  await addMember(admin, "interns", INTERN_NAME);
  await expect(admin.getByText(INTERN_EMAIL)).toBeVisible();
});

test("5. Admin assigns a trainer and a mentor", async () => {
  await addMember(admin, "trainers", "Daniel Okafor");
  await addMember(admin, "mentors", "Maya Fernandes");
  await expect(admin.getByText("trainer@demo.local")).toBeVisible();
  await expect(admin.getByText("mentor@demo.local")).toBeVisible();
});

test("6. Trainer creates a training program", async () => {
  await signInUi(trainer, "trainer@demo.local");
  await trainer.goto("/trainer/programs");
  await trainer.getByRole("button", { name: "New program" }).click();
  const dialog = trainer.getByRole("dialog");
  await dialog.getByLabel("Title").fill(PROGRAM);
  await dialog.getByLabel("Description").fill("Relational data, SQL and modelling.");
  await dialog.getByRole("button", { name: "Create program" }).click();
  await expect(trainer.getByRole("heading", { name: PROGRAM })).toBeVisible();
  programUrl = trainer.url();
});

test("7. Trainer adds modules", async () => {
  for (const title of [MODULE_1, MODULE_2]) {
    await trainer.getByLabel("New module title").fill(title);
    await trainer.getByRole("button", { name: "Add module" }).click();
    await toast(trainer, "Module added");
    await expect(trainer.getByText(title, { exact: true }).first()).toBeVisible();
  }
});

function moduleCard(page: Page, title: string) {
  return page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

test("8. Trainer uploads a PDF learning material", async () => {
  await moduleCard(trainer, MODULE_1).getByRole("button", { name: "Add material" }).click();
  const dialog = trainer.getByRole("dialog");
  await dialog.getByLabel("Type").selectOption("FILE");
  await dialog.getByLabel("Title (optional, defaults to file name)").fill("Introduction to SQL");
  await dialog.getByLabel("File", { exact: true }).setInputFiles(PDF);
  await dialog.getByRole("button", { name: "Add material" }).click();
  await expect(dialog).toBeHidden();
  await expect(moduleCard(trainer, MODULE_1).getByText("Introduction to SQL")).toBeVisible();
});

test("9. Trainer publishes the program", async () => {
  await trainer.getByRole("button", { name: "Publish program" }).click();
  await toast(trainer, /published/i);
  await expect(trainer.getByRole("button", { name: "Unpublish" })).toBeVisible();

  // Programs reach interns through their cohort. Assigning programs to cohorts is an admin permission.
  await admin.goto(cohortUrl);
  await admin.getByLabel("Program to assign").selectOption({ label: `${PROGRAM} (published)` });
  await admin.getByRole("button", { name: "Assign", exact: true }).click();
  await toast(admin, "Program assigned");
});

test("10. Intern logs in", async () => {
  await signInUi(intern, INTERN_EMAIL, INTERN_PASSWORD);
  await expect(intern).toHaveURL(/\/intern$/);
});

test("11. Intern sees only their assigned program", async () => {
  await intern.goto("/intern/learning");
  await expect(intern.getByRole("link", { name: PROGRAM })).toBeVisible();
  // The seeded program belongs to another cohort.
  await expect(intern.getByText("Python for Software Engineering")).toHaveCount(0);
});

test("12. Intern opens and completes the learning material", async () => {
  await intern.getByRole("link", { name: PROGRAM }).click();
  await intern.getByRole("link", { name: MODULE_1 }).click();
  await expect(intern.getByText("Introduction to SQL")).toBeVisible();

  const downloadPromise = intern.waitForEvent("download");
  await intern.getByRole("button", { name: "Open file" }).click();
  const download = await downloadPromise;
  const file = await download.path();
  expect(readFileSync(file).equals(readFileSync(PDF))).toBe(true);
  // The URL is a short-lived signed URL, not a permanent public link.
  expect(download.url()).toMatch(/X-Amz-Signature=/);
  expect(download.url()).toMatch(/X-Amz-Expires=\d+/);

  await intern.getByRole("button", { name: "Mark as completed" }).click();
  await toast(intern, "Marked as completed");
  await expect(intern.getByText("Completed", { exact: true })).toBeVisible();
});

test("13. Trainer creates and publishes a quiz", async () => {
  await trainer.goto(programUrl);
  await moduleCard(trainer, MODULE_1).getByRole("link", { name: "New quiz" }).click();
  await expect(trainer.getByRole("heading", { name: "New quiz" })).toBeVisible();
  await trainer.waitForLoadState("networkidle");
  await trainer.getByLabel("Title", { exact: true }).fill(QUIZ);
  await trainer.getByLabel("Time limit (minutes)").fill("15");
  await trainer.getByLabel("Maximum attempts").fill("1");
  await trainer.getByLabel("Passing percentage").fill("50");
  await trainer.getByLabel("Result visibility").selectOption("IMMEDIATE");

  // Question 1: single choice, 2 marks.
  await trainer.getByLabel("Prompt").nth(0).fill("Which clause filters rows?");
  await trainer.getByLabel("Marks").nth(0).fill("2");
  await trainer.getByLabel("Option 1 text").nth(0).fill("WHERE");
  await trainer.getByLabel("Option 2 text").nth(0).fill("ORDER BY");

  // Question 2: multiple correct answers, 3 marks.
  await trainer.getByRole("button", { name: "Add question" }).click();
  await trainer.getByLabel("Type").nth(1).selectOption("MULTIPLE_CHOICE");
  await trainer.getByLabel("Prompt").nth(1).fill("Which are aggregate functions?");
  await trainer.getByLabel("Marks").nth(1).fill("3");
  await trainer.getByLabel("Option 1 text").nth(1).fill("COUNT");
  await trainer.getByLabel("Option 2 text").nth(1).fill("UPPER");
  await trainer.getByLabel("Option 2 is correct").nth(1).uncheck();
  await trainer.getByRole("button", { name: "Add option" }).nth(1).click();
  await trainer.getByLabel("Option 3 text").nth(0).fill("SUM");
  await trainer.getByLabel("Option 3 is correct").nth(0).check();

  await trainer.getByRole("button", { name: "Create quiz" }).click();
  await expect(trainer.getByRole("heading", { name: QUIZ })).toBeVisible();
  quizUrl = trainer.url();
  await trainer.getByRole("button", { name: "Publish quiz" }).click();
  await toast(trainer, "Quiz published");
});

test("14. Intern attempts and submits the quiz", async () => {
  await intern.goto("/intern/quizzes");
  await intern.getByRole("link", { name: QUIZ }).click();
  await intern.getByRole("button", { name: "Start quiz" }).click();
  await intern.getByRole("button", { name: "Start the timer" }).click();
  await expect(intern.getByRole("timer")).toBeVisible();

  // Question order is fixed per attempt and may be shuffled, so answer by prompt.
  for (let i = 0; i < 2; i++) {
    const prompt = await intern.locator("fieldset p").first().innerText();
    if (prompt.includes("filters rows")) {
      await intern.getByLabel("WHERE", { exact: true }).check(); // correct: 2 marks
    } else {
      await intern.getByLabel("COUNT", { exact: true }).check(); // incomplete set: 0 marks (all-or-nothing)
    }
    await expect(intern.getByText("Saved", { exact: true })).toBeVisible();
    if (i === 0) await intern.getByRole("button", { name: "Next" }).click();
  }
  await intern.getByRole("button", { name: "Submit quiz" }).click();
  await intern.getByRole("button", { name: "Submit answers" }).click();
  await toast(intern, "Quiz submitted");
});

test("15. The server calculates the score correctly", async () => {
  await expect(intern.getByText("2/5 (40.0%)")).toBeVisible();
  await expect(intern.getByText("Below pass mark (50%)")).toBeVisible();

  // Cross-check the persisted attempt through the API as the trainer.
  const api = await apiAs("trainer@demo.local");
  const quizId = quizUrl.split("/").pop()!;
  const results = await data<{ items: { score: number; maxScore: number; percentage: number; passed: boolean; user: { name: string } }[] }>(
    await api.get(`/api/v1/quizzes/${quizId}/results`),
  );
  const row = results.items.find((r) => r.user.name === INTERN_NAME)!;
  expect(row).toMatchObject({ score: 2, maxScore: 5, passed: false });
  expect(Number(row.percentage)).toBe(40);
  await api.dispose();
});

test("16. Trainer creates an assignment", async () => {
  await trainer.goto(programUrl);
  await moduleCard(trainer, MODULE_1).getByRole("link", { name: "New assignment" }).click();
  await expect(trainer.getByRole("heading", { name: "New assignment" })).toBeVisible();
  await trainer.waitForLoadState("networkidle");
  await trainer.getByLabel("Title").fill(ASSIGNMENT);
  await expect(trainer.getByLabel("Title")).toHaveValue(ASSIGNMENT);
  await trainer.getByLabel("Instructions").fill("Write three SELECT queries against the sample schema.");
  await trainer.getByLabel("Cohort").selectOption({ label: COHORT });
  await trainer.getByLabel("Deadline").fill("2027-01-31T17:00");
  await trainer.getByLabel("Maximum marks").fill("20");
  await trainer.getByRole("button", { name: "Create assignment" }).click();
  await expect(trainer.getByRole("heading", { name: ASSIGNMENT })).toBeVisible();
  assignmentUrl = trainer.url();
  await trainer.getByRole("button", { name: "Publish assignment" }).click();
  await toast(trainer, /published/i);
});

test("17. Intern submits the assignment", async () => {
  await intern.goto("/intern/assignments");
  await intern.getByRole("link", { name: ASSIGNMENT }).click();
  await intern.getByLabel("Your response").fill("SELECT * FROM orders WHERE total > 100;");
  await intern.getByRole("button", { name: "Submit assignment" }).click();
  await toast(intern, "Submission received");
  await expect(intern.getByText("Submitted. Your mentor will review it.")).toBeVisible();
  await expect(intern.getByRole("listitem").filter({ hasText: "Version 1" })).toContainText("Submitted");
});

test("18. Mentor opens the submission", async () => {
  await signInUi(mentor, "mentor@demo.local");
  await mentor.goto("/mentor/reviews");
  await mentor.getByRole("row").filter({ hasText: INTERN_NAME }).getByRole("link").first().click();
  await expect(mentor.getByText("SELECT * FROM orders WHERE total > 100;")).toBeVisible();
  await mentor.getByRole("button", { name: "Start review" }).click();
  await expect(mentor.getByText("Under review").first()).toBeVisible();
});

test("19. Mentor evaluates the work and gives feedback", async () => {
  await mentor.getByLabel("Accept", { exact: true }).check();
  await mentor.getByLabel(/Score \(0–20\)/).fill("18");
  await mentor.getByLabel("Feedback").fill(FEEDBACK);
  await mentor.getByRole("button", { name: "Save evaluation" }).click();
  await toast(mentor, "Submission accepted. The intern was notified.");
});

test("20. Intern sees the marks, status and feedback", async () => {
  await intern.goto(assignmentUrl.replace("/trainer/", "/intern/"));
  await expect(intern.getByText("Accepted").first()).toBeVisible();
  await expect(intern.getByText("18/20", { exact: true })).toBeVisible();
  await expect(intern.getByText("Your submission was accepted.")).toBeVisible();
  await expect(intern.getByText(FEEDBACK)).toBeVisible();
});

test("21. Admin sees accurate cohort and individual progress", async () => {
  const cohortId = cohortUrl.split("/").pop()!;
  await admin.goto(`/admin/analytics/cohorts/${cohortId}`);
  const row = admin.getByRole("row").filter({ hasText: INTERN_NAME });
  // 3 items (1 material, 1 quiz, 1 assignment), all complete. Quiz 40%, assignment 90%.
  await expect(row).toContainText("100%");
  await expect(row).toContainText("40.0%");
  await expect(row).toContainText("90.0%");

  const api = await apiAs("admin@demo.local");
  const report = await data<{ rows: { name: string; completion: number; completedItems: number; totalItems: number; quizAverage: number | null; assignmentAverage: number | null; assignmentsAccepted: number }[] }>(
    await api.get(`/api/v1/analytics/cohorts/${cohortId}`),
  );
  const intern = report.rows.find((i) => i.name === INTERN_NAME)!;
  expect(intern).toMatchObject({ completion: 100, completedItems: 3, totalItems: 3, quizAverage: 40, assignmentAverage: 90, assignmentsAccepted: 1 });

  const csv = await api.get(`/api/v1/reports/cohorts/${cohortId}`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain(INTERN_EMAIL);
  await api.dispose();

  await row.getByRole("link").first().click();
  await expect(admin.getByRole("heading", { name: INTERN_NAME })).toBeVisible();
  await expect(admin.getByText(PROGRAM).first()).toBeVisible();
});
