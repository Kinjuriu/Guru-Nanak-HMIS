# Feature: Front desk screens (F1, F1b, F1c)

**From build-plan:** feature 3
**Build attempt:** 1
**Branch:** dev-charles

## Goal

A front desk user can find a patient by phone number, see every record linked to
that number (own number or as a guardian), catch possible duplicate records and
record a human decision about them, book an appointment from each doctor's free
slots or check a walk-in in, and find or register a child through a guardian's
phone. Everything reads and writes the shared Supabase record through the
signed-in user's own session, so row-level security (RLS) stays in force.

## Design reference

Build from `design/wireframes/01-front-desk-find-and-book.html`,
`01b-front-desk-duplicate-check.html` and `01c-front-desk-child-via-guardian.html`,
using the shared theme and components from features 1 and 2 (`components/layout/`,
`components/ui/`, `Banner`, `Badge`, `Table`, `Button`). The wireframe numbers
(visit counts, times, names) are illustrative; real values come from the database.
Deliberate differences from the wireframes:

- F1c adds a required Sex field to "Register a new child" because `patients.sex` is NOT NULL and the wireframe has no such input.
- Header nav for the front desk becomes Patients (`/front-desk`) and Children (`/front-desk/children`); the wireframe's Appointments and Doctors' calendars items arrive with feature 4 and are not added as dead links.

## In scope

