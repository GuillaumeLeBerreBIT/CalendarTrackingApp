import { todayIn, EVENT_TZ } from "./wallClock.js";

const DAY = 86400000;
const toMs = (d) => Date.parse(`${d}T00:00:00Z`);
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

// "Today" for habits: the calendar date in EVENT_TZ (never the UTC date).
export function habitToday(now = new Date()) {
  return todayIn(EVENT_TZ, now);
}

// First editable day = the heatmap's first cell: Monday of today's week minus 15 weeks.
export function editableFrom(today) {
  const ms = toMs(today);
  const sinceMonday = (new Date(ms).getUTCDay() + 6) % 7;
  return fromMs(ms - sinceMonday * DAY - 105 * DAY);
}

// A day may be logged when it is a real calendar date inside [editableFrom, today].
export function checkLogDate(date, today) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: "Invalid date" };
  }
  const ms = toMs(date);
  if (Number.isNaN(ms) || fromMs(ms) !== date) return { ok: false, error: "Invalid date" };
  if (date > today) return { ok: false, error: "Cannot log a future day" };
  if (date < editableFrom(today)) return { ok: false, error: "Day is too far in the past" };
  return { ok: true };
}
