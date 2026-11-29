# Feature: Appointments board (F2 board)

**From build-plan:** feature 4a
**Build attempt:** 1
**Branch:** dev-charles
**Status:** verified

## Goal

Give the front desk one live view of today: a grid of time slots per doctor (and
per service for appointments without a doctor), a strip with active visits,
people waiting and the average wait (emergencies first), and a floating "next
arrivals" window that stays on screen. Free slots are dashed and lead straight
into booking. The board updates itself when appointments change. Read-only: this
feature writes nothing; booking stays in F1 and the request inbox is feature 4b.

## Design reference

Build from `design/wireframes/02-front-desk-appointments-board.html` with the
shared theme and components (`PageContainer`, `Banner`, `Table`, `Button`,
`Badge`). Wireframe names, counts and times are illustrative. Differences:

- The right-hand "Requests to confirm" panel is feature 4b; this feature leaves room for it but does not build it.
- "Check in walk-in" links to Patients (`/front-desk`), because a walk-in needs a patient first.
- "Doctors' calendars" in the wireframe nav is not built (no feature owns it); the front desk nav gains Appointments only.

## In scope

- Route `/front-desk/appointments` (front desk only through the existing layout guard), nav item Appointments.
- Heading with the demo day ("Today, Monday 30 November", translated) and a GET service filter (All services or one service).
- **Grid:** rows are `appointment_minutes` slots from the `outpatient_hours` open time to close time on the demo day. Columns are (a) each doctor with a shift that day, from `bookable_doctors`, labelled "Service · Doctor", and (b) one column per service that has that day's appointments without a doctor, labelled with the service. Cells show each appointment starting in that slot as "initial. surname · status" (emergency marked); a doctor's empty slot inside the shift and at or after "now" is a dashed Free link into booking; earlier free slots are plain "Free"; slots outside the shift are empty. Cancelled appointments are not shown.
- **Strip:** active visits (`checked_in` or `in_service`), waiting (`checked_in`), average wait (minutes from `checked_in_at` to now over those waiting), and a short list: emergencies first, then waiting longest first, then in service, as "initial. surname · service · state · minutes".
- **Floating "Live · next arrivals" window:** fixed in a corner (the page reserves space at the bottom so no row stays hidden under it), can be minimised and restored; lists appointments starting in the next 60 minutes with arrived or not arrived, doctors free now (on shift now and not `in_service`), and the number of unassigned walk-ins waiting.
- **Live updates:** a Supabase Realtime subscription on `appointments` refreshes the board; if the subscription is not available, the board refreshes every 30 seconds and says so.
- **Free slot to booking:** a Free link opens Patients with the service and slot carried along; after the front desk finds and opens the patient, that slot is offered and pre-selected in the booking panel.
- Loading, empty (no doctors on shift, no appointments), demo-mode and unexpected-error states, translated.

## Out of scope

- Booking request inbox, Claude reading, confirming requests (feature 4b)
- Any write: check-in, status changes, cancelling, moving appointments
- Doctors' calendars view, other days than the demo day, printing
- Changes to `supabase/` (request through `docs/handoff.md`)

## Build loop

Per `blueprint/config.json`: `workflow.stepReview` is `feature` (one review packet
at the end, no per-step approval pauses) and `workflow.checkpointCommits` is
`disabled`. `/complete` creates the final feature commit.

## Build steps

- [x] 1. **Prerequisites and live-update check.** Run `npm install` after asking (network): `@anthropic-ai/sdk` is in `package.json` and the lockfile but not installed in this checkout, so `npm run build` currently fails. Then check with a one-off script (not committed) that a signed-in front desk user receives a Supabase Realtime `postgres_changes` event on `appointments` when a test row is inserted and deleted with the service-role key. If no event arrives, add a request to `docs/handoff.md` for the data track to add `appointments` to the `supabase_realtime` publication, and continue (the polling fallback covers it).
  Done when: `npm run build` passes, and the Realtime result (event received or not) is recorded in the spec's notes.
