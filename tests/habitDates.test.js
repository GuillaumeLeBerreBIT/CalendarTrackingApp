import { describe, it, expect } from "vitest";
import { habitToday, editableFrom, checkLogDate } from "../utils/habitDates.js";

describe("editableFrom", () => {
  it("is the Monday 15 weeks before this week's Monday", () => {
    expect(editableFrom("2026-12-21")).toBe("2026-09-07");
  });
  it("treats Sunday as part of the same week", () => {
    expect(editableFrom("2026-12-27")).toBe("2026-09-07");
  });
});

describe("checkLogDate", () => {
  const today = "2026-12-21";
  it("accepts today and the first editable day", () => {
    expect(checkLogDate("2026-12-21", today).ok).toBe(true);
    expect(checkLogDate("2026-09-07", today).ok).toBe(true);
  });
  it("rejects future and too-old days", () => {
    expect(checkLogDate("2026-12-22", today).ok).toBe(false);
    expect(checkLogDate("2026-09-06", today).ok).toBe(false);
  });
  it("rejects invalid dates", () => {
    for (const bad of ["2026-02-30", "abc", "", undefined]) {
      expect(checkLogDate(bad, today).ok).toBe(false);
    }
  });
});

describe("habitToday", () => {
  it("uses the Brussels date when UTC is still yesterday", () => {
    expect(habitToday(new Date("2026-12-21T23:30:00Z"))).toBe("2026-12-22");
  });
});
