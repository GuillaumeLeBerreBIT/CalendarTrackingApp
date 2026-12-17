# Eventli calm UI prototype

Standalone visual review of the existing Calendar, Tasks/Shopping, Groups and
Habits pages. No connection to the API or production database. All changes use
sample data in this browser's localStorage. Reset demo restores the examples.

Run from the repository root:

    python3 -m http.server 4179 --bind 127.0.0.1 --directory output/ui-exploration/browser-prototype

Open http://127.0.0.1:4179

Try creating an event with a wishlist; preview its owner/guest view; switch Month
and Agenda; complete tasks; paste shopping items; create a group; log habits.
Habits quantities/history are proposals. Daylight, Soft sage and Midnight share
the same spacing and component structure.