- [x] 2. **Board model (pure).** Add `lib/front-desk/board.ts` with pure functions: build the slot rows from opening hours and slot length, place appointments into doctor and unassigned columns, classify each doctor cell (appointments, free bookable, free past, outside shift), compute the strip numbers and list, compute next arrivals and doctors free now, and the short display name ("M. Ahmed").
  Done when: a one-off fixture script checks rows for 08:00 to 18:00 at 30 minutes, an appointment straddling two rows, cancelled hidden, free past vs free future, outside-shift cells, average wait rounding, emergency ordering, the 60-minute arrival window, a doctor in service not counted as free, and `npm run lint` passes.
- [x] 3. **Board page and grid.** Add `app/front-desk/appointments/page.tsx` and server loaders in `lib/front-desk/board-data.ts`: today's appointments with patient first and last name, service and doctor id (user session); `bookable_doctors` for each outpatient service (or the filtered one) for the demo day; `outpatient_hours` and `appointment_minutes` settings. Render the heading, filter, and grid (scrollable table, accessible column headers, Free links). Demo mode shows the notice and runs no queries. Add the Appointments nav item.
  Done when (live, front desk account): the grid has a column per doctor on shift that day (for example Dr Daniel Otieno and Dr Esther Wambui for General) and unassigned service columns, every non-cancelled appointment of the day appears in the right row and column (checked against an independent query), free cells match the doctors' shifts minus appointments, the filter narrows the columns, and a doctor account is redirected away.
- [x] 4. **Strip and floating window.** Render the strip above the grid and the floating window (client component for minimise and restore only; data comes from the server render). The window is a labelled region, its toggle a real button with `aria-expanded`, the page keeps enough bottom space that every row can be scrolled clear of it, and at 375 px it starts minimised.
  Done when (live): the strip's numbers and list match an independent calculation from the database for the demo time, and the window lists the next-hour arrivals, free doctors and waiting walk-ins as calculated independently.
- [x] 5. **Live updates.** Add a small client component that subscribes to `postgres_changes` on `appointments` with the browser Supabase client and calls `router.refresh()` (debounced) on any event, and also refreshes every 30 seconds regardless (a subscribed but unpublished table fails silently, so subscription status cannot detect it). Show one neutral note ("Updates automatically..."). Unsubscribe and clear timers on unmount.
  Done when: an open board picks up a change made elsewhere without a manual reload, within about 30 seconds now and within about a second once the table is published (the user observes this in the browser). Test rows are removed.
