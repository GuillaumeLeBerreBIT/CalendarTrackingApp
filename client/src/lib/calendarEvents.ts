// Calendar event shapes, in one place.
//
// App state holds events in Eventli's convention: `allDay` is explicit and an
// all-day `end` is INCLUSIVE everywhere on the client (our own calendar views).
import type { CalEvent } from '../types'
import { addDaysStr } from './allDayDates'

/** API → app state. renderEvents sends no allDay; a date-only start means all-day. */
export function normalizeApiEvent(ev: CalEvent): CalEvent {
  return { ...ev, allDay: !ev.start.includes('T') }
}

/** Every YYYY-MM-DD the event covers, start to inclusive end, at most maxDays. */
export function eventDays(ev: CalEvent, maxDays = 366): string[] {
  const start = ev.start.split('T')[0]
  const end = (ev.end ?? ev.start).split('T')[0]
  const days: string[] = []
  for (let d = start; d <= end && days.length < maxDays; d = addDaysStr(d, 1)) days.push(d)
  return days.length ? days : [start]
}

/** Agenda bucket: the start day, today for an event in progress, null once finished. */
export function agendaDayKey(ev: CalEvent, todayKey: string): string | null {
  const start = ev.start.split('T')[0]
  const end = (ev.end ?? ev.start).split('T')[0]
  if (end < todayKey) return null
  return start < todayKey ? todayKey : start
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Date range to request from /renderEvents: the month grid (with its leading
 * and trailing days) plus a year from today for the agenda.
 */
export function eventWindow(monthDate: Date, today: Date = new Date()): { from: string; to: string } {
  const gridFrom = addDaysStr(ymd(new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)), -7)
  const gridTo = addDaysStr(ymd(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0)), 14)
  const t = ymd(today)
  const yearOut = addDaysStr(t, 365)
  return { from: gridFrom < t ? gridFrom : t, to: gridTo > yearOut ? gridTo : yearOut }
}

/**
 * An open vote is shown on every date it proposes. Each copy carries `proposalOf`
 * (the real event id), so opening one opens the event with its vote.
 */
export function expandProposals(events: CalEvent[]): CalEvent[] {
  return events.flatMap((ev) => {
    const options = ev.extendedProps?.status === 'tentative' ? ev.extendedProps.dateOptions ?? [] : []
    if (options.length === 0) return [ev]
    return options.map((o) => ({
      ...ev,
      id: `${ev.id}:option:${o.optionId}`,
      start: o.startTime ? `${o.startDate}T${o.startTime}` : o.startDate,
      end: (o.endDate || o.startDate) + (o.startTime ? `T${o.endTime || o.startTime}` : ''),
      allDay: !o.startTime,
      extendedProps: { ...ev.extendedProps, proposalOf: ev.id },
    }))
  })
}
