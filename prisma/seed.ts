/**
 * Seed script.
 * - Always: roles, permissions, role–permission matrix.
 * - Development only: a demo organization with users for all four roles and realistic training data.
 *   Refuses to create demo users when NODE_ENV=production.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, Prisma } from "../src/generated/prisma/client";
import { seedRbac } from "./rbac";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const DEMO_SLUG = "northwind-demo";
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "Demo-Password-2026";

const day = 24 * 60 * 60 * 1000;
const at = (offsetDays: number) => new Date(Date.now() + offsetDays * day);

async function createUser(orgId: string, name: string, email: string, roleKey: string, title: string, passwordHash: string) {
  const role = await prisma.role.findUniqueOrThrow({ where: { key: roleKey } });
  return prisma.user.create({
    data: {
      organizationId: orgId,
      name,
      email,
      title,
      status: "ACTIVE",
      emailVerified: true,
      roles: { create: { roleId: role.id } },
      accounts: { create: { providerId: "credential", accountId: email, password: passwordHash } },
    },
  });
}

async function seedDemo() {
  const existing = await prisma.organization.findUnique({ where: { slug: DEMO_SLUG } });
  if (existing) {
    console.log("Demo organization already exists. Skipping demo data. Run `npm run db:reset` for a clean database.");
    return;
  }
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const org = await prisma.organization.create({ data: { name: "Northwind Labs", slug: DEMO_SLUG } });
  const accountFix = async (userId: string) => prisma.account.updateMany({ where: { userId }, data: { accountId: userId } });

  const admin = await createUser(org.id, "Asha Raman", "admin@demo.local", "ADMIN", "Head of Talent", passwordHash);
  const trainer = await createUser(org.id, "Daniel Okafor", "trainer@demo.local", "TRAINER", "Senior Engineer, Training Lead", passwordHash);
  const mentor = await createUser(org.id, "Maya Fernandes", "mentor@demo.local", "MENTOR", "Staff Engineer", passwordHash);
  const trainer2 = await createUser(org.id, "Kenji Watanabe", "trainer2@demo.local", "TRAINER", "Frontend Lead", passwordHash);
  const mentor2 = await createUser(org.id, "Sofia Almeida", "mentor2@demo.local", "MENTOR", "Product Engineer", passwordHash);
  const internA = await createUser(org.id, "Priya Nair", "intern@demo.local", "INTERN", "AI/ML Intern", passwordHash);
  const internB = await createUser(org.id, "Lucas Martin", "intern2@demo.local", "INTERN", "AI/ML Intern", passwordHash);
  const internC = await createUser(org.id, "Amara Diallo", "intern3@demo.local", "INTERN", "AI/ML Intern", passwordHash);
  const internD = await createUser(org.id, "Tomás Herrera", "intern4@demo.local", "INTERN", "Web Platform Intern", passwordHash);
  for (const u of [admin, trainer, mentor, trainer2, mentor2, internA, internB, internC, internD]) await accountFix(u.id);

  const aiCohort = await prisma.cohort.create({
    data: {
      organizationId: org.id,
      name: "AI/ML Interns - December 2026",
      description: "Six-week program covering Python engineering, ML basics and a capstone.",
      status: "ACTIVE",
      startDate: new Date("2026-12-01"),
      endDate: new Date("2027-01-15"),
      members: {
        create: [
          { userId: internA.id, role: "INTERN" },
          { userId: internB.id, role: "INTERN" },
          { userId: internC.id, role: "INTERN" },
          { userId: trainer.id, role: "TRAINER" },
          { userId: mentor.id, role: "MENTOR" },
        ],
      },
    },
  });
  const webCohort = await prisma.cohort.create({
    data: {
      organizationId: org.id,
      name: "Web Platform Interns - January 2027",
      status: "PLANNED",
      startDate: new Date("2027-01-10"),
      endDate: new Date("2027-03-01"),
      members: {
        create: [
          { userId: internD.id, role: "INTERN" },
          { userId: trainer2.id, role: "TRAINER" },
          { userId: mentor2.id, role: "MENTOR" },
        ],
      },
    },
  });

  const program = await prisma.program.create({
    data: {
      organizationId: org.id,
      title: "Python for Software Engineering",
      description: "Write clean, tested Python the way our engineering teams do.",
      status: "PUBLISHED",
      publishedAt: at(-5),
      createdById: trainer.id,
      cohorts: { create: { cohortId: aiCohort.id } },
    },
  });
  const m1 = await prisma.module.create({
    data: { programId: program.id, title: "Python Fundamentals", description: "Syntax, types, control flow and functions.", position: 0, isPublished: true },
  });
  const m2 = await prisma.module.create({
    data: { programId: program.id, title: "Object-Oriented Programming", description: "Classes, composition and protocols.", position: 1, isPublished: true },
  });
  const mat1 = await prisma.learningMaterial.create({
    data: {
      moduleId: m1.id,
      title: "Variables and data types",
      type: "TEXT",
      content:
        "Python has dynamic typing but strong types.\n\nCore built-in types:\n- int, float, bool\n- str\n- list, tuple, dict, set\n\nPractice: write a function that counts word frequencies in a string and returns a dict.",
      position: 0,
      isPublished: true,
      publishedAt: at(-5),
      createdById: trainer.id,
    },
  });
  await prisma.learningMaterial.create({
    data: {
      moduleId: m1.id,
      title: "Python official tutorial",
      type: "EXTERNAL_LINK",
      url: "https://docs.python.org/3/tutorial/",
      position: 1,
      isPublished: true,
      publishedAt: at(-5),
      createdById: trainer.id,
    },
  });
  await prisma.learningMaterial.create({
    data: {
      moduleId: m2.id,
      title: "OOP practical examples",
      type: "TEXT",
      content: "Prefer composition over inheritance.\n\nExample: a Notifier class that receives a Transport object instead of subclassing EmailNotifier and SmsNotifier.",
      position: 0,
      isPublished: true,
      publishedAt: at(-3),
      createdById: trainer.id,
    },
  });

  const quiz = await prisma.quiz.create({
    data: {
      organizationId: org.id,
      moduleId: m1.id,
      title: "Python Fundamentals Check",
      description: "Short check on types and control flow.",
      instructions: "Answer all questions. You have 15 minutes. Multiple-answer questions score only when every correct option is selected.",
      status: "PUBLISHED",
      passingPercent: 60,
      timeLimitMinutes: 15,
      maxAttempts: 2,
      shuffleQuestions: true,
      shuffleOptions: true,
      resultVisibility: "IMMEDIATE",
      showCorrectAnswers: true,
      createdById: trainer.id,
      publishedAt: at(-4),
    },
  });
  const qDefs: { type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE"; prompt: string; marks: number; options: [string, boolean][] }[] = [
    { type: "SINGLE_CHOICE", prompt: "What is the type of the expression 3 / 2 in Python 3?", marks: 2, options: [["int", false], ["float", true], ["str", false]] },
    { type: "MULTIPLE_CHOICE", prompt: "Which of these types are mutable?", marks: 3, options: [["list", true], ["tuple", false], ["dict", true], ["str", false]] },
    { type: "SINGLE_CHOICE", prompt: "Which keyword defines a function?", marks: 1, options: [["func", false], ["def", true], ["lambda", false]] },
    { type: "SINGLE_CHOICE", prompt: "What does len({'a': 1, 'b': 2}) return?", marks: 2, options: [["1", false], ["2", true], ["4", false]] },
  ];
  const questions: Prisma.QuestionGetPayload<{ include: { options: true } }>[] = [];
  for (const [i, q] of qDefs.entries()) {
    questions.push(
      await prisma.question.create({
        data: {
          quizId: quiz.id,
          type: q.type,
          prompt: q.prompt,
          marks: q.marks,
          position: i,
          options: { create: q.options.map(([label, isCorrect], j) => ({ label, isCorrect, position: j })) },
        },
        include: { options: true },
      }),
    );
  }

  const assignment = await prisma.assignment.create({
    data: {
      organizationId: org.id,
      moduleId: m1.id,
      cohortId: aiCohort.id,
      title: "Word frequency CLI",
      description: "Build a small command-line tool.",
      instructions:
        "Write a Python CLI that reads a text file and prints the 10 most frequent words.\n\nRequirements:\n1. Ignore case and punctuation.\n2. Include unit tests.\n3. Submit a link to your repository and a short note on your design.",
      status: "PUBLISHED",
      dueAt: at(7),
      maxMarks: 20,
      allowText: true,
      allowUrl: true,
      allowFile: true,
      evaluatorId: null,
      createdById: trainer.id,
      publishedAt: at(-4),
    },
  });
  await prisma.assignment.create({
    data: {
      organizationId: org.id,
      moduleId: m2.id,
      cohortId: aiCohort.id,
      title: "Refactor to composition",
      instructions: "Refactor the provided Notifier hierarchy to use composition. Explain trade-offs in 200 words.",
      status: "PUBLISHED",
      dueAt: at(14),
      maxMarks: 10,
      allowText: true,
      allowUrl: true,
      allowFile: false,
      createdById: trainer.id,
      publishedAt: at(-2),
    },
  });

  // Realistic activity for intern A: material done, one quiz attempt, one evaluated submission.
  await prisma.materialProgress.create({ data: { materialId: mat1.id, userId: internA.id, completedAt: at(-3) } });
  const startedAt = at(-2);
  const attempt = await prisma.quizAttempt.create({
    data: {
      quizId: quiz.id,
      userId: internA.id,
      attemptNumber: 1,
      status: "SUBMITTED",
      startedAt,
      expiresAt: new Date(startedAt.getTime() + 15 * 60_000),
      submittedAt: new Date(startedAt.getTime() + 9 * 60_000),
      layout: { questions: questions.map((q) => ({ id: q.id, options: q.options.map((o) => o.id) })) } as Prisma.InputJsonValue,
      maxScore: 8,
      score: 5,
      percentage: new Prisma.Decimal(62.5),
      passed: true,
    },
  });
  // Answers: q1 and q2 correct (2 + 3 marks), q3 and q4 wrong => 5 / 8 = 62.5% (pass mark 60%).
  const pick = (qi: number, labels: string[]) => questions[qi]!.options.filter((o) => labels.includes(o.label)).map((o) => o.id);
  const answers = [
    { q: 0, sel: ["float"], ok: true, marks: 2 },
    { q: 1, sel: ["list", "dict"], ok: true, marks: 3 },
    { q: 2, sel: ["lambda"], ok: false, marks: 0 },
    { q: 3, sel: ["4"], ok: false, marks: 0 },
  ];
  for (const a of answers) {
    await prisma.quizAnswer.create({
      data: { attemptId: attempt.id, questionId: questions[a.q]!.id, selectedOptionIds: pick(a.q, a.sel), isCorrect: a.ok, marksAwarded: a.marks },
    });
  }

  const sub = await prisma.assignmentSubmission.create({
    data: {
      assignmentId: assignment.id,
      internId: internA.id,
      version: 1,
      status: "ACCEPTED",
      textResponse: "I used collections.Counter with a regex tokenizer. Tests cover punctuation and case folding.",
      url: "https://github.com/example/word-freq",
      submittedAt: at(-1),
      isLate: false,
    },
  });
  await prisma.submissionEvaluation.create({
    data: { submissionId: sub.id, evaluatorId: mentor.id, score: 17, decision: "ACCEPTED", feedback: "Clean structure and good tests. Next time, handle Unicode punctuation too.", evaluatedAt: at(-0.5) },
  });
  await prisma.assignmentSubmission.create({
    data: {
      assignmentId: assignment.id,
      internId: internB.id,
      version: 1,
      status: "SUBMITTED",
      textResponse: "Implemented with a dict and str.split. Tests are in tests/test_cli.py.",
      url: "https://github.com/example/wordfreq-lucas",
      submittedAt: at(-0.2),
      isLate: false,
    },
  });

  await prisma.announcement.create({
    data: {
      organizationId: org.id,
      cohortId: aiCohort.id,
      authorId: trainer.id,
      title: "Welcome to the AI/ML cohort",
      body: "Start with Module 1 this week. Office hours are every Thursday at 15:00.",
    },
  });
  await prisma.notification.createMany({
    data: [
      { userId: internA.id, type: "EVALUATION_COMPLETED", title: "Evaluated: Word frequency CLI", body: "Your submission was accepted with 17/20.", link: `/intern/assignments/${assignment.id}` },
      { userId: internB.id, type: "ASSIGNMENT_PUBLISHED", title: "New assignment: Word frequency CLI", body: "Due in 7 days.", link: `/intern/assignments/${assignment.id}` },
    ],
  });
  void webCohort;

  console.log("Demo data created. Sign in with any account below (development only):");
  for (const e of ["admin", "trainer", "mentor", "intern", "intern2", "intern3", "intern4", "trainer2", "mentor2"]) console.log(`  ${e}@demo.local`);
  console.log(`  Password: ${DEMO_PASSWORD}`);
}

async function main() {
  await seedRbac(prisma);
  console.log("Roles and permissions are up to date.");
  if (process.env.NODE_ENV === "production") {
    console.log("NODE_ENV=production: demo users and data are not created.");
    return;
  }
  if (process.env.SEED_DEMO === "false") return;
  await seedDemo();
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
