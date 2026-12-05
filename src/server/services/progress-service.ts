import "server-only";
import { prisma } from "@/lib/database/prisma";
import type { Actor } from "@/server/authorization/actor";
import { assertCanViewIntern } from "@/server/authorization/scope";
import { isResultReleased } from "./quiz-scoring";

/**
 * Progress model (documented in docs/architecture.md §7).
 * Completion items per module: published materials, published quizzes, published assignments
 * targeting the intern's cohorts. Each item has equal weight.
 *   material complete   = material_progress row exists
 *   quiz complete       = at least one submitted / auto-submitted attempt
 *   assignment complete = latest submission ACCEPTED
 * Performance is separate: average best quiz percentage, average evaluated assignment percentage.
 */

export interface ModuleProgress {
  id: string;
  title: string;
  position: number;
  totalItems: number;
  completedItems: number;
  completion: number | null;
}

export interface ProgramProgress {
  id: string;
  title: string;
  totalItems: number;
  completedItems: number;
  completion: number;
  modules: ModuleProgress[];
}

export interface InternProgress {
  internId: string;
  programs: ProgramProgress[];
  totalItems: number;
  completedItems: number;
  completion: number;
  quizAverage: number | null;
  quizzesCompleted: number;
  assignmentAverage: number | null;
  assignmentsEvaluated: number;
}

function pct(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 1000) / 10;
}

/**
 * Batch progress for many interns with a fixed number of queries (no N+1).
 * `respectResultVisibility` hides unreleased quiz scores (used for the intern's own view).
 */
