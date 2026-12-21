import { buildHeatmapGrid } from '@/lib/habitHeatmap'

const DAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

interface HabitHeatmapProps {
  completionHistory: string[]
  color: string
  /** Server's today and first editable day (from the habit store). */
  today: string
  from: string
  /** Tap on any non-future day. Past days are backfills; today logs as usual. */
  onToggleDay: (date: string) => void
  /** 'large' = detail sheet: month labels, taller cells (comfortable to tap) */
  size?: 'compact' | 'large'
}

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts })

export default function HabitHeatmap({ completionHistory, color, today, from, onToggleDay, size = 'compact' }: HabitHeatmapProps) {
  // Wait for the server's dates (first fetch) instead of guessing from the device clock.
  if (!today || !from) return null

  const large = size === 'large'
  const cellH = large ? 28 : 14
  const gap = large ? 4 : 2
  const grid = buildHeatmapGrid(completionHistory, today, from)

  // Month label above the first column that starts in a new month
  const monthLabels = grid[0].map((cell, col) => {
    const month = cell.date.slice(0, 7)
    return col === 0 || month !== grid[0][col - 1].date.slice(0, 7) ? fmt(cell.date, { month: 'short' }) : ''
  })

  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 10, alignItems: 'flex-start', width: '100%' }}>
      {/* Day labels */}
      <div style={{ display: 'flex', flexDirection: 'column', gap, flexShrink: 0, marginTop: large ? 18 : 0 }}>
        {DAY_LABELS.map((label) => (
          <span key={label} style={{
            fontSize: large ? 11 : 9,
            color: 'var(--text-3)',
            height: cellH,
            display: 'flex',
            alignItems: 'center',
            userSelect: 'none',
            lineHeight: 1,
          }}>
            {label}
          </span>
        ))}
      </div>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap }}>
        {large && (
          <div style={{ display: 'flex', gap, height: 14 }}>
            {monthLabels.map((m, i) => (
              <span key={i} style={{ flex: 1, fontSize: 11, color: 'var(--text-3)', whiteSpace: 'nowrap', lineHeight: 1 }}>{m}</span>
            ))}
          </div>
        )}
        {grid.map((row, dayIdx) => (
          <div key={dayIdx} style={{ display: 'flex', gap }}>
            {row.map((cell) => {
              if (cell.isFuture) {
                return <span key={cell.date} aria-hidden style={{ flex: 1, height: cellH }} />
              }
              const label = `${fmt(cell.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${
                cell.filled ? 'logged. Tap to remove' : 'not logged. Tap to log'
              }`
              return (
                <button
                  key={cell.date}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => onToggleDay(cell.date)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: cellH,
                    padding: 0,
                    border: 'none',
                    borderRadius: large ? 5 : 3,
                    background: cell.filled ? color : 'var(--bg)',
                    outline: cell.isToday ? `2px solid ${color}` : 'none',
                    outlineOffset: 1,
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                    boxShadow: cell.filled ? `0 0 3px ${color}40` : 'inset 0 0 0 1px var(--border)',
                  }}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
