# Calendar and navigation refresh: design

Date: 2026-12-22. Project 1 of 4 in the UI refresh (then: group page, tasks, event voting and editing).
Prototype: https://claude.ai/artifact/Eqjf78n4ZBKaQ5omgkFCaj

## Why

The calendar's controls are hard to find. On phone, changing month needs a swipe nobody is told about, and
Month/Agenda is one unlabelled icon. On laptop, Routines and Countdowns are two bare icons. The month grid itself
is right: the owner calls the title tiles "the best view", and they must stay on every screen size.

## Goals

- Month change, Month/Agenda and Today are visible and labelled on phone.
- Routines and Countdowns are named in the laptop sidebar.
- + on phone creates the event on the day you selected.
- Phone tiles are slightly easier to read, with nothing taken away.

## Non-goals

- No change to the backend, the database, event data or the event form.
- Starting a vote, and editing or deleting events: project 4.
- Group page, tasks and habits: projects 2 and 3, and PR #13.
- App logo: after the four projects (see "Later").

## Must not regress

- Title tiles stay the default month view on phone and laptop. Tapping a tile opens the event; tapping a day or
  "+N more" opens the day sheet on phone.
- Weekends keep `var(--weekend)` in every view.
- Phone keeps the notifications bell and badge, swipe to change month, the week strip above the agenda, the
  floating + at the bottom right, and the "Me" tab.
- Laptop keeps "New event" in the header and the calendar filter in the sidebar.

## What the code does today

| Point | Today | Result |
|---|---|---|
| Phone + in Month view | Passes no date (`CalendarPage.tsx`) | Fix |
| Phone tiles | 10.5px, titles wrap to two lines | Better than the prototype's single line: keep the wrap |
| Laptop day panel order | Already sorted by time (`eventsOnDay`) | No work needed |
| Dates outside the month | `--text-3` and also 60% opacity | Remove the opacity |
| Phone header | Bell is present; the prototype left it out | Keep the bell |
| Phone "…" sheet | Already has Today, Routines, Countdowns, calendars | Keep, small change |

## Approaches

- **A. Change the existing components in place (picked).** Edit `CalendarPage`, `AppShell`, `MonthGrid` and
  `DayPanel`. Small diff; the grid, sheets and data loading are untouched.
- **B. Split `CalendarPage` (806 lines) into phone and laptop pages first.** Cleaner in the long run, but it mixes a
  large refactor with a visual change and makes regressions harder to spot.
- **C. Rebuild the views from the prototype.** Closest to the mockup, but it throws away working behaviour the
  prototype never had: multi-day bars, swipe, Google events, loading and error states.

## Design

### Phone

```
December 2026            <  >  bell  ...
[ Month | Agenda ]              ( Today )
Mon Tue Wed Thu Fri Sat Sun
  title tiles, unchanged                (+)
```

1. Header row: title, previous, next, bell, "…". Every button is 44px.
2. Second row: Month | Agenda (`Segmented`, full width) and a Today button. This replaces the list/grid icon.
   Previous and next change the month in both views.
3. The Titles | Dots switch moves into the "…" sheet as "Month layout", so there is one row of controls above the
   grid instead of two. It keeps its saved setting (`eventli.mobileMonthLayout`) and Titles stays the default.
   "Go to today" leaves the sheet, because Today is now visible.
4. + opens New event on the selected day in both views. The day is today until you pick another.
5. Tiles: 11px instead of 10.5px, still wrapping to two lines, still up to three per day and then "+N more".
6. Below 380px wide the title uses the short month ("Sep 2026") so the four buttons fit.

### Laptop

1. Sidebar: a "Plan" group under the main nav, with Routines and Countdowns, icons and active state. It lives in
   `AppShell`, so it shows on every page. The calendar filter stays below it, on the calendar page only.
2. Header: title, previous, next, Today, Month | Agenda, New event. The two bare icons go.
3. Day panel in Month view: the selected day, as today.
4. Day panel in Agenda view: labelled "Next up", it shows the first day after today that has events and is not
   filtered out. With none, it says "Nothing else coming up."

### Both

Dates outside the current month use `--text-3` at full opacity.

### Code shape

- `lib/monthGrid.ts`: new pure helper `nextDayWithEvents(events, afterKey): string | null`. Multi-day events count
  on each day they cover.
- `DayPanel`: optional `kicker` and `emptyText` props.
- `AppShell`: a `PLAN_ITEMS` list rendered with the existing `nav-item` class.
- Colours come from the existing tokens, so light and dark both follow.

## Found while building

- Busy weeks on phone overlapped the week below (already the case before this work). Weeks now grow to fit their tiles.
- The Dots layout kept its own selected day; the page now owns it, so + uses it there too.

## Edge cases

- Previous/next in phone Agenda selects the 1st of the new month, or today when it is the current month.
  Otherwise the list would keep starting from the old day.
- Changing month in Month view by button or swipe does the same, so + never adds to a day that is off screen.
- On `/routines` and `/countdowns` the matching Plan item is highlighted and no main nav item is.
- Loading, error and "updating" indicators keep their current behaviour.

## Testing

- Vitest for `nextDayWithEvents`: next day, skips empty days, multi-day event, none left, across a year change.
- `npm test`, `npm run typecheck` and the client build pass.
- Rendered check at 360px, 390px and 1440px, in light and dark: month, agenda, "…" sheet, day sheet, Plan group.

## Left to the builder

Exact spacing, and whether the phone header becomes its own small component.

## Later: app logo

A lowercase "e" in Inter, white on a black rounded square, with the reverse for dark surfaces. It replaces
`favicon.svg`, `icons/icon-192.png` and `icons/icon-512.png`, may sit beside the sidebar wordmark, and needs a
padded maskable version for Android. It gets its own small design step.
