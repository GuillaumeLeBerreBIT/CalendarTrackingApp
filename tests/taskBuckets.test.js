import { describe, it, expect } from "vitest";
import { bucketTasks, dueLabel } from "../client/src/lib/taskBuckets.ts";

const T = "2026-12-22";
const task = (task_id, due_date, extra = {}) => ({ task_id, task_title: task_id, is_completed: false, due_date, ...extra });
const ids = (list) => list.map((t) => t.task_id);

describe("bucketTasks", () => {
  it("puts overdue and due-today tasks under today, the rest under later", () => {
    const b = bucketTasks([task("today", T), task("late", "2026-12-20"), task("next", "2026-12-24"), task("none", null)], T);
    expect(ids(b.today)).toEqual(["late", "today"]);
    expect(ids(b.later)).toEqual(["next", "none"]);
  });
  it("done wins over the due date", () => {
    const b = bucketTasks([task("d", T, { is_completed: true })], T);
    expect(ids(b.done)).toEqual(["d"]);
    expect(b.today).toEqual([]);
  });
  it("sorts later by date with undated tasks last, and high priority first on the same day", () => {
    const b = bucketTasks([task("none", null), task("b", "2027-01-04"), task("a", "2026-12-30"), task("hi", "2027-01-04", { priority: "high" })], T);
    expect(ids(b.later)).toEqual(["a", "hi", "b", "none"]);
  });
  it("reads a timestamp due date by its day", () => {
    expect(ids(bucketTasks([task("ts", "2026-12-22T00:00:00+00:00")], T).today)).toEqual(["ts"]);
  });
});

describe("dueLabel", () => {
  it("names today, tomorrow and overdue, and shows the date otherwise", () => {
    expect(dueLabel(T, T)).toBe("Today");
    expect(dueLabel("2026-12-23", T)).toBe("Tomorrow");
    expect(dueLabel("2026-12-20", T)).toBe("Overdue · 20 Dec");
    expect(dueLabel("2027-01-04", T)).toBe("Mon 4 Jan");
    expect(dueLabel(null, T)).toBe("No date");
  });
});
