import Sheet from '@/components/ui/Sheet'
import HabitHeatmap from '@/components/HabitHeatmap'
import { useHabitStore } from '@/store/habitStore'

interface HabitDetailSheetProps {
  habitId: number
  onClose: () => void
  /** Called after a tap so the page can show its toast ('logged' | 'removed'). */
  onToggled?: (date: string, nowLogged: boolean) => void
}

// Big heatmap for one habit: tap any past day to log it or fix a mistake.
export default function HabitDetailSheet({ habitId, onClose, onToggled }: HabitDetailSheetProps) {
  // Read the live habit from the store so the sheet updates after every tap.
  const habit = useHabitStore((s) => s.habits.find((h) => h.habit_id === habitId))
  const today = useHabitStore((s) => s.today)
  const editableFrom = useHabitStore((s) => s.editableFrom)
  const toggleDay = useHabitStore((s) => s.toggleDay)

  if (!habit) return null

  const history = habit.completionHistory ?? []
  const hasWeekly = !!habit.currentWeekTarget

  async function handleToggle(date: string) {
    const wasLogged = history.includes(date)
    await toggleDay(habitId, date)
    onToggled?.(date, !wasLogged)
  }

  return (
    <Sheet title={`${habit.emoji} ${habit.title}`} onClose={onClose} width={480}>
      <div style={{ padding: '18px 18px 28px' }}>
        <div style={{ display: 'flex', gap: 28, marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--text-1)', letterSpacing: '-0.02em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
              {habit.streak}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-3)', fontWeight: 500 }}>
              {habit.frequency === 'weekly' ? 'week streak' : 'day streak'}
            </div>
          </div>
          {hasWeekly && (
            <div>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--text-1)', letterSpacing: '-0.02em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
                {habit.currentWeekCompletions ?? 0}/{habit.currentWeekTarget}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-3)', fontWeight: 500 }}>this week</div>
            </div>
          )}
        </div>

        <HabitHeatmap
          size="large"
          completionHistory={history}
          color={habit.color}
          today={today}
          from={editableFrom}
          onToggleDay={handleToggle}
        />

        <p style={{ marginTop: 16, fontSize: 13, color: 'var(--text-3)', lineHeight: 1.5 }}>
          Tap any day to log it or take it off. Days you add afterwards count for your streak and heatmap,
          but not for group goals or pacts, which only count what you log on the day.
        </p>
      </div>
    </Sheet>
  )
}
