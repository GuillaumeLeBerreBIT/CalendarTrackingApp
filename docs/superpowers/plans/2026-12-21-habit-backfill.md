# Habit Backfill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user tap any past heatmap day (up to 16 weeks back) to log or un-log it, without backfilled days counting toward group challenges, pacts or XP.

**Architecture:** `habit_completions` gains `is_backfill`. A new `PUT /api/habits/:id/log/:date` toggles past days (today delegates to the existing handler, extracted so both routes share it). `GET /habits` becomes the single source of truth for "today" and the editable window, so the heatmap no longer computes dates itself.

**Tech Stack:** Express 5 (ESM), Supabase, Vitest, React 19 + Zustand.

**Spec:** `docs/superpowers/specs/2026-12-21-habit-backfill-design.md`

## Global Constraints

- Work on branch `feat/habit-backfill` (create from `main`); commit after every task. Do not push or merge.
- Server "today" is `todayIn(EVENT_TZ)` from `utils/wallClock.js`; never `toISOString().slice(0,10)` for today.
- Editable window = the heatmap range: 16 weeks, first cell is the Monday 15 weeks before this week's Monday. Future days are never loggable.
- A backfill (`is_backfill = true`) never touches XP, `group_challenges`, pacts or weekly-bonus XP. Un-logging a past day never reverses group credit.
- Routes return `{ success: true/false, ... }`; use existing primitives and CSS variables on the client (Compact Mono, no new UI libs).
- Done = `npm test` and `npm run typecheck` pass.

## Review Focus

- Date `2026-02-30` or `abc` → 400, not a 500 or a silent insert (Task 1, Task 3).
- Today near midnight Brussels when UTC is still yesterday → "today" is the Brussels date (Task 1).
- Double-tap races: second insert hits the unique key → treated as already logged, not a 500 (Task 3).
- Another user's habit id → 404 and no rows touched (Task 3).
- Weekly-frequency habits: backfill recomputes the weekly streak and the week count (Task 3).
- `GET /habits` currently returns only 84 days of history, fewer than the 16-week (≥106-day) grid; older filled cells would show empty (Task 2).

---

### Task 1: Date helpers and migration

**Files:**
- Create: `utils/habitDates.js`, `db/migrations/2026-12-21_habit_completions_backfill.sql`
- Test: `tests/habitDates.test.js`

