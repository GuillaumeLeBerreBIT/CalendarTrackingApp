# Habit backfill: fix any past day from the heatmap

Status: draft, awaiting approval. Size: small change (one migration, one endpoint, one UI surface).

## Intent and why

The heatmap is the part of Habits the owner likes, but it is read-only except for today's cell. A forgotten
day or a mis-tap can never be fixed, so the tracker feels useless. Goal: tap any past day to toggle it, so
the heatmap becomes the control, and the streak and weekly ring stay truthful.

## Goals

- Tap any past cell (up to 16 weeks back, the heatmap range) to log or un-log that day.
- Streak, best streak and weekly ring recompute from the real dates, so a backfilled day repairs a streak.
- Group numbers stay honest: only days logged on the day count toward group challenges, pacts and XP.
- Heatmap and server agree on "today" (fixes the UTC mismatch near midnight).

## Non-goals

- No notes or values per day, no new habit types, no reminders changes.
- No change to the group-habits view (`GET /groups/:id/habits`) beyond it still working.
- The wider mockup port (calendar, laptop sidebar, group page, tasks, event voting) is a separate project.

## Anti-goals

- A backfill must never add to a group challenge, a pact or XP.
- Un-logging a past day must never subtract anything already credited to a group.
- Future days are never loggable.

## Constraints

- Express routes follow `routes/habits.js` conventions (`authRequire`, `{ success, ... }` JSON, RLS client for own data).
- "Today" comes from `todayIn()` (`utils/wallClock.js`), never `toISOString().slice(0,10)`.
- Eventli Compact Mono design system: existing primitives only (`Sheet`/`SheetDialog`, `Segmented`, CSS variables).
- Run `npm test` and `npm run typecheck` before calling it done.

## Approaches considered

- **A. Flag column (chosen).** `habit_completions.is_backfill boolean not null default false`. Explicit,
  testable, and the group-credit rule is written into the data. One small migration; existing rows stay "real".
- B. Separate backfill table, merged on read. Leaves the old table alone but every read joins two sources.
- C. Infer from `created_at > completed_date`, no migration. Fragile: an offline log synced later would
  look like a backfill.

Owner picked A and the rule "personal fixes are free, group numbers stay honest".

## Design

**Migration** `db/migrations/2026-12-21_habit_completions_backfill.sql`: add `is_backfill`. No data rewrite.

**API** (`routes/habits.js`)
- New `PUT /habits/:id/log/:date` (`YYYY-MM-DD`): toggles that date for the current user. Rejects an invalid
  date, a future date, or a date older than 16 weeks (400). Own habits only (RLS, plus an explicit owner check).
  - Date is today: delegate to the existing log logic, unchanged.
  - Past date, not logged: insert with `is_backfill = true`. No XP, challenge, pact or weekly-bonus effects.
  - Past date, logged and `is_backfill = true`: delete the row. Nothing else to reverse.
  - Past date, logged and `is_backfill = false`: delete the row (it is the user's own record). Group credit
    already given is left as is, and the response says so.
  - Returns the recomputed `streak`, `currentWeekCompletions`, `completionHistory` so the client needs no refetch.
- `POST /habits/:id/log` (today) keeps working for the existing card button.
- Extract the date-toggle and "credit groups" parts of the current handler into small helpers so the new
  endpoint and the old one share them (the handler is ~200 lines today).

**Client**
- `HabitHeatmap`: every non-future cell is a button (44px tap area on phone via padding, not by growing the
  grid); `onToggleDay(date)`; dates computed with the same timezone logic as the server.
- `HabitsPage`: card keeps its small heatmap; tapping a day toggles it. A larger labelled heatmap
  (month labels, bigger cells) in a habit detail `Sheet` for easier fixing. Logging toast says "Logged ✓" or
  "Removed".
- `habitStore`: new `toggleDay(habitId, date)` applying the server's recomputed stats.

## Tests (Vitest, local Supabase stand-in like other route tests)

- Backfill inserts with `is_backfill = true` and leaves challenge/pact/XP untouched.
- Un-log of a backfilled day and of a real day both delete the row; real-day un-log leaves group counters.
- Rejects future, older-than-16-weeks and malformed dates; other users' habits.
- Streak recompute: backfilling yesterday joins two streaks.

## My calls (change any of these)

- 16-week limit equals the heatmap range.
- The card keeps its heatmap (the mockup's slimmer card hides it; you said you like it).
- Past-day un-log of a real day does not claw back group credit.
- Weekly-target bonus XP is not awarded for a week completed through backfill.

## Left to the builder

Exact helper names, toast copy, cell hit-area technique, and detail-sheet layout within Compact Mono.
