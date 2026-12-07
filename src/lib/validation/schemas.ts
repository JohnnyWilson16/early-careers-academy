import { z } from "zod";

/** Request schemas shared by client forms and server handlers. */

const trimmed = (min: number, max: number) =>
  z.string().trim().min(min, `Enter at least ${min} characters.`).max(max, `Use ${max} characters or fewer.`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v ? v : null));
const isoDate = z.coerce.date({ error: "Enter a valid date." });
/** Optional date from a form field: an empty input clears the value (null). */
const optionalDate = z
  .union([z.literal(""), z.null(), isoDate])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === "" || v === null ? null : v));
/** Optional reference from a <select>: the empty "none" option becomes null. */
const optionalUuid = z
  .union([z.literal(""), z.string().uuid()])
  .optional()
  .nullable()
  .transform((v) => (v === undefined ? undefined : v || null));
/** Optional enum filter from a query string or <select>: an empty value means "no filter". */
const enumFilter = <const T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(""), z.enum(values)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? undefined : (v as T[number])));
/** Optional filter from a query string: an empty value means "no filter". */
const uuidFilter = z
  .union([z.literal(""), z.string().uuid()])
  .optional()
  .transform((v) => v || undefined);
const httpsUrl = z
  .string()
  .trim()
  .url()
  .max(2000)
  .refine((v) => v.startsWith("https://"), "Use an https:// link.");

export const roleKeySchema = z.enum(["ADMIN", "TRAINER", "MENTOR", "INTERN"]);

// ── Profile & users ──
export const updateProfileSchema = z.object({
  name: trimmed(2, 120),
  title: optionalText(120),
  phone: optionalText(40),
});

export const inviteUserSchema = z.object({
  name: trimmed(2, 120),
  email: z.string().trim().toLowerCase().email().max(254),
  role: roleKeySchema,
  cohortId: optionalUuid,
});

export const updateUserSchema = z.object({
  name: trimmed(2, 120).optional(),
  title: optionalText(120),
  roles: z.array(roleKeySchema).min(1).max(4).optional(),
});

export const userStatusSchema = z.object({ status: z.enum(["ACTIVE", "DEACTIVATED"]) });

export const userListQuerySchema = z.object({
  role: enumFilter(["ADMIN", "TRAINER", "MENTOR", "INTERN"]),
  status: enumFilter(["INVITED", "ACTIVE", "DEACTIVATED"]),
  q: z.string().trim().max(100).optional(),
});

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: z.string().min(10, "Use at least 10 characters.").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

// ── Cohorts ──
const cohortBase = z.object({
  name: trimmed(3, 120),
  description: optionalText(2000),
  startDate: isoDate,
  endDate: isoDate,
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED"]),
});
// Defaults belong to the create schemas only: Zod 4 keeps .default() through .partial(),
// so a default on the base would reset the field on every partial update.
export const createCohortSchema = cohortBase.extend({ status: cohortBase.shape.status.default("PLANNED") }).refine((v) => v.endDate >= v.startDate, {
  path: ["endDate"],
  message: "End date must be on or after the start date.",
});
export const updateCohortSchema = cohortBase.partial().refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
  path: ["endDate"],
  message: "End date must be on or after the start date.",
});
export const addCohortMembersSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(200),
  role: z.enum(["INTERN", "TRAINER", "MENTOR"]),
});
export const cohortProgramSchema = z.object({ programId: z.string().uuid() });

// ── Programs & modules ──
export const createProgramSchema = z.object({ title: trimmed(3, 160), description: optionalText(4000) });
export const updateProgramSchema = z.object({
  title: trimmed(3, 160).optional(),
  description: optionalText(4000),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
});
export const createModuleSchema = z.object({
  title: trimmed(2, 160),
  description: optionalText(4000),
  availableFrom: optionalDate,
});
export const updateModuleSchema = z.object({
  title: trimmed(2, 160).optional(),
  description: optionalText(4000),
  availableFrom: optionalDate,
  isPublished: z.boolean().optional(),
  position: z.number().int().min(0).max(10_000).optional(),
});

// ── Materials ──
export const createLinkMaterialSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("VIDEO_LINK"), title: trimmed(2, 200), description: optionalText(2000), url: httpsUrl }),
  z.object({ type: z.literal("EXTERNAL_LINK"), title: trimmed(2, 200), description: optionalText(2000), url: httpsUrl }),
  z.object({ type: z.literal("TEXT"), title: trimmed(2, 200), description: optionalText(2000), content: trimmed(1, 50_000) }),
]);
export const materialUploadUrlSchema = z.object({
  moduleId: z.string().uuid(),
  title: trimmed(2, 200),
  description: optionalText(2000),
  fileName: trimmed(1, 255),
  mimeType: trimmed(3, 150),
  sizeBytes: z.number().int().positive(),
});
export const updateMaterialSchema = z.object({
  title: trimmed(2, 200).optional(),
  description: optionalText(2000),
  isPublished: z.boolean().optional(),
});

