import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@/lib/utils/format";

describe("dates are shown in India time", () => {
  it("shows a deadline stored as 18:29 UTC as 23:59 IST", () => {
    expect(formatDateTime("2026-12-08T18:29:00.000Z")).toBe("08 Dec 2026, 23:59 IST");
  });
  it("moves to the next day when India is past midnight", () => {
    expect(formatDateTime("2026-12-08T20:00:00.000Z")).toBe("09 Dec 2026, 01:30 IST");
    expect(formatDate("2026-12-08T20:00:00.000Z")).toBe("09 Dec 2026");
  });
  it("keeps the day of a date-only value (stored as midnight UTC)", () => {
    expect(formatDate(new Date("2026-12-07T00:00:00.000Z"))).toBe("07 Dec 2026");
  });
  it("shows a dash for no value", () => {
    expect(formatDateTime(null)).toBe("—");
  });
});
