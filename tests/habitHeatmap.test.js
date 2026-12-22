import { describe, it, expect } from "vitest";
import { buildHeatmapGrid } from "../client/src/lib/habitHeatmap.ts";

const today = "2026-12-21"; // a Monday
const from = "2026-09-07"; // 15 weeks earlier, also a Monday
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

describe("buildHeatmapGrid", () => {
  const grid = buildHeatmapGrid(["2026-12-21", "2026-12-14", "2026-09-07"], today, from);

  it("is 7 rows (Mon..Sun) by 16 columns", () => {
    expect(grid).toHaveLength(7);
    for (const row of grid) expect(row).toHaveLength(16);
  });

  it("starts each row at from + row days and steps a week per column", () => {
    grid.forEach((row, r) => {
      expect(row[0].date).toBe(addDays(from, r));
      expect(row[1].date).toBe(addDays(from, r + 7));
    });
    expect(grid[0][0].date).toBe("2026-09-07");
  });

  it("marks today, future days and filled days", () => {
    const flat = grid.flat();
    expect(flat.find((c) => c.isToday).date).toBe("2026-12-21");
    expect(grid[1][15].date).toBe("2026-12-22");
    expect(grid[1][15].isFuture).toBe(true);
    expect(grid[0][15].isFuture).toBe(false);
    expect(flat.filter((c) => c.filled).map((c) => c.date).sort()).toEqual(["2026-09-07", "2026-12-14", "2026-12-21"]);
  });

  it("ignores completions outside the window", () => {
    const g = buildHeatmapGrid(["2026-01-01"], today, from);
    expect(g.flat().some((c) => c.filled)).toBe(false);
  });
});
