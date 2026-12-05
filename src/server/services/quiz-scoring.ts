/** Pure scoring rules. Kept free of I/O so they are easy to unit test. */

export type QuestionKind = "SINGLE_CHOICE" | "MULTIPLE_CHOICE";

export interface ScoredQuestion {
  isCorrect: boolean;
  marksAwarded: number;
}

/**
 * All-or-nothing scoring.
 * - Single choice: full marks when exactly the one correct option is selected.
 * - Multiple choice: full marks when the selected set equals the correct set; otherwise zero.
 */
export function scoreQuestion(kind: QuestionKind, correctOptionIds: string[], selectedOptionIds: string[], marks: number): ScoredQuestion {
  const selected = new Set(selectedOptionIds);
  const correct = new Set(correctOptionIds);
  if (kind === "SINGLE_CHOICE" && selected.size !== 1) return { isCorrect: false, marksAwarded: 0 };
  const isCorrect = selected.size === correct.size && [...selected].every((id) => correct.has(id));
  return { isCorrect, marksAwarded: isCorrect ? marks : 0 };
}

export function percentage(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.round((score / maxScore) * 10000) / 100;
}

/** Fisher–Yates shuffle with an injectable random source (deterministic in tests). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Attempt deadline: time limit from start, capped by the quiz close time. */
export function attemptDeadline(startedAt: Date, timeLimitMinutes: number, availableUntil: Date | null): Date {
  const byLimit = new Date(startedAt.getTime() + timeLimitMinutes * 60_000);
  return availableUntil && availableUntil < byLimit ? availableUntil : byLimit;
}

export type ResultVisibilityRule = "IMMEDIATE" | "AFTER_CLOSE" | "HIDDEN";

/** Whether an intern may see their score now. */
export function isResultReleased(rule: ResultVisibilityRule, availableUntil: Date | null, now: Date): boolean {
  if (rule === "IMMEDIATE") return true;
  if (rule === "AFTER_CLOSE") return availableUntil !== null && now >= availableUntil;
  return false;
}