export async function computeProgressForInterns(
  organizationId: string,
  internIds: string[],
  options: { respectResultVisibility?: boolean; now?: Date } = {},
): Promise<Map<string, InternProgress>> {
  const now = options.now ?? new Date();
  const result = new Map<string, InternProgress>();
  if (internIds.length === 0) return result;

  const memberships = await prisma.cohortMember.findMany({
    where: { userId: { in: internIds }, role: "INTERN", cohort: { organizationId } },
    select: { userId: true, cohortId: true },
  });
  const cohortIds = [...new Set(memberships.map((m) => m.cohortId))];
  const links = await prisma.programCohort.findMany({
    where: { cohortId: { in: cohortIds }, program: { status: "PUBLISHED", organizationId } },
    select: { cohortId: true, programId: true },
  });
  const programIds = [...new Set(links.map((l) => l.programId))];
  const programs = await prisma.program.findMany({
    where: { id: { in: programIds } },
    select: {
      id: true,
      title: true,
      modules: {
        where: { isPublished: true, OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          position: true,
          materials: { where: { isPublished: true, OR: [{ uploadStatus: null }, { uploadStatus: "READY" }] }, select: { id: true } },
          quizzes: { where: { status: "PUBLISHED" }, select: { id: true, resultVisibility: true, availableUntil: true } },
          assignments: { where: { status: "PUBLISHED" }, select: { id: true, cohortId: true, maxMarks: true } },
        },
      },
    },
  });

  const materialIds = programs.flatMap((p) => p.modules.flatMap((m) => m.materials.map((x) => x.id)));
  const quizIds = programs.flatMap((p) => p.modules.flatMap((m) => m.quizzes.map((x) => x.id)));
  const assignmentIds = programs.flatMap((p) => p.modules.flatMap((m) => m.assignments.map((x) => x.id)));

  const [materialDone, attempts, submissions] = await Promise.all([
    prisma.materialProgress.findMany({ where: { userId: { in: internIds }, materialId: { in: materialIds } }, select: { userId: true, materialId: true } }),
    prisma.quizAttempt.groupBy({
      by: ["userId", "quizId"],
      where: { userId: { in: internIds }, quizId: { in: quizIds }, status: { not: "IN_PROGRESS" } },
      _max: { percentage: true },
    }),
    prisma.assignmentSubmission.findMany({
      where: { internId: { in: internIds }, assignmentId: { in: assignmentIds }, isLatest: true },
      select: { internId: true, assignmentId: true, status: true, evaluation: { select: { score: true } } },
    }),
  ]);

  const materialSet = new Set(materialDone.map((m) => `${m.userId}:${m.materialId}`));
  const bestAttempt = new Map(attempts.map((a) => [`${a.userId}:${a.quizId}`, a._max.percentage === null ? null : Number(a._max.percentage)]));
  const latestSub = new Map(submissions.map((s) => [`${s.internId}:${s.assignmentId}`, s]));
  const quizMeta = new Map(programs.flatMap((p) => p.modules.flatMap((m) => m.quizzes.map((q) => [q.id, q] as const))));
  const assignmentMax = new Map(programs.flatMap((p) => p.modules.flatMap((m) => m.assignments.map((a) => [a.id, a.maxMarks] as const))));

  for (const internId of internIds) {
    const myCohorts = new Set(memberships.filter((m) => m.userId === internId).map((m) => m.cohortId));
    const myPrograms = new Set(links.filter((l) => myCohorts.has(l.cohortId)).map((l) => l.programId));
    const programRows: ProgramProgress[] = [];
    let total = 0;
    let done = 0;
    const quizScores: number[] = [];
    const assignmentScores: number[] = [];

    for (const program of programs.filter((p) => myPrograms.has(p.id))) {
      let pTotal = 0;
      let pDone = 0;
      const modules: ModuleProgress[] = program.modules.map((m) => {
        const assignments = m.assignments.filter((a) => myCohorts.has(a.cohortId));
        const items = m.materials.length + m.quizzes.length + assignments.length;
        let completed = m.materials.filter((x) => materialSet.has(`${internId}:${x.id}`)).length;
        completed += m.quizzes.filter((q) => bestAttempt.has(`${internId}:${q.id}`)).length;
        completed += assignments.filter((a) => latestSub.get(`${internId}:${a.id}`)?.status === "ACCEPTED").length;
        pTotal += items;
        pDone += completed;
        return { id: m.id, title: m.title, position: m.position, totalItems: items, completedItems: completed, completion: items === 0 ? null : pct(completed, items) };
      });
      programRows.push({ id: program.id, title: program.title, totalItems: pTotal, completedItems: pDone, completion: pct(pDone, pTotal), modules });
      total += pTotal;
      done += pDone;
    }

    for (const [key, best] of bestAttempt) {
      if (!key.startsWith(`${internId}:`) || best === null) continue;
      const quizId = key.slice(internId.length + 1);
      const meta = quizMeta.get(quizId);
      if (!meta) continue;
      if (options.respectResultVisibility && !isResultReleased(meta.resultVisibility, meta.availableUntil, now)) continue;
      quizScores.push(best);
    }
    for (const [key, sub] of latestSub) {
      if (!key.startsWith(`${internId}:`)) continue;
      const max = assignmentMax.get(sub.assignmentId);
      if (sub.evaluation?.score !== null && sub.evaluation?.score !== undefined && max) assignmentScores.push((sub.evaluation.score / max) * 100);
    }
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
    const quizzesCompleted = [...bestAttempt.keys()].filter((k) => k.startsWith(`${internId}:`)).length;

    result.set(internId, {
      internId,
      programs: programRows,
      totalItems: total,
      completedItems: done,
      completion: pct(done, total),
      quizAverage: avg(quizScores),
      quizzesCompleted,
      assignmentAverage: avg(assignmentScores),
      assignmentsEvaluated: assignmentScores.length,
    });
  }
  return result;
}

/** Dashboard data for the signed-in intern. */
export async function getMyProgress(actor: Actor) {
  const progress = (await computeProgressForInterns(actor.organizationId, [actor.userId], { respectResultVisibility: true })).get(actor.userId)!;
  return progress;
}

/** Progress for one intern, after the scope check (staff in scope, admin, or the intern). */
export async function getInternProgress(actor: Actor, internId: string) {
  const intern = await assertCanViewIntern(actor, internId);
  const progress = (
    await computeProgressForInterns(actor.organizationId, [internId], { respectResultVisibility: actor.userId === internId })
  ).get(internId)!;
  return { intern, progress };
}
