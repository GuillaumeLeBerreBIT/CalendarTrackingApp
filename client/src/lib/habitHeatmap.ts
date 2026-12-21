// Heatmap grid for a habit: 7 rows (Mon..Sun) x 16 weeks, built from "YYYY-MM-DD"
// strings only. "today" and the first day come from the server (GET /habits), so
// the client never derives dates from its own clock or timezone.

export interface HeatmapCell {
  date: string
  filled: boolean
  isToday: boolean
  isFuture: boolean
}

export const HEATMAP_WEEKS = 16

export function addDaysStr(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

export function buildHeatmapGrid(completionHistory: string[], today: string, from: string): HeatmapCell[][] {
  const done = new Set(completionHistory)
  return Array.from({ length: 7 }, (_, row) =>
    Array.from({ length: HEATMAP_WEEKS }, (_, col) => {
      const date = addDaysStr(from, col * 7 + row)
      return { date, filled: done.has(date), isToday: date === today, isFuture: date > today }
    }),
  )
}
