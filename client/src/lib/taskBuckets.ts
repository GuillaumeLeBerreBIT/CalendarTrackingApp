// Today / Later / Done grouping for tasks. Days are YYYY-MM-DD keys.
import type { Task } from '../types'
import { addDaysStr } from './allDayDates'

export interface TaskBuckets<T extends Task = Task> {
  /** Due today or overdue */
  today: T[]
  /** Due later, or no due date (last) */
  later: T[]
  done: T[]
}

const dueKey = (t: Task) => (t.due_date ? t.due_date.slice(0, 10) : '')
const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 }

function byDueThenPriority(a: Task, b: Task): number {
  return (dueKey(a) || '9999').localeCompare(dueKey(b) || '9999')
    || (RANK[a.priority ?? ''] ?? 1) - (RANK[b.priority ?? ''] ?? 1)
}

export function bucketTasks<T extends Task>(tasks: T[], todayKey: string): TaskBuckets<T> {
  const open = tasks.filter((t) => !t.is_completed)
  const isToday = (t: Task) => dueKey(t) !== '' && dueKey(t) <= todayKey
  return {
    today: open.filter(isToday).sort(byDueThenPriority),
    later: open.filter((t) => !isToday(t)).sort(byDueThenPriority),
    done: tasks.filter((t) => t.is_completed),
  }
}

export function dueLabel(due: string | null | undefined, todayKey: string): string {
  if (!due) return 'No date'
  const key = due.slice(0, 10)
  if (key === todayKey) return 'Today'
  if (key === addDaysStr(todayKey, 1)) return 'Tomorrow'
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const dayMonth = `${d} ${date.toLocaleDateString('en-GB', { month: 'short' })}`
  return key < todayKey ? `Overdue · ${dayMonth}` : `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${dayMonth}`
}
