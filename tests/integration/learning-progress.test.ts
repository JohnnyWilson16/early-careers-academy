import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { completeMaterial, createLinkOrTextMaterial, getMaterialDownloadUrl, listModuleMaterials, requestMaterialUpload } from "@/server/services/material-service";
import { getMyProgress } from "@/server/services/progress-service";
import { startAttempt, submitAttempt } from "@/server/services/quiz-attempt-service";
import { createSubmission } from "@/server/services/submission-service";
import { evaluateSubmission } from "@/server/services/evaluation-service";
import { createWorld, publishedAssignment, publishedQuiz, type World } from "./helpers/world";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});

describe("materials", () => {
  it("lets the trainer add a material and the intern complete it", async () => {
    const m = await createLinkOrTextMaterial(w.actors.trainer, w.module.id, { type: "TEXT", title: "Read me", content: "Hello" });
    const list = await listModuleMaterials(w.actors.internA, w.module.id);
    expect(list.map((x) => x.id)).toContain(m.id);
    await completeMaterial(w.actors.internA, m.id);
    await completeMaterial(w.actors.internA, m.id); // idempotent
    expect(await prisma.materialProgress.count({ where: { materialId: m.id, userId: w.actors.internA.userId } })).toBe(1);
  });

  it("hides materials from interns outside the program's cohorts", async () => {
    await expect(listModuleMaterials(w.actors.internC, w.module.id)).rejects.toMatchObject({ status: 404 });
  });

  it("does not let an intern create materials", async () => {
    await expect(createLinkOrTextMaterial(w.actors.internA, w.module.id, { type: "TEXT", title: "x", content: "x" })).rejects.toMatchObject({ status: 403 });
  });

  it("does not serve a file that never finished uploading", async () => {
    const { materialId } = await requestMaterialUpload(w.actors.trainer, {
      moduleId: w.module.id,
      title: "Slides",
      fileName: "slides.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1000,
    });
    // Unconfirmed upload: interns must not see it.
    const list = await listModuleMaterials(w.actors.internA, w.module.id);
    expect(list.map((x) => x.id)).not.toContain(materialId);
    await expect(getMaterialDownloadUrl(w.actors.internA, materialId)).rejects.toBeTruthy();
  });

  it("refuses file types that are not allowed", async () => {
    await expect(
      requestMaterialUpload(w.actors.trainer, { moduleId: w.module.id, title: "x", fileName: "run.exe", mimeType: "application/x-msdownload", sizeBytes: 10 }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe("progress", () => {
  it("counts materials, quizzes and accepted assignments with equal weight", async () => {
    const fresh = await createWorld();
    const m = await createLinkOrTextMaterial(fresh.actors.trainer, fresh.module.id, { type: "TEXT", title: "T", content: "c" });
    const quiz = await publishedQuiz(fresh);
    const a = await publishedAssignment(fresh);

    let p = await getMyProgress(fresh.actors.internA);
    expect(p.totalItems).toBe(3);
    expect(p.completedItems).toBe(0);
    expect(p.completion).toBe(0);

    await completeMaterial(fresh.actors.internA, m.id);
    const { attempt } = await startAttempt(fresh.actors.internA, quiz.id);
    await submitAttempt(fresh.actors.internA, attempt.id);
    p = await getMyProgress(fresh.actors.internA);
    expect(p.completedItems).toBe(2);
    expect(p.completion).toBeCloseTo(66.7, 1);
    expect(p.quizAverage).toBe(0);

    const s = await createSubmission(fresh.actors.internA, a.id, { textResponse: "x", fileIds: [] });
    p = await getMyProgress(fresh.actors.internA);
    expect(p.completedItems).toBe(2); // submitted but not yet accepted

    await evaluateSubmission(fresh.actors.mentor, s.id, { decision: "ACCEPTED", score: 15, feedback: "ok" });
    p = await getMyProgress(fresh.actors.internA);
    expect(p.completedItems).toBe(3);
    expect(p.completion).toBe(100);
    expect(p.assignmentAverage).toBe(75);

    // Another intern's progress is unaffected.
    const other = await getMyProgress(fresh.actors.internB);
    expect(other.completedItems).toBe(0);
  });
});
