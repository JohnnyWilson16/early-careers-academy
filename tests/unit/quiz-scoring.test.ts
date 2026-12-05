import { describe, expect, it } from "vitest";
import { attemptDeadline, isResultReleased, percentage, scoreQuestion, shuffle } from "@/server/services/quiz-scoring";

describe("scoreQuestion", () => {
  it("gives full marks for the one correct single-choice option", () => {
    expect(scoreQuestion("SINGLE_CHOICE", ["a"], ["a"], 2)).toEqual({ isCorrect: true, marksAwarded: 2 });
  });
  it("gives zero for a wrong or empty single-choice answer", () => {
    expect(scoreQuestion("SINGLE_CHOICE", ["a"], ["b"], 2).marksAwarded).toBe(0);
    expect(scoreQuestion("SINGLE_CHOICE", ["a"], [], 2).marksAwarded).toBe(0);
    expect(scoreQuestion("SINGLE_CHOICE", ["a"], ["a", "b"], 2).marksAwarded).toBe(0);
  });
  it("needs the exact set for multiple choice", () => {
    expect(scoreQuestion("MULTIPLE_CHOICE", ["a", "c"], ["c", "a"], 3).marksAwarded).toBe(3);
    expect(scoreQuestion("MULTIPLE_CHOICE", ["a", "c"], ["a"], 3).marksAwarded).toBe(0);
    expect(scoreQuestion("MULTIPLE_CHOICE", ["a", "c"], ["a", "b", "c"], 3).marksAwarded).toBe(0);
  });
  it("ignores duplicate selections", () => {
    expect(scoreQuestion("MULTIPLE_CHOICE", ["a", "c"], ["a", "a", "c"], 3).marksAwarded).toBe(3);
  });
});

describe("percentage", () => {
  it("rounds to two decimals", () => {
    expect(percentage(5, 8)).toBe(62.5);
    expect(percentage(1, 3)).toBe(33.33);
  });
  it("returns 0 when the maximum is 0", () => {
    expect(percentage(0, 0)).toBe(0);
  });
});

describe("shuffle", () => {
  it("keeps every item and does not change the input", () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffle(input, () => 0.3);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
  it("is deterministic with a fixed random source", () => {
    expect(shuffle([1, 2, 3], () => 0)).toEqual(shuffle([1, 2, 3], () => 0));
  });
});

describe("attemptDeadline", () => {
  const start = new Date("2026-12-05T10:00:00Z");
  it("uses the time limit", () => {
    expect(attemptDeadline(start, 30, null).toISOString()).toBe("2026-12-05T10:30:00.000Z");
  });
  it("is capped by the quiz close time", () => {
    const close = new Date("2026-12-05T10:10:00Z");
    expect(attemptDeadline(start, 30, close)).toEqual(close);
  });
});

describe("isResultReleased", () => {
  const close = new Date("2026-12-05T12:00:00Z");
  it("releases IMMEDIATE results at once", () => {
    expect(isResultReleased("IMMEDIATE", null, new Date())).toBe(true);
  });
  it("releases AFTER_CLOSE results only after the close time", () => {
    expect(isResultReleased("AFTER_CLOSE", close, new Date("2026-12-05T11:59:59Z"))).toBe(false);
    expect(isResultReleased("AFTER_CLOSE", close, close)).toBe(true);
    expect(isResultReleased("AFTER_CLOSE", null, new Date())).toBe(false);
  });
  it("never releases HIDDEN results", () => {
    expect(isResultReleased("HIDDEN", close, new Date("2030-01-01"))).toBe(false);
  });
});
