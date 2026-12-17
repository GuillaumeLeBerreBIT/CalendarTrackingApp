# Eventli — design review, round two

Open http://127.0.0.1:4180/ for the comparison board.

Separate interactive artifacts:
- crisp.html — source sidebar, compact toolbar, event popover
- soft.html — floating material chrome, nonmodal right inspector
- compact.html — narrow rail, week/agenda workspace, inline editor

Each accepts ?screen=calendar, ?screen=event, or ?screen=tasks. Add &preview=1
to hide review chrome inside an iframe. Mobile previews render at 390px; desktop
previews at 1000px. The board scales previews for comparison and links to actual
size. Phone sections and small structural wireframes remain visible alongside
polished studies. Shared tabs change the same screen across all directions.

Run from the repository root:

    python3 -m http.server 4180 --bind 127.0.0.1 --directory output/ui-exploration/design-studio

Sample interactions persist only in this browser's localStorage, separately per
direction. No API, database, auth, notification, or production connection exists.
The board saves local notes and a shortlist. Reset sample data restores a concept.

## Everyday capture
- Click a date or press N; enter title/date/time/calendar; Enter or Cmd/Ctrl+Enter saves.
- Visibility is separate from invitations. New events invite only the creator
  unless other people are explicitly checked.
- Add wishlist gifts in a disclosure. Enter moves through gift fields;
  Cmd/Ctrl+Enter is explicit event save.
- Tasks have inline Enter-to-add, keep focus, and start unassigned.
- Mobile retains due dates, assignments, month arrows and 44px day/event targets.
- Compact mobile uses agenda instead of a miniature hourly grid.
- Expanded editor sections scroll; save controls remain sticky.

## Review record

Professional product design reviewer:
- Removed stacked slogans/breadcrumb headings; one combined calendar toolbar.
- 176px conventional source sidebar, 194px floating material sidebar, 58px rail.
- 19px page headings, one icon family reused from Eventli, local 4/8px grouping.
- Material is restricted to chrome; editor surfaces stay opaque.
- Three creation models instead of three palettes.

Daily-use reviewer:
- Self-only invite and unassigned-task defaults; visibility clearly distinguished.
- Gift Enter must not save the whole event.
- Guard queued dialog close so reopening doesn't collapse compact inspector.
- Include all-day/off-hours events in week view.
- Preserve editor fields when crossing the mobile breakpoint.
- Reveal saved event's calendar if hidden.
- Task due dates can be cleared.
- Board controls wrap on narrow widths; habit rows stack with 44px controls.

Verification:
- concept.js, studio.js and icons.js syntax checks pass.
- Chrome: rendered three-column board, synchronized event comparison, desktop
  compact editor, gift entry without accidental save, keyboard event save,
  owner/guest switch and reservation feedback.
- Rendered 390px mobile event forms inside live board iframes; month arrows and
  essential fields remain visible, options expand separately.
- Further full-size task testing was left to the user when they began exploring
  the live prototype. Source-reviewed quick-task handler retains focus.

These are design proposals. No application source or production deployment was
modified. Production feature completeness, accessibility certification, and backend
integration are outside this exploration.