// ── Quizzes ──
export const questionInputSchema = z
  .object({
    type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE"]),
    prompt: trimmed(3, 2000),
    marks: z.number().int().min(1).max(100),
    options: z
      .array(z.object({ label: trimmed(1, 500), isCorrect: z.boolean() }))
      .min(2, "Add at least two options.")
      .max(10),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (q.type === "SINGLE_CHOICE" && correct !== 1) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "A single-choice question needs exactly one correct option." });
    }
    if (q.type === "MULTIPLE_CHOICE" && correct < 1) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Mark at least one correct option." });
    }
  });

const quizSettings = z.object({
  title: trimmed(3, 200),
  description: optionalText(2000),
  instructions: optionalText(4000),
  passingPercent: z.number().int().min(0).max(100),
  timeLimitMinutes: z.number().int().min(1).max(600),
  maxAttempts: z.number().int().min(1).max(20),
  availableFrom: optionalDate,
  availableUntil: optionalDate,
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  resultVisibility: z.enum(["IMMEDIATE", "AFTER_CLOSE", "HIDDEN"]),
  showCorrectAnswers: z.boolean(),
});
export const createQuizSchema = quizSettings
  .extend({
    shuffleQuestions: quizSettings.shape.shuffleQuestions.default(false),
    shuffleOptions: quizSettings.shape.shuffleOptions.default(false),
    resultVisibility: quizSettings.shape.resultVisibility.default("IMMEDIATE"),
    showCorrectAnswers: quizSettings.shape.showCorrectAnswers.default(false),
    moduleId: z.string().uuid(),
    questions: z.array(questionInputSchema).max(200).default([]),
  })
  .refine((v) => !v.availableFrom || !v.availableUntil || v.availableUntil > v.availableFrom, {
    path: ["availableUntil"],
    message: "Close time must be after open time.",
  });
export const updateQuizSchema = quizSettings
  .partial()
  .extend({ questions: z.array(questionInputSchema).max(200).optional() });
export const saveAnswersSchema = z.object({
  answers: z
    .array(z.object({ questionId: z.string().uuid(), selectedOptionIds: z.array(z.string().uuid()).max(10) }))
    .min(1)
    .max(200),
});

// ── Assignments & submissions ──
const assignmentBase = z.object({
  title: trimmed(3, 200),
  description: optionalText(2000),
  instructions: trimmed(3, 20_000),
  dueAt: isoDate,
  maxMarks: z.number().int().min(1).max(1000),
  allowText: z.boolean(),
  allowUrl: z.boolean(),
  allowFile: z.boolean(),
  allowLateSubmissions: z.boolean(),
  evaluatorId: optionalUuid,
});
export const createAssignmentSchema = assignmentBase
  .extend({ allowLateSubmissions: assignmentBase.shape.allowLateSubmissions.default(false), moduleId: z.string().uuid(), cohortId: z.string().uuid() })
  .refine((v) => v.allowText || v.allowUrl || v.allowFile, {
    path: ["allowText"],
    message: "Allow at least one submission format.",
  });
export const updateAssignmentSchema = assignmentBase
  .partial()
  .extend({ status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional() });
export const fileUploadRequestSchema = z.object({
  fileName: trimmed(1, 255),
  mimeType: trimmed(3, 150),
  sizeBytes: z.number().int().positive(),
});
export const createSubmissionSchema = z.object({
  textResponse: optionalText(50_000),
  url: httpsUrl.optional().nullable(),
  fileIds: z.array(z.string().uuid()).max(10).default([]),
});
export const evaluationSchema = z.object({
  decision: z.enum(["ACCEPTED", "REVISION_REQUESTED"]),
  score: z.number().int().min(0).optional().nullable(),
  feedback: trimmed(3, 10_000),
});
export const submissionListQuerySchema = z.object({
  status: enumFilter(["SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED", "ACCEPTED"]),
  cohortId: uuidFilter,
  assignmentId: uuidFilter,
  internId: uuidFilter,
  scope: z.enum(["review", "mine", "all"]).default("all"),
});

// ── Announcements & settings ──
export const createAnnouncementSchema = z.object({
  title: trimmed(3, 200),
  body: trimmed(3, 10_000),
  cohortId: optionalUuid,
});
export const updateSettingsSchema = z.object({ name: trimmed(2, 120) });