**Interfaces:**
- Produces: `habitToday(now?: Date): string` (= `todayIn(EVENT_TZ, now)`); `editableFrom(today: string): string` (Monday of today's week minus 105 days); `checkLogDate(date: string, today: string): { ok: true } | { ok: false, error: string }`.

- [ ] **Step 1: Write failing tests** in `tests/habitDates.test.js`:
  - `editableFrom("2026-12-21")` → `"2026-09-07"` (Monday 2026-12-21 minus 15 weeks).
  - `editableFrom("2026-12-27")` (Sunday) → `"2026-09-07"`.
  - `checkLogDate("2026-12-21","2026-12-21").ok === true`; `"2026-12-22"` → not ok (future); `"2026-09-06"` → not ok (too old); `"2026-09-07"` → ok.
  - `"2026-02-30"`, `"abc"`, `""`, `undefined` → not ok.
  - `habitToday(new Date("2026-12-21T23:30:00Z"))` → `"2026-12-22"` (Brussels is already the 22nd).
- [ ] **Step 2: Run** `npx vitest run tests/habitDates.test.js`; expect FAIL (module missing).
- [ ] **Step 3: Implement** `utils/habitDates.js` with the signatures above. Validate the calendar date by round-tripping through `new Date(date + "T00:00:00Z")`.
- [ ] **Step 4: Write the migration**: `alter table public.habit_completions add column if not exists is_backfill boolean not null default false;` plus a comment line explaining the column.
- [ ] **Step 5: Run** the test; expect PASS.
- [ ] **Step 6: Commit** `feat(habits): backfill date helpers and is_backfill column`.

### Task 2: Server uses the shared "today"; GET returns the window

**Files:**
- Modify: `routes/habits.js` (`todayStr`, `utcDateStr`, GET `/habits` at ~line 101, the 83-day cutoff)
- Test: `tests/habitsRoute.test.js` (create; also the harness for Task 3)

**Interfaces:**
- Consumes: `habitToday`, `editableFrom` from Task 1.
- Produces: `GET /api/habits` → `{ success, today: string, editableFrom: string, habits: [...] }`; each habit's `completionHistory` holds every completion date `>= editableFrom`.

- [ ] **Step 1: Build the harness** in `tests/habitsRoute.test.js`, following `tests/routinesRoute.test.js` (fake Supabase HTTP server, real router) but with mutable in-memory `habits` and `habit_completions` tables handling `GET` (`eq.` filters, `order`), `POST` (insert, honour unique `(habit_id,user_id,completed_date)` with a `409` + code `23505`) and `DELETE` (`eq.` filters). Seed one daily habit (id 1, user ME) and one weekly (id 2), and a habit owned by OTHER (id 3).
- [ ] **Step 2: Write failing tests**: GET returns `today` equal to `habitToday()` and `editableFrom` equal to `editableFrom(today)`; a seeded completion 100 days ago appears in `completionHistory` (it is filtered out today).
- [ ] **Step 3: Run**; expect FAIL.
- [ ] **Step 4: Implement**: make `todayStr()` and `utcDateStr(0)` return `habitToday()` (keep the offset arithmetic helpers), replace the `-83` cutoff with `editableFrom(today)`, add `today` and `editableFrom` to the GET response.
- [ ] **Step 5: Run** `npx vitest run tests/habitsRoute.test.js`; expect PASS. Run `npm test`; expect no regressions.
- [ ] **Step 6: Commit** `fix(habits): server today in EVENT_TZ; return heatmap window`.

### Task 3: `PUT /habits/:id/log/:date`

**Files:**
- Modify: `routes/habits.js` (extract the body of `POST /habits/:id/log`, ~line 265, into `async function toggleToday(req, res)`; mount it on both the POST route and the new PUT when `req.params.date === today`)
- Test: `tests/habitsRoute.test.js`

**Interfaces:**
- Consumes: `checkLogDate`, `habitToday`, `editableFrom` (Task 1); `calcStats`, `computeWeeklyProgress` (existing in `routes/habits.js`).
- Produces: `PUT /api/habits/:id/log/:date` → `{ success: true, completed: boolean, completedToday: boolean, streak: number, currentWeekCompletions: number | null, completionHistory: string[] }`; errors `400` (bad date), `404` (habit not found or not the caller's).

- [ ] **Step 1: Write failing tests** (extend the harness with `habit_completions` rows carrying `is_backfill`, and spy tables `xp_transactions`, `group_challenges`, `pacts` that must stay unchanged):
  - past date not logged → inserted row has `is_backfill: true`; response `completed: true`; spy tables untouched; no weekly-bonus change.
  - same call again → row deleted, `completed: false`.
  - past date holding a real (`is_backfill: false`) row → deleted; `group_challenges.current_value` unchanged.
  - backfilling yesterday joins a 2-day and a 3-day run → `streak` is 6 (today logged).
  - weekly habit (id 2): backfill recomputes `currentWeekCompletions` and streak.
  - `2026-02-30`, future date, 17-week-old date → 400; habit 3 (OTHER's) → 404, no row written.
  - insert rejected with `23505` → response `completed: true`, no 500.
  - `PUT` with today's date behaves exactly as `POST /habits/:id/log` (row `is_backfill: false`).
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Extract** `toggleToday` unchanged in behaviour (existing logic keeps `is_backfill` default false), and point `POST /habits/:id/log` at it.
- [ ] **Step 4: Implement the PUT handler**: validate with `checkLogDate`; verify ownership by selecting the habit with `.eq('user_id', userId)`; if date is today call `toggleToday`; otherwise toggle the row (insert with `is_backfill: true` / delete), then load all dates and answer with the recomputed values. Add a small helper `loadHabitState(client, habit, userId)` used by the PUT (and by GET if it removes duplication cleanly).
- [ ] **Step 5: Run** `npx vitest run tests/habitsRoute.test.js`, then `npm test`; expect PASS.
- [ ] **Step 6: Commit** `feat(habits): PUT /habits/:id/log/:date backfill toggle`.

### Task 4: Heatmap grid builder and store action

**Files:**
- Create: `client/src/lib/habitHeatmap.ts`
- Modify: `client/src/store/habitStore.ts`, `client/src/types/index.ts` if `Habit` lives there
- Test: `tests/habitHeatmap.test.js` (import from `../client/src/lib/habitHeatmap.ts`, as `monthGrid.test.js` does)

**Interfaces:**
- Produces: `buildHeatmapGrid(completionHistory: string[], today: string, from: string): HeatmapCell[][]` returning 7 rows (Mon..Sun) × 16 columns, `HeatmapCell = { date: string; filled: boolean; isToday: boolean; isFuture: boolean }`; store: `toggleDay(habitId: number, date: string): Promise<void>`; store state gains `today: string` and `editableFrom: string` (set by `fetchHabits`).

- [ ] **Step 1: Write failing tests**: with `from="2026-09-07"`, `today="2026-12-21"` the grid is 7×16, `grid[0][0].date === "2026-09-07"`, the cell for 12-21 is `isToday`, 12-22 is `isFuture`, dates in `completionHistory` are `filled`, and the first date of every row is `from + row days`.
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** `buildHeatmapGrid` with UTC-safe date arithmetic on `YYYY-MM-DD` strings only (no `new Date()` for "now").
- [ ] **Step 4: Implement `toggleDay`** in the store: if `date === today` delegate to `logToday`; otherwise optimistically add/remove `date` in `completionHistory`, call `PUT /habits/:id/log/:date`, then replace the habit's `streak`, `completedToday`, `currentWeekCompletions`, `completionHistory` with the response; on error call `fetchHabits()`.
- [ ] **Step 5: Run** `npx vitest run tests/habitHeatmap.test.js` and `npm run typecheck`; expect PASS.
- [ ] **Step 6: Commit** `feat(habits): heatmap grid builder and toggleDay store action`.

### Task 5: Tappable heatmap and detail sheet

**Files:**
- Modify: `client/src/components/HabitHeatmap.tsx`, `client/src/pages/HabitsPage.tsx`
- Create: `client/src/components/HabitDetailSheet.tsx`

**Interfaces:**
- Consumes: `buildHeatmapGrid`, `toggleDay`, `today`, `editableFrom` (Task 4).
- Produces: `<HabitHeatmap completionHistory color today from onToggleDay(date) size?: 'compact' | 'large' />`; `<HabitDetailSheet habit onClose />`.

- [ ] **Step 1: Change `HabitHeatmap`** to take `today`, `from`, `onToggleDay` (replacing `onLogToday`/`completedToday`) and render via `buildHeatmapGrid`. Every non-future cell is a `<button>` with an accessible label ("Mon 14 Dec, logged. Tap to remove" / "not logged. Tap to log"); the 44px tap area on phone comes from padding on the button wrapper, not from larger cells. `size: 'large'` shows month labels above the columns and 24px cells.
- [ ] **Step 2: Wire `HabitsPage`**: the card's heatmap calls `toggleDay`; tapping the card title area opens `HabitDetailSheet` (a `Sheet` with the large heatmap, streak, this week's count). Toast copy: "Logged ✓" / "Removed ✓"; the weekly-hit toast stays for today only.
- [ ] **Step 3: Verify in the browser** (`node app.js` and `cd client && npm run dev`): log today, tap yesterday to backfill, tap it again to remove, confirm the streak ring and number update, check dark and light themes and a 390px-wide viewport. Report what you saw; if you cannot run the browser, say so.
- [ ] **Step 4: Run** `npm test` and `npm run typecheck`; expect PASS.
- [ ] **Step 5: Update `CLAUDE.md`**: habits route description (backfill endpoint), `habit_completions` columns, `HabitDetailSheet` and `habitHeatmap.ts` in the folder lists.
- [ ] **Step 6: Commit** `feat(habits): tappable heatmap with backfill and detail sheet`.

### Release note

The migration must be applied to Supabase before deploying Task 3 (the insert writes `is_backfill`). Ask the owner whether to apply it via the Supabase tools or by hand.

---

## Self-review

- Spec coverage: window and future lock (T1, T3), flag column (T1), endpoint rules incl. real-day un-log and today delegation (T3), recomputed stats in response (T3), tz fix (T1, T2), tappable heatmap, large sheet, store action (T4, T5), card keeps heatmap (T5), no weekly bonus for backfill (T3), tests listed in spec (T3).
- Types: `editableFrom`/`today` flow server → store → heatmap with the same names; `toggleDay(habitId, date)` matches its use in T5.
- Gap found and added: the 84-day history cutoff (T2).
