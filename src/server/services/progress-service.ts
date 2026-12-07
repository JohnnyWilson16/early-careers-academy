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

  // The reads run in three round trips. Each query is flat: a nested select costs one more
  // sequential round trip per level, and nine pages call this function.
  // Round trip 1: who is in which cohort, and which published programs those cohorts follow.
  const internMember = { userId: { in: internIds }, role: "INTERN" as const };
  const [memberships, links] = await Promise.all([
    prisma.cohortMember.findMany({ where: { ...internMember, cohort: { organizationId } }, select: { userId: true, cohortId: true } }),
    prisma.programCohort.findMany({
      where: { cohort: { organizationId, members: { some: internMember } }, program: { status: "PUBLISHED", organizationId } },
      select: { cohortId: true, programId: true },
    }),
  ]);
  const programIds = [...new Set(links.map((l) => l.programId))];

  // Round trip 2: the program tree. The module filter applies to the modules and to every item query.
  const visibleModule = { programId: { in: programIds }, isPublished: true, OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] };
  const [programRowsRaw, moduleRows, materialRows, quizRows, assignmentRows] = await Promise.all([
    prisma.program.findMany({ where: { id: { in: programIds } }, select: { id: true, title: true } }),
    prisma.module.findMany({ where: visibleModule, orderBy: { position: "asc" }, select: { id: true, title: true, position: true, programId: true } }),
    prisma.learningMaterial.findMany({
      where: { module: visibleModule, isPublished: true, OR: [{ uploadStatus: null }, { uploadStatus: "READY" }] },
      select: { id: true, moduleId: true },
    }),
    prisma.quiz.findMany({ where: { module: visibleModule, status: "PUBLISHED" }, select: { id: true, moduleId: true, resultVisibility: true, availableUntil: true } }),
    prisma.assignment.findMany({ where: { module: visibleModule, status: "PUBLISHED" }, select: { id: true, moduleId: true, cohortId: true, maxMarks: true } }),
  ]);
  const byModule = <T extends { moduleId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) (map.get(r.moduleId) ?? map.set(r.moduleId, []).get(r.moduleId)!).push(r);
    return map;
  };
  const materialsOf = byModule(materialRows);
  const quizzesOf = byModule(quizRows);
  const assignmentsOf = byModule(assignmentRows);
  const programs = programRowsRaw.map((p) => ({
    ...p,
    modules: moduleRows
      .filter((m) => m.programId === p.id)
      .map((m) => ({ ...m, materials: materialsOf.get(m.id) ?? [], quizzes: quizzesOf.get(m.id) ?? [], assignments: assignmentsOf.get(m.id) ?? [] })),
  }));

  const materialIds = programs.flatMap((p) => p.modules.flatMap((m) => m.materials.map((x) => x.id)));
  const quizIds = programs.flatMap((p) => p.modules.flatMap((m) => m.quizzes.map((x) => x.id)));
  const assignmentIds = programs.flatMap((p) => p.modules.flatMap((m) => m.assignments.map((x) => x.id)));

  // Round trip 3: what each intern did.
  const latestWhere = { internId: { in: internIds }, assignmentId: { in: assignmentIds }, isLatest: true };
  const [materialDone, attempts, submissionRows, evaluations] = await Promise.all([
    prisma.materialProgress.findMany({ where: { userId: { in: internIds }, materialId: { in: materialIds } }, select: { userId: true, materialId: true } }),
    prisma.quizAttempt.groupBy({
      by: ["userId", "quizId"],
      where: { userId: { in: internIds }, quizId: { in: quizIds }, status: { not: "IN_PROGRESS" } },
      _max: { percentage: true },
    }),
    prisma.assignmentSubmission.findMany({ where: latestWhere, select: { id: true, internId: true, assignmentId: true, status: true } }),
    prisma.submissionEvaluation.findMany({ where: { submission: latestWhere }, select: { submissionId: true, score: true } }),
  ]);
  const evaluationOf = new Map(evaluations.map((e) => [e.submissionId, { score: e.score }]));
  const submissions = submissionRows.map((s) => ({ ...s, evaluation: evaluationOf.get(s.id) ?? null }));

  const materialSet = new Set(materialDone.map((m) => `${m.userId}:${m.materialId}`));
  const bestAttempt = new Map(attempts.map((a) => [`${a.userId}:${a.quizId}`, a._max.percentage === null ? null : Number(a._max.percentage)]));
  const latestSub = new Map(submissions.map((s) => [`${s.internId}:${s.assignmentId}`, s]));
  const quizMeta = new Map(programs.flatMap((p) => p.modules.flatMap((m) => m.quizzes.map((q) => [q.id, q] as const))));
  const assignmentMax = new Map(programs.flatMap((p) => p.modules.flatMap((m) => m.assignments.map((a) => [a.id, a.maxMarks] as const))));

  // Group once by intern. A scan of all rows for each intern grew with the square of the cohort size.
  const group = <T>(rows: T[], key: (r: T) => string) => {
    const map = new Map<string, T[]>();
    for (const r of rows) (map.get(key(r)) ?? map.set(key(r), []).get(key(r))!).push(r);
    return map;
  };
  const membershipsOf = group(memberships, (m) => m.userId);
  const attemptsOf = group(attempts, (a) => a.userId);
  const submissionsOf = group(submissions, (s) => s.internId);

  for (const internId of internIds) {
    const myCohorts = new Set((membershipsOf.get(internId) ?? []).map((m) => m.cohortId));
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

    const myAttempts = attemptsOf.get(internId) ?? [];
    for (const a of myAttempts) {
      const best = a._max.percentage === null ? null : Number(a._max.percentage);
      if (best === null) continue;
      const meta = quizMeta.get(a.quizId);
      if (!meta) continue;
      if (options.respectResultVisibility && !isResultReleased(meta.resultVisibility, meta.availableUntil, now)) continue;
      quizScores.push(best);
    }
    for (const sub of submissionsOf.get(internId) ?? []) {
      const max = assignmentMax.get(sub.assignmentId);
      if (sub.evaluation?.score !== null && sub.evaluation?.score !== undefined && max) assignmentScores.push((sub.evaluation.score / max) * 100);
    }
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
    const quizzesCompleted = myAttempts.length;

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
