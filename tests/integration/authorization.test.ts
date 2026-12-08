import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { inviteUser, listUsers, setUserStatus, updateUser } from "@/server/services/user-service";
import { addCohortMembers, getCohort, listCohorts } from "@/server/services/cohort-service";
import { createProgram, getInternProgram, getProgramForManage, getProgramForStaff, listPrograms, updateProgram } from "@/server/services/program-service";
import { getInternProgress } from "@/server/services/progress-service";
import { getMaterialDownloadUrl } from "@/server/services/material-service";
import { exportCohortReportCsv, getAdminAnalytics, getCohortReport } from "@/server/services/analytics-service";
import { listAuditLogs } from "@/server/services/settings-service";
import { createWorld, type World } from "./helpers/world";

let w: World;
let other: World;
beforeAll(async () => {
  w = await createWorld();
  other = await createWorld();
});

const page = { limit: 50 };

describe("role permissions", () => {
  it("only admins manage users", async () => {
    for (const actor of [w.actors.trainer, w.actors.mentor, w.actors.internA]) {
      await expect(inviteUser(actor, { name: "X", email: `x-${Math.random()}@test.local`, role: "INTERN" })).rejects.toMatchObject({ status: 403 });
      await expect(setUserStatus(actor, w.actors.internB.userId, "DEACTIVATED")).rejects.toMatchObject({ status: 403 });
    }
    await expect(listUsers(w.actors.internA, {}, page)).rejects.toMatchObject({ status: 403 });
  });

  it("an intern cannot read analytics or audit logs", async () => {
    await expect(getAdminAnalytics(w.actors.internA)).rejects.toMatchObject({ status: 403 });
    await expect(getCohortReport(w.actors.internA, w.cohortA.id)).rejects.toMatchObject({ status: 403 });
    await expect(exportCohortReportCsv(w.actors.internA, w.cohortA.id)).rejects.toMatchObject({ status: 403 });
    await expect(listAuditLogs(w.actors.trainer, page)).rejects.toMatchObject({ status: 403 });
  });

  it("an intern cannot create programs or promote themselves", async () => {
    await expect(createProgram(w.actors.internA, { title: "Mine" })).rejects.toMatchObject({ status: 403 });
    await expect(updateUser(w.actors.internA, w.actors.internA.userId, { roles: ["ADMIN"] })).rejects.toMatchObject({ status: 403 });
  });

  it("an admin cannot remove their own admin role or deactivate themselves", async () => {
    await expect(updateUser(w.actors.admin, w.actors.admin.userId, { roles: ["TRAINER"] })).rejects.toBeTruthy();
    await expect(setUserStatus(w.actors.admin, w.actors.admin.userId, "DEACTIVATED")).rejects.toBeTruthy();
  });
});