- [x] 6. **Free slot to booking.** Free links go to `/front-desk?service=<id>&slot=<doctorId|ISO start>`. The F1 search form, results Open links and booking panel carry `service` and `slot`; when the patient is opened, the booking panel selects that service and pre-selects that slot if it is still free (it is added to the doctor's options even when it is not among the first three). A taken or invalid slot is ignored with a short note.
  Done when (live): following a Free link, searching a number and opening a patient shows the slot pre-selected, booking it succeeds through the existing action, and a stale slot shows the note instead. Test rows are removed.
- [x] 7. **Strings, handoff, final gate.** Every new string in both message files with identical key sets; a handoff line if step 1 needed the publication change; test rows removed with counts back to the baseline.
  Done when: key parity passes, `npm run lint` and `npm run build` pass, and the seeded counts match the baseline recorded before the feature.

## Files / areas

- New: `app/front-desk/appointments/page.tsx`, `lib/front-desk/board.ts`, `lib/front-desk/board-data.ts`, `components/front-desk/board/` (grid, strip, floating window, live refresher)
- Changed: `components/layout/Header.tsx` (Appointments nav), `app/front-desk/page.tsx`, `components/front-desk/PhoneSearchForm.tsx`, `components/front-desk/ResultsTable.tsx`, `components/front-desk/BookingPanel.tsx` (carry and pre-select `service` and `slot`), `messages/en.json`, `messages/sw.json`, possibly `docs/handoff.md`
- Untouched: `supabase/`, `scripts/`, `app/api/visit-note/`, `app/visits/`, `lib/ai/`

## Data / contracts

- **Reads only, user session:** `appointments` (today, with `patients(first_name, last_name)` and `services`), `services`, `settings` (`outpatient_hours`, `appointment_minutes`), RPC `bookable_doctors` (migration 005). No writes, so no audit rows. No service-role key in app code.
- **Day and time:** the demo day and "now" come from `demoNow()`; times are shown in Africa/Nairobi. Day window for queries: Nairobi midnight to midnight of the demo day.
- **Status labels:** `requested` "Requested · needs confirming", `confirmed`, `checked_in` "Checked in", `in_service` "In service", `done`, `no_show` "No-show"; `cancelled` hidden. `priority = emergency` is marked on every view.
- **Free slot link:** `slot` is `<doctor staff id>|<ISO start>` as used by F1 booking; F1 re-validates it against fresh availability, so the link carries no authority.
- **Live updates:** Realtime is a refresh signal only; the server render is the source of truth and RLS applies to it. The subscription filters nothing sensitive client-side and receives only what RLS lets the front desk read.
- **Privacy:** the board shows initial and surname only, never phone numbers or national IDs.

## Testing

- No test runner is configured, so tests are not a gate. The pure board functions are checked with one-off fixture scripts reported in the review packet.
- Live evidence uses the front desk demo account over HTTP and independent database queries; the Realtime check uses a one-off Node script with the front desk session and service-role inserts that are deleted afterwards.
- The browser-only behaviour (live refresh on screen, minimise and restore, 375 px and 1440 px layout, focus order) needs the user to look. No Browser tests command exists.

## Notes for the AI

- Reuse `bookable_doctors` through `lib/front-desk/availability.ts` patterns, `computeFreeSlots` logic where it fits, `demoNow`, `format.ts`, and the F1 components. Keep the pure board model separate from queries.
- Do not touch Stephane's `app/api/visit-note/`, `app/visits/` or `lib/ai/`.
- Work on `dev-charles`; do not commit or push.

## Open questions

Non-blocking, with the assumption each step uses.

1. **Realtime publication.** Unknown whether `appointments` is in `supabase_realtime`; step 1 checks, and the 30-second refresh covers the gap.
2. **"Doctors free now".** Assumed: on shift at "now" and not currently `in_service` with anyone.
3. **Board day.** Assumed: the demo day only, no date picker.

## Implementation notes (recorded during /implement)

- **Realtime check (step 1):** a signed-in front desk channel on `appointments` reached `SUBSCRIBED`, but a service-role insert and delete produced no events, so the table is most likely not in the `supabase_realtime` publication. Requested in `docs/handoff.md`. Because a silent subscription cannot be detected, the board always refreshes every 30 seconds and uses Realtime on top (step 5 revised).
- **Install:** `npm install` restored `@anthropic-ai/sdk`; it also rewrote `package-lock.json` with `"peer": true` metadata only, which was reverted.
- **Floating window:** a fixed window cannot avoid covering some column at every scroll position, so the page reserves bottom space instead (In scope and step 4 wording revised).
- **Verified live (front desk account, independent database queries):** 20 rows from 08:00 to 17:30; 8 columns (6 doctors, Imaging and Laboratory without a doctor); all 29 non-cancelled appointments in the right cell; free bookable cells exactly equal to shifts minus appointments after "now" for outpatient services; filter; role guard; strip 8 active, 7 waiting, 11 minutes average (mean 10.5 rounded half up); emergency first; 7 next-hour arrivals; 1 waiting walk-in; free link to F1 pre-selects the slot, books through the existing action, and a stale link says the slot is gone. All test rows removed; counts match the baseline.
- **User-confirmed in the browser:** the board picked up a change made in another tab without a reload (step 5). Minimise and restore, 375 px and 1440 px layout and focus order were not separately reported.