**F1 - find and book (`/front-desk`)**
- Phone search by GET form (`?phone=`). The number is normalised to digits only (see Data / contracts). Results list every `patients` row with that phone plus every child linked through a `guardians` row with that phone: name, hospital number, sex and date of birth (with "child" for under 18), how the record links to the number (Own number, or Guardian with the relationship), and last visit (service and date, or "Never seen").
- Possible duplicate banner above the results when `find_possible_duplicates()` returns a pair at or above the `duplicate_score_threshold` setting that has no decision yet, linking to F1b. Decided pairs behave as in the contracts below. Booking is never blocked by a banner.
- Selecting a record (Open) shows the booking panel for that patient: outpatient service select, next free slots per doctor (30-minute slots from the doctor's shifts, minus existing appointments), "Book and send SMS (<language>)" and "Check in now as walk-in".
- Booking creates a confirmed appointment and shows a simulated SMS in the patient's language (nothing is sent). Walk-in check-in creates a checked-in appointment.
- Loading, empty, invalid-phone, not-found, slot-taken and unexpected-error states, all translated and announced.

**F1b - duplicate check (`/front-desk/duplicates`)**
- Side-by-side records: name, hospital number and origin (registered year or imported from old system), date of birth and sex, phone, national ID masked to its first four characters plus `****` (or "not recorded"), allergies, and completed visits (from appointments).
- The system's reason and score text ("same date of birth, same phone, names 79% similar") and a callout when the two allergy lists differ.
- A required "How did you confirm?" text and three decisions: Same person (link records), Different people, Not sure (escalate). The decision, who made it, when and how it was confirmed are saved on `possible_duplicates` and in `audit_log`. Records are never merged; linking keeps both records readable.

**F1c - child via guardian (`/front-desk/children`)**
- Search by a guardian's phone (GET `?phone=`): who the number belongs to (name and relationship) and the children linked to it, each with date of birth, guardians (name and relationship), last visit and an Open link into F1.
- Register a new child: full name, date of birth, sex, guardian 1 (prefilled from the search when it identified the guardian, otherwise entered: name, relationship, phone) and an optional guardian 2 (name, relationship, phone). Before saving, check for a child with a similar name and the same date of birth under either guardian's phone; a match stops registration with a clear choice (open the existing child, or register anyway as a different child with a required confirmation note). A new child is registered and the user lands in F1 with the booking panel open for the child.
- Demo mode (no session) shows a notice that patient data needs a real staff sign-in and runs no queries.

## Out of scope

- Appointments board, booking request inbox, doctors' calendars (feature 4)
- Admin undo of a link, merging records, editing patients, searching by name or hospital number
- A real SMS provider; SMS is simulated on screen and recorded in the audit log only
- Auditing of record views (no side effects during page render; see Open questions)
- Check-in of already booked appointments, waiting queue, triage vitals (feature 6)
- Changes to `supabase/` (RLS, functions, constraints): request through `docs/handoff.md`
- AI drafting, recording, results and anything clinical

## Build loop

Per `blueprint/config.json`: `workflow.stepReview` is `feature` (one review packet
at the end, no per-step approval pauses) and `workflow.checkpointCommits` is
`disabled`. `/complete` creates the final feature commit. This is the largest
feature so far; if review shows it should have been split, F1b and F1c are the
natural seams.

## Build steps

- [x] 1. **Foundations.** Add `lib/demo-clock.ts` (a single exported `demoNow()` returning the fixed demo instant `2026-11-30T09:02:00+03:00` and the Nairobi time zone constant), `lib/front-desk/phone.ts` (pure `normalizePhone`), and a `staffId` field on `StaffProfile` (select `staff.id` in `lib/auth/session.ts`). Give the front desk its nav items (Patients, Children) in `components/layout/Header.tsx` with translated labels; other roles keep Home. Create empty route files `app/front-desk/duplicates/page.tsx` and `app/front-desk/children/page.tsx` only when a later step fills them (no placeholder pages).
  Done when: `npm run lint` and `npm run build` pass, a one-off script (not committed) checks `normalizePhone` on `0712 345 678`, `0712-345-678`, `+254712345678`, `254712345678`, `712345678` (rejected), letters, empty and 11 digits, and a signed-in front desk user's header shows Patients and Children.
- [x] 2. **F1 search and results.** Replace the `/front-desk` placeholder with the search page (GET form, label above input, 44 px Search button). A server-only loader in `lib/front-desk/patients.ts` returns patients with that phone, children linked through `guardians.phone` with the guardian relationship, and each person's last visit from `appointments` (latest with `starts_at` at or before `demoNow()` and status `done`, `checked_in` or `in_service`, with the service name). Results capped at 20 rows with a visible "more results" note. Demo mode (no real profile) shows the notice and no queries. Every query uses the user's session client.
  Done when (needs the seeded database and a front desk login): searching `0712 345 678` and `+254712345678` both list Mohammed Ahmed (own number), Mohamed Ahmed (own number) and Amina Ahmed (guardian, father); an invalid number shows an inline translated error with the input described by it; an unknown valid number shows the empty state; a doctor account opening `/front-desk` is redirected to `/doctor`.
- [x] 3. **Duplicate banner.** For the listed patients, call `find_possible_duplicates(p_id, min_score)` through the session client with the `duplicate_score_threshold` setting, look up any `possible_duplicates` rows for the pair in either order, and show the banner for undecided pairs (no row, or status `open`) linking to `/front-desk/duplicates?patient=<id>&other=<id>`. A pair with status `same_person` shows a "linked records" note on both rows; `different_people` shows nothing; `escalated` shows the banner marked as escalated. RPC failure shows a non-blocking warning, never a silent pass.
  Done when: with the seeded `same_person` pair for Mohammed Ahmed and Mohamed Ahmed the results show the linked note and no open banner; a pair with a score at or above the threshold and no row shows the banner with the correct link (checked against a planted pair from `scripts/planted_duplicates.json`); `different_people` and `escalated` rows render as specified (checked by temporarily creating rows with the service key and deleting them afterwards).
- [ ] 4. **Free slots.** Add pure `lib/front-desk/slots.ts` (`computeFreeSlots`) and its loader: for the chosen outpatient service, bookable doctors are active staff with the `doctor` role who have a `shifts` row for that service with status `scheduled` or `covered` (the working person is `covered_by` when covered, otherwise `staff_id`); slots are `appointment_minutes` long, start at or after `demoNow()` within the next 7 days, stay inside the shift, and exclude any overlap with that doctor's appointments that are not `cancelled` or `no_show`. Show the first 3 free slots per doctor as radio options inside the booking form, formatted in Africa/Nairobi ("Today 9:30", weekday names after). Service select is a GET form with a Show slots button. The booking panel appears when `patient=<id>` is present and valid.
  Done when: a one-off script checks `computeFreeSlots` on fixtures (shift edges, an overlapping appointment, a cancelled appointment not blocking, a slot straddling the shift end, "now" inside a shift, an absent shift ignored); live, General consultation on the demo day lists Dr Daniel Otieno and Dr Esther Wambui with slots that match their shifts and existing appointments, and Casualty never lists the absent doctor.
- [ ] 5. **Book and walk-in.** Add `lib/front-desk/actions.ts` (`"use server"`) with `bookAppointment` and `checkInWalkIn`, each calling `requireRole(["front_desk"])` first and taking the actor from the session profile. `bookAppointment` validates ids (UUID format), the service (an outpatient service), and that the posted slot is in the freshly computed free list for that doctor and service; re-checks for a conflicting appointment immediately before inserting `appointments` (`status` `confirmed`, `channel` `phone`, `staff_id` the doctor, `ends_at` = start + `appointment_minutes`); writes an `audit_log` row (`create`, `appointments`); redirects to a confirmation view showing the simulated SMS (patient's `preferred_language`; for a patient without a phone, addressed to guardian 1's phone; hidden when the `sms_confirmations` setting is false). `checkInWalkIn` inserts `status` `checked_in`, `channel` `walk_in`, `starts_at` = `demoNow()`, `checked_in_at` = `demoNow()`, with an optional doctor chosen in a select (default unassigned) and writes an audit row. Forms use `useActionState` with translated, focused error alerts and a disabled pending state.
  Done when (live): booking a free slot creates one `confirmed` appointment and the SMS text appears in English or Kiswahili per the patient's language; booking the same slot again is rejected with the slot-taken message and creates no row; a forged slot value is rejected; a walk-in creates one `checked_in` appointment; each success has one `audit_log` row; a doctor account POSTing the action is refused. Test rows are deleted afterwards.
- [x] 6. **F1b duplicate check.** Build `/front-desk/duplicates` showing the two records side by side with the contract fields, the reason text, the allergy-difference callout, and the decision form. Add `decideDuplicate` to `actions.ts` (role check, ids validated, the pair must be a current candidate from `find_possible_duplicates` or an existing `possible_duplicates` row; score and reason are taken from the RPC, never from the form; the pair is stored in canonical order; a required trimmed confirmation note of 1 to 500 characters; status set to `same_person`, `different_people` or `escalated` with `decided_by`, `decided_at`, `decision_note`; one `audit_log` row, action `link_duplicate` for same person and `update` otherwise). A pair already `same_person` or `different_people` shows its decision (who, when, how) read-only with no buttons; `escalated` can be decided again.
  Done when (live): an undecided planted pair can be decided each of the three ways, with the note required (empty and whitespace-only are rejected with a focused error), exactly one `possible_duplicates` row per pair regardless of which side is opened, the row and audit entry carry the signed-in staff id, a crafted request for a non-candidate pair is rejected, and a decided pair shows no decision buttons. Test rows are deleted afterwards.
- [x] 7. **F1c guardian search.** Build `/front-desk/children` with the guardian phone search and results: who the number belongs to, linked children with date of birth, guardians (name and relationship), last visit, and an Open link to `/front-desk?phone=<guardian phone>&patient=<childId>`. A number that is not a guardian shows the empty state with a pointer to register a child.
  Done when (live): `0733 908 112` shows Fatuma Ahmed (mother) with Amina Ahmed (guardians Fatuma and Mohammed) and Yusuf Ahmed (guardian Fatuma); `0712345678` lists Amina; an unknown number shows the empty state; the page is front-desk only.
- [x] 8. **F1c register child.** Add the registration form (child full name split into first and last name on the last space, at least two words; date of birth; sex; guardian 1; optional guardian 2) and `registerChild` in `actions.ts`. Validate: date of birth is a real date, not after `demoNow()` and under 18 years; names, relationship and phones trimmed with length limits (names 100, relationship 40); phones normalised; guardian 2 all-or-nothing; guardian 1 and 2 phones differ or are the same person only if intended (same phone allowed). Run the child duplicate check (same date of birth and name similarity at or above 0.6 between the child and every child linked to either guardian phone); on a match return the match without saving, and allow "register anyway" only with a required confirmation note, which then also records the pair as `different_people` with that note. Generate `hospital_number` as `GN-` plus the next 6-digit number after the current maximum, retrying up to 3 times on a unique violation. Insert `patients` (`source` `new`, `consent_recording` false, `preferred_language` from guardian 1's record when it is a patient, otherwise the current UI language) and one or two `guardians` rows (`position` 1 and 2, `guardian_patient_id` only when the server confirms a patient with that exact phone), write an `audit_log` row (`create`, `patients`), and redirect to `/front-desk?phone=<guardian 1 phone>&patient=<new id>`.
  Done when (live): registering a new child under Fatuma Ahmed creates one patient, one guardian row at position 1 linked to Fatuma's patient record, and lands in F1 with the booking panel for the child; adding a second guardian creates position 2; a same-DOB similar-name child is stopped with the existing record shown and cannot be registered without the note; an under-18 violation, missing sex and a malformed phone are each rejected with a focused error; two concurrent registrations get different hospital numbers. Test rows are deleted afterwards.
- [x] 9. **Strings, handoff, final gate.** Make sure every new string exists in `messages/en.json` and `messages/sw.json` with identical key sets (checked by a one-off script). Add a line to `docs/handoff.md` for the data track: the front desk now relies on a decision write plus audit insert as two separate calls, double-booking has no database constraint, child duplicate checking runs in app code because there is no pre-insert function, and any of these could move into transactional functions or constraints on request. Remove every test row created by earlier steps, confirming the seeded counts are unchanged.
  Done when: message key parity passes, the handoff line exists in the log format, the seeded counts (patients, guardians, appointments, `possible_duplicates`, `audit_log`) match the counts recorded before the feature, and `npm run lint` and `npm run build` pass.

## Files / areas

- New: `app/front-desk/page.tsx` (replaced), `app/front-desk/duplicates/page.tsx`, `app/front-desk/children/page.tsx`
- New: `lib/demo-clock.ts`, `lib/front-desk/{phone,patients,slots,duplicates,actions}.ts` (names may merge; pure functions stay separate from queries)
- New: `components/front-desk/` (search form, results table, duplicate banner, booking panel, booking and walk-in forms, SMS preview, duplicate comparison, decision form, child results, register-child form)
- Changed: `lib/auth/session.ts` (`staffId`), `components/layout/Header.tsx` (front desk nav), `messages/en.json`, `messages/sw.json`, `docs/handoff.md`
- Untouched: `supabase/`, `scripts/`, `design/`, `README.md`, `lib/ai/prompts/`

## Data / contracts

- **Reads/writes (user session only, no service-role key):** `patients`, `guardians`, `appointments`, `services`, `settings`, `possible_duplicates`, `audit_log`; RPCs `find_possible_duplicates`, `bookable_doctors` and `staff_display_names` (the last two proposed, see Implementation notes). Under the current RLS the front desk reads `patients`, `appointments`, `shifts`, `staff`, and writes `patients`, `guardians`, `appointments`, `possible_duplicates`, `audit_log`. It cannot read `visits`, so "last visit" and visit counts come from `appointments`.
- **Phone normalisation:** strip spaces, hyphens and parentheses; `+254` or `254` followed by 9 digits becomes `0` plus those 9 digits; the result must match `^0\d{9}$`, else the input is invalid. Stored and queried as digits only (`0712345678`), per the data track.
- **Time:** all screens use `demoNow()` as "now" (fixed 30 Nov 2026 09:02 Nairobi, matching the seed and wireframes) and format with the Africa/Nairobi zone. Timestamps are written as ISO 8601 with offset.
- **Free slots:** as in step 4; slot identity is `<doctorStaffId>|<startsAtISO>`; a slot is bookable only if it is in the freshly computed free list at submit time.
- **Duplicate pair storage:** `possible_duplicates.patient_a` is the lexicographically smaller UUID string, `patient_b` the larger; lookups check both orders. A pair with `same_person` or `different_people` is final for front desk; `escalated` and `open` can be decided. Score and reason always come from the RPC, never from the request. Linking never changes patient rows.
- **Child duplicate check:** same date of birth and normalised name similarity at or above 0.6 (lowercase, collapsed whitespace, normalised edit-distance ratio) against children linked to either guardian phone. It mirrors the database rule only as far as needed because there is no pre-insert function.
- **Hospital number:** `GN-` plus a zero-padded 6-digit number, one above the current maximum; unique violations retry up to 3 times. Name split: last whitespace-separated word is `last_name`, the rest `first_name`, `middle_name` null.
- **Action result shape:** server actions used with `useActionState` return `{ error: <key> } | undefined` and redirect on success; error keys map to translated messages; no raw database text is shown. Expected error keys are stable per action (for example `invalid`, `slotTaken`, `notAllowed`, `duplicateFound`, `unexpected`).
- **Actor and authorization:** every action calls `requireRole(["front_desk"])` and uses `staffId` from the verified profile for `decided_by` and `audit_log.staff_id`; ids from forms are validated as UUIDs and re-read server-side. Layout guards alone are not trusted.
- **Atomicity:** each flow is several separate calls (no transaction without a database function). Order: main write, then `audit_log`. If the audit insert fails after the main write, the action reports `unexpected`, logs a message without personal data, and leaves the main write in place. This is a known gap recorded for the data track.
- **Concurrency:** double booking is prevented only by the freshness check immediately before insert; there is no database constraint.
- **Privacy:** national ID is masked at render (first four characters plus `****`); search phone numbers appear in URL query strings; nothing personal is logged to the console or server logs; user-entered text is rendered as plain text.

## Testing

- No test runner is configured, so tests are not a gate. Pure logic (`normalizePhone`, `computeFreeSlots`, pair ordering, child name similarity, name split) is checked with one-off scripts and reported in the review packet, not committed.
- Live evidence needs the seeded Supabase project and the six demo accounts (front desk: `front-desk@demo.gnrsh.test`). Live checks run over HTTP with a signed-in front desk session and, where a write is exercised, remove their test rows afterwards with the service-role key from a one-off script; no seeded data is left changed and no reseed is run.
- The seed currently holds Mohammed's pair as `same_person` (afternoon stage), so an open-pair flow is tested with another planted pair or temporary rows, not by reseeding.
- Visual and keyboard checks (375 px and 1440 px, focus order, error announcement, slot radios) need the user to look. No Browser tests command exists; do not claim automated browser coverage.

## Notes for the AI

- Follow `coding-standards.md`: server components by default, `'use client'` only for forms that need `useActionState`, no `any`, no comments that restate code, no em dashes in generated text.
- This feature handles personal and sensitive patient data and writes shared records, so an independent review is expected at completion.
- Work on `dev-charles`. Do not commit or push; `/complete` handles that.
- Reuse feature 2's patterns: `getStaffProfile`, `requireRole`, translated focused error alerts like `LoginForm`, and the existing `Banner`, `Badge`, `Table`, `Button`.
- Demo mode: with no real profile the pages show the notice and run no queries; never fall back to the service-role key.
- Never use the service-role key in app code. It may be used only by one-off verification scripts outside the repo to create and remove test rows.

## Open questions

Non-blocking, with the assumption each step uses.

1. **Phone numbers in URLs.** Search uses GET (`?phone=`), so numbers end up in browser history and server logs. Assumed acceptable for the fictional-data prototype; a POST flow would avoid it at the cost of reloadable results.
2. **Demo clock.** Assumed a fixed `demoNow()` of 30 Nov 2026 09:02 Nairobi, per the data track's note that the demo day is fixed; confirm, or ask Stephane to reseed with `--day`.
3. **Walk-in doctor.** Assumed an optional doctor select, default unassigned; the queue in feature 6 will need to handle unassigned walk-ins.
4. **Child registration fields.** Assumed a required Sex field (schema NOT NULL, absent from the wireframe) and an age limit of under 18.
5. **View auditing.** Assumed record views are not written to `audit_log` in this feature (page renders stay side-effect free). The admin audit screen in feature 9 would then show changes only.
6. **Database support.** The data track could add a transactional "record decision plus audit" function, a double-booking exclusion constraint, and a pre-insert child duplicate function. The app works without them but is weaker.
7. **Size.** One feature covers three screens and five write flows; say if you want it split into F1, F1b and F1c builds before implementing.

## Implementation notes (recorded during /implement)

- **Live RLS differs from the repo.** On the live project the front desk reads 0 of 132 `shifts` and 1 of 30 `staff` rows (its own), and `audit_log` inserts must carry the user's own `staff_id` (which the actions do). The repo's `001_init.sql` would allow both reads. With the user's approval, the app now reads doctors and shifts only through a proposed read-only function `bookable_doctors(p_service, p_from, p_days)` and display names through `staff_display_names(p_ids)`. Both are drafted for the data track in `docs/proposals/front-desk-booking.sql` and requested in `docs/handoff.md`; neither is applied.
- **Effect until applied:** the booking panel shows "Free slots are not available yet"; booking, and walk-in with a chosen doctor, return a clear "not available yet" error; walk-in without a doctor works; the duplicate decision shows "a staff member" instead of the decider's name.
- **Steps 4 and 5 stay unchecked.** `computeFreeSlots` passed its one-off fixture checks, and the walk-in, refusal and forged-input paths passed live, but the live free-slot listing and booking done-whens cannot run until the function exists.
- **Seed changed during the session.** The data track reseeded to the morning stage (Mohammed's pair is `open` again, `audit_log` dropped to 1 row). The cleanup baseline was re-recorded before any test write.
- **Wireframe item not built:** the F1 "Register new patient" (adult) button is out of scope; only child registration (F1c) exists.