describe("cohort scope", () => {
  it("a trainer sees only cohorts they train", async () => {
    const list = await listCohorts(w.actors.trainer, page);
    const ids = list.items.map((c) => c.id);
    expect(ids).toContain(w.cohortA.id);
    expect(ids).not.toContain(w.cohortB.id);
    await expect(getCohort(w.actors.trainer, w.cohortB.id)).rejects.toMatchObject({ status: 404 });
    await expect(getCohortReport(w.actors.trainer, w.cohortB.id)).rejects.toMatchObject({ status: 404 });
  });

  it("a mentor can view interns in their cohort only", async () => {
    await expect(getInternProgress(w.actors.mentor, w.actors.internA.userId)).resolves.toBeTruthy();
    await expect(getInternProgress(w.actors.mentor, w.actors.internC.userId)).rejects.toMatchObject({ status: 404 });
    await expect(getInternProgress(w.actors.mentorB, w.actors.internA.userId)).rejects.toMatchObject({ status: 404 });
  });

  it("an intern can view only their own progress", async () => {
    await expect(getInternProgress(w.actors.internA, w.actors.internA.userId)).resolves.toBeTruthy();
    await expect(getInternProgress(w.actors.internA, w.actors.internB.userId)).rejects.toMatchObject({ status: 404 });
  });

  it("a trainer cannot manage another trainer's program", async () => {
    await expect(getProgramForManage(w.actors.trainerB, w.program.id)).rejects.toMatchObject({ status: 404 });
    await expect(updateProgram(w.actors.trainerB, w.program.id, { title: "Hijack" })).rejects.toMatchObject({ status: 404 });
  });

  it("an intern cannot open a program that is not assigned to their cohort", async () => {
    await expect(getInternProgram(w.actors.internA, w.program.id)).resolves.toBeTruthy();
    await expect(getInternProgram(w.actors.internC, w.program.id)).rejects.toMatchObject({ status: 404 });
  });

  it("an intern cannot see unpublished modules", async () => {
    const hidden = await prisma.module.create({ data: { programId: w.program.id, title: "Hidden", position: 9, isPublished: false } });
    const program = await getInternProgram(w.actors.internA, w.program.id);
    expect(JSON.stringify(program)).not.toContain(hidden.id);
  });

  it("a mentor reads the published content of programs in their cohorts, and nothing else", async () => {
    const mk = (title: string, isPublished: boolean, uploadStatus: "PENDING" | null = null) =>
      prisma.learningMaterial.create({
        data: { moduleId: w.module.id, title, type: "TEXT", position: 50, isPublished, content: `${title} body`, uploadStatus, storageKey: `key-${title}-${w.module.id}`, createdById: w.actors.trainer.userId },
      });
    const [shown, draft, pending, hiddenModule] = await Promise.all([
      mk("Shown", true),
      mk("Draft", false),
      mk("Pending", true, "PENDING"),
      prisma.module.create({ data: { programId: w.program.id, title: "Mentor hidden module", position: 8, isPublished: false } }),
    ]);

    const program = await getProgramForStaff(w.actors.mentor, w.program.id);
    const json = JSON.stringify(program);
    expect(json).toContain(shown.id);
    expect(json).not.toContain(draft.id);
    expect(json).not.toContain(pending.id);
    expect(json).not.toContain(hiddenModule.id);
    expect(json).not.toContain("storageKey");

    const list = await listPrograms(w.actors.mentor, page, "PUBLISHED");
    expect(list.items.map((p) => p.id)).toEqual([w.program.id]);

    // A mentor of another cohort, and a draft program, get "not found".
    await expect(getProgramForStaff(w.actors.mentorB, w.program.id)).rejects.toMatchObject({ status: 404 });
    const draftProgram = await prisma.program.create({
      data: { organizationId: w.org.id, title: "Draft program", status: "DRAFT", createdById: w.actors.trainer.userId, cohorts: { create: { cohortId: w.cohortA.id } } },
    });
    await expect(getProgramForStaff(w.actors.mentor, draftProgram.id)).rejects.toMatchObject({ status: 404 });

    // Files follow the same rule: a published file in a published module, for a mentor of the cohort.
    const file = (moduleId: string, title: string) =>
      prisma.learningMaterial.create({
        data: { moduleId, title, type: "PDF", position: 60, isPublished: true, uploadStatus: "READY", fileName: `${title}.pdf`, storageKey: `file-${title}-${moduleId}`, createdById: w.actors.trainer.userId },
      });
    const [openFile, fileInHiddenModule] = await Promise.all([file(w.module.id, "open"), file(hiddenModule.id, "hidden")]);
    await expect(getMaterialDownloadUrl(w.actors.mentor, openFile.id)).resolves.toHaveProperty("url");
    await expect(getMaterialDownloadUrl(w.actors.mentorB, openFile.id)).rejects.toMatchObject({ status: 404 });
    await expect(getMaterialDownloadUrl(w.actors.mentor, fileInHiddenModule.id)).rejects.toMatchObject({ status: 404 });
  });

  it("a trainer cannot add members to a cohort they do not train", async () => {
    await expect(addCohortMembers(w.actors.trainer, w.cohortB.id, { userIds: [w.actors.internA.userId], role: "INTERN" })).rejects.toBeTruthy();
  });
});

describe("organization isolation", () => {
  it("staff cannot reach records in another organization", async () => {
    await expect(getCohort(w.actors.admin, other.cohortA.id)).rejects.toMatchObject({ status: 404 });
    await expect(getInternProgress(w.actors.admin, other.actors.internA.userId)).rejects.toMatchObject({ status: 404 });
    await expect(getProgramForManage(w.actors.admin, other.program.id)).rejects.toMatchObject({ status: 404 });
    const users = await listUsers(w.actors.admin, {}, page);
    expect(users.items.some((u) => u.id === other.actors.internA.userId)).toBe(false);
  });
});
