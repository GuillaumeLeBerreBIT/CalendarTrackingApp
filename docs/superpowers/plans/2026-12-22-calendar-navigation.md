# Calendar and navigation Implementation Plan

> **For agentic workers:** execute with superpowers:executing-plans (owner chose in-session execution).

**Goal:** Make month change, Month/Agenda, Today, Routines and Countdowns visible and labelled, keeping the title tiles.

**Architecture:** Edit the existing components in place. Date rules go in pure helpers in `lib/monthGrid.ts`; the page owns
the selected day for every layout.

**Spec:** `docs/superpowers/specs/2026-12-22-calendar-navigation-design.md`

## Global Constraints

- Title tiles stay the default month view on every screen size; phone tiles 11px, two-line wrap, 3 per day.
- Weekends always `var(--weekend)`. Colours only from existing tokens. Phone header buttons 44px.
- Bell, swipe, week strip, floating + and the "Me" tab stay on phone. No backend change.

## Review Focus

- Month change across a year edge selects the right day (Task 1 test).
- A holiday that started before today still counts for tomorrow in "Next up" (Task 1 test).
- + in the Dots layout uses the day picked there (Task 2, browser check).
- Tapping a day outside the month moves the month and keeps that day selected (Task 2, browser check).
- 360px phone: the title and four buttons fit on one row (Task 4, browser check).

### Task 1: Date helpers

**Files:** `client/src/lib/monthGrid.ts`, `tests/monthGrid.test.js`
**Produces:** `nextDayWithEvents(events: CalEvent[], afterKey: string): string | null`;
`dayForMonth(year: number, month0: number, todayKey: string): string` (today in the current month, else the 1st)

- [ ] Failing tests, implement, pass, commit

### Task 2: Phone calendar

**Files:** `CalendarPage.tsx`, `MobileMonthGrid.tsx`, `MonthGrid.tsx`

- [ ] `shiftMonth` also selects `dayForMonth(...)`
- [ ] Header row (title, prev, next, bell, more) and second row (Month | Agenda, Today)
- [ ] Titles | Dots moves to the "…" sheet as "Month layout"; "Go to today" leaves it
- [ ] `MobileMonthGrid` takes `selectedKey` / `onSelectDay` instead of its own state
- [ ] + always passes `selectedKey`; tiles 11px; out-of-month dates full opacity

### Task 3: Laptop

**Files:** `AppShell.tsx`, `CalendarPage.tsx`, `DayPanel.tsx`

- [ ] `PLAN_ITEMS` group in the sidebar; remove the two bare header icons
- [ ] `DayPanel` gets `kicker` and `emptyText`; agenda view shows "Next up"

### Task 4: Verify and document

- [ ] `npm test`, `npm run typecheck`, client build
- [ ] Browser check at 360, 390 and 1440px, light and dark
- [ ] Update `CLAUDE.md`
