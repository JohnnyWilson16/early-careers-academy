import { describe, expect, it } from "vitest";
import {
  acceptInvitationSchema,
  createCohortSchema,
  createSubmissionSchema,
  evaluationSchema,
  questionInputSchema,
  updateAssignmentSchema,
  updateCohortSchema,
  updateQuizSchema,
} from "@/lib/validation/schemas";

describe("questionInputSchema", () => {
  const base = { prompt: "What is 2+2?", marks: 1 };
  it("needs exactly one correct option for single choice", () => {
    expect(
      questionInputSchema.safeParse({ ...base, type: "SINGLE_CHOICE", options: [{ label: "4", isCorrect: true }, { label: "5", isCorrect: true }] }).success,
    ).toBe(false);
    expect(
      questionInputSchema.safeParse({ ...base, type: "SINGLE_CHOICE", options: [{ label: "4", isCorrect: true }, { label: "5", isCorrect: false }] }).success,
    ).toBe(true);
  });
  it("needs at least two options", () => {
    expect(questionInputSchema.safeParse({ ...base, type: "MULTIPLE_CHOICE", options: [{ label: "4", isCorrect: true }] }).success).toBe(false);
  });
});

describe("acceptInvitationSchema", () => {
  it("refuses short or mismatched passwords", () => {
    const token = "t".repeat(40);
    expect(acceptInvitationSchema.safeParse({ token, password: "short", confirmPassword: "short" }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ token, password: "long-enough-1", confirmPassword: "long-enough-2" }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ token, password: "long-enough-1", confirmPassword: "long-enough-1" }).success).toBe(true);
  });
});

describe("evaluationSchema", () => {
  it("refuses a negative score", () => {
    expect(evaluationSchema.safeParse({ decision: "ACCEPTED", score: -1, feedback: "Good work" }).success).toBe(false);
  });
});

describe("createSubmissionSchema", () => {
  it("accepts only https links", () => {
    expect(createSubmissionSchema.safeParse({ url: "javascript:alert(1)" }).success).toBe(false);
    expect(createSubmissionSchema.safeParse({ url: "https://github.com/x/y" }).success).toBe(true);
  });
});

describe("empty select values", () => {
  it("treat the empty 'none' option as no cohort", async () => {
    const { inviteUserSchema } = await import("@/lib/validation/schemas");
    const r = inviteUserSchema.safeParse({ name: "New Intern", email: "a@b.co", role: "INTERN", cohortId: "" });
    expect(r.success).toBe(true);
    expect(r.success && r.data.cohortId).toBeNull();
  });
  it("treat empty filters as no filter", async () => {
    const { submissionListQuerySchema, userListQuerySchema } = await import("@/lib/validation/schemas");
    expect(submissionListQuerySchema.parse({ status: "", cohortId: "", scope: "review" })).toMatchObject({ status: undefined, cohortId: undefined });
    expect(userListQuerySchema.parse({ role: "", status: "ACTIVE" })).toMatchObject({ role: undefined, status: "ACTIVE" });
  });
});

describe("optional dates", () => {
  it("treat an empty date input as no date", async () => {
    const { createModuleSchema } = await import("@/lib/validation/schemas");
    expect(createModuleSchema.parse({ title: "Module", availableFrom: "" }).availableFrom).toBeNull();
    expect(createModuleSchema.parse({ title: "Module", availableFrom: "2027-01-01T09:00" }).availableFrom).toBeInstanceOf(Date);
    expect(createModuleSchema.safeParse({ title: "Module", availableFrom: "not a date" }).success).toBe(false);
  });
});

describe("update schemas", () => {
  it("change only the fields that the caller sends", () => {
    // A partial update must not reset other settings to their create defaults.
    expect(updateAssignmentSchema.parse({ status: "PUBLISHED" })).toEqual({ status: "PUBLISHED" });
    expect(updateQuizSchema.parse({ title: "New title" })).toEqual({ title: "New title" });
    expect(updateCohortSchema.parse({ name: "New name" })).toEqual({ name: "New name" });
  });
  it("create schemas keep their defaults", () => {
    const cohort = createCohortSchema.parse({ name: "Cohort", startDate: "2026-12-01", endDate: "2027-01-15" });
    expect(cohort.status).toBe("PLANNED");
  });
});
