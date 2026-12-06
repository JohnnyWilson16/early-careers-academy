import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { createAssignment, getAssignment, listAssignments, updateAssignment } from "@/server/services/assignment-service";
import { removeCohortMember } from "@/server/services/cohort-service";
import { createSubmission, getSubmission, listSubmissions } from "@/server/services/submission-service";
import { evaluateSubmission, startReview } from "@/server/services/evaluation-service";
import { createWorld, publishedAssignment, type World } from "./helpers/world";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});

const page = { limit: 50 };

describe("assignment submissions", () => {
  it("lets an intern submit once and blocks a second submission", async () => {
    const a = await publishedAssignment(w);
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "My answer", fileIds: [] });
    expect(s.version).toBe(1);
    expect(s.status).toBe("SUBMITTED");
    expect(s.isLate).toBe(false);
    await expect(createSubmission(w.actors.internA, a.id, { textResponse: "Again", fileIds: [] })).rejects.toMatchObject({ status: 409 });
  });

  it("keeps the version history across a revision request", async () => {
    const a = await publishedAssignment(w);
    const v1 = await createSubmission(w.actors.internA, a.id, { textResponse: "Draft", fileIds: [] });
    await startReview(w.actors.mentor, v1.id);
    await evaluateSubmission(w.actors.mentor, v1.id, { decision: "REVISION_REQUESTED", feedback: "Add tests." });
    const v2 = await createSubmission(w.actors.internA, a.id, { textResponse: "Final", fileIds: [] });
    expect(v2.version).toBe(2);
    const view = await getSubmission(w.actors.internA, v2.id);
    expect(view.history.map((h) => h.version)).toEqual([2, 1]);
    expect(view.history.find((h) => h.version === 1)?.evaluation?.feedback).toBe("Add tests.");
    const old = await prisma.assignmentSubmission.findUniqueOrThrow({ where: { id: v1.id } });
    expect(old.isLatest).toBe(false);
    expect(old.textResponse).toBe("Draft");
  });

  it("refuses a late submission unless the assignment allows it", async () => {
    const strict = await publishedAssignment(w);
    const lenient = await publishedAssignment(w, { allowLateSubmissions: true });
    const past = new Date(Date.now() - 3600_000);
    await prisma.assignment.updateMany({ where: { id: { in: [strict.id, lenient.id] } }, data: { dueAt: past } });
    await expect(createSubmission(w.actors.internA, strict.id, { textResponse: "x", fileIds: [] })).rejects.toMatchObject({ status: 409 });
    const late = await createSubmission(w.actors.internA, lenient.id, { textResponse: "x", fileIds: [] });
    expect(late.isLate).toBe(true);
  });

  it("refuses formats the assignment does not accept", async () => {
    const a = await publishedAssignment(w, { allowText: true, allowUrl: false });
    await expect(createSubmission(w.actors.internA, a.id, { url: "https://example.com", fileIds: [] })).rejects.toMatchObject({ status: 422 });
    await expect(createSubmission(w.actors.internA, a.id, { fileIds: [] })).rejects.toMatchObject({ status: 422 });
  });

  it("refuses an assignment for another cohort", async () => {
    const a = await publishedAssignment(w);
    await expect(createSubmission(w.actors.internC, a.id, { textResponse: "x", fileIds: [] })).rejects.toMatchObject({ status: 404 });
    await expect(getAssignment(w.actors.internC, a.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a draft assignment", async () => {
    const draft = await createAssignment(w.actors.trainer, {
      moduleId: w.module.id,
      cohortId: w.cohortA.id,
      title: "Draft",
      instructions: "x",
      dueAt: new Date(Date.now() + 86400_000),
      maxMarks: 10,
      allowText: true,
    });
    await expect(createSubmission(w.actors.internA, draft.id, { textResponse: "x", fileIds: [] })).rejects.toMatchObject({ status: 404 });
  });

  it("does not let an intern read another intern's submission", async () => {
    const a = await publishedAssignment(w);
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "private", fileIds: [] });
    await expect(getSubmission(w.actors.internB, s.id)).rejects.toMatchObject({ status: 404 });
    const listed = await listSubmissions(w.actors.internB, { scope: "all" }, page);
    expect(listed.items.some((x) => x.id === s.id)).toBe(false);
  });
});

describe("evaluation", () => {
  it("rejects a score above the maximum", async () => {
    const a = await publishedAssignment(w, { maxMarks: 20 });
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await expect(evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: 21, feedback: "ok" })).rejects.toMatchObject({ status: 422 });
    await expect(evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: -1, feedback: "ok" })).rejects.toMatchObject({ status: 422 });
    await expect(evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: null, feedback: "ok" })).rejects.toMatchObject({ status: 422 });
  });

  it("records the evaluation, notifies the intern and blocks a second evaluation", async () => {
    const a = await publishedAssignment(w, { maxMarks: 20 });
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: 18, feedback: "Good work." });
    const row = await prisma.assignmentSubmission.findUniqueOrThrow({ where: { id: s.id }, include: { evaluation: true } });
    expect(row.status).toBe("ACCEPTED");
    expect(row.evaluation?.score).toBe(18);
    const note = await prisma.notification.findFirst({ where: { userId: w.actors.internA.userId, type: "EVALUATION_COMPLETED", link: { contains: a.id } } });
    expect(note).not.toBeNull();
    await expect(evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: 10, feedback: "again" })).rejects.toMatchObject({ status: 409 });
  });

  it("does not let a mentor from another cohort evaluate", async () => {
    const a = await publishedAssignment(w);
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await expect(evaluateSubmission(w.actors.mentorB, s.id, { decision: "ACCEPTED", score: 5, feedback: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(getSubmission(w.actors.mentorB, s.id)).rejects.toMatchObject({ status: 404 });
  });

  it("limits evaluation to the named evaluator when one is set", async () => {
    const a = await publishedAssignment(w, { evaluatorId: w.actors.trainer.userId });
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    // The cohort mentor is not the named evaluator.
    await expect(evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: 5, feedback: "x" })).rejects.toMatchObject({ status: 404 });
    await evaluateSubmission(w.actors.trainer, s.id, { decision: "ACCEPTED", score: 5, feedback: "x" });
  });

  it("does not let an intern evaluate", async () => {
    const a = await publishedAssignment(w);
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await expect(evaluateSubmission(w.actors.internA, s.id, { decision: "ACCEPTED", score: 20, feedback: "x" })).rejects.toMatchObject({ status: 403 });
  });

  it("locks max marks after an evaluation exists", async () => {
    const a = await publishedAssignment(w, { maxMarks: 20 });
    const s = await createSubmission(w.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await evaluateSubmission(w.actors.mentor, s.id, { decision: "ACCEPTED", score: 15, feedback: "x" });
    await expect(updateAssignment(w.actors.trainer, a.id, { maxMarks: 10 })).rejects.toMatchObject({ status: 409 });
  });

  it("does not let a trainer from another cohort create an assignment for this cohort", async () => {
    await expect(
      createAssignment(w.actors.trainerB, {
        moduleId: w.module.id,
        cohortId: w.cohortA.id,
        title: "x",
        instructions: "x",
        dueAt: new Date(Date.now() + 86400_000),
        maxMarks: 10,
        allowText: true,
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("cohort scope on assignments", () => {
  it("a cohort filter does not widen a trainer's scope", async () => {
    const w2 = await createWorld();
    await prisma.programCohort.create({ data: { programId: w2.program.id, cohortId: w2.cohortB.id } });
    const other = await createAssignment(w2.actors.admin, {
      moduleId: w2.module.id,
      cohortId: w2.cohortB.id,
      title: "Cohort B only",
      instructions: "Private to cohort B.",
      dueAt: new Date(Date.now() + 86_400_000),
      maxMarks: 10,
      allowText: true,
    });
    // The trainer trains cohort A only.
    const asked = await listAssignments(w2.actors.trainer, page, { cohortId: w2.cohortB.id });
    expect(asked.items.map((a) => a.id)).not.toContain(other.id);
    expect(asked.items).toHaveLength(0);
    // An administrator still filters by any cohort.
    const admin = await listAssignments(w2.actors.admin, page, { cohortId: w2.cohortB.id });
    expect(admin.items.map((a) => a.id)).toContain(other.id);
  });

  it("removing a staff member from the cohort ends their evaluator access", async () => {
    const w2 = await createWorld();
    const a = await publishedAssignment(w2, { evaluatorId: w2.actors.trainer.userId });
    const s = await createSubmission(w2.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    await removeCohortMember(w2.actors.admin, w2.cohortA.id, w2.actors.trainer.userId);
    await expect(getSubmission(w2.actors.trainer, s.id)).rejects.toMatchObject({ status: 404 });
    await expect(evaluateSubmission(w2.actors.trainer, s.id, { decision: "ACCEPTED", score: 5, feedback: "ok" })).rejects.toMatchObject({ status: 404 });
    // The assignment falls back to "any cohort mentor reviews".
    await evaluateSubmission(w2.actors.mentor, s.id, { decision: "ACCEPTED", score: 5, feedback: "ok" });
  });
});
