# Feature: Booking request inbox (F2 inbox)

**From build-plan:** feature 4b
**Build attempt:** 1
**Branch:** dev-charles
**Status:** verified

## Goal

Phone and WhatsApp booking requests, in English or Kiswahili, stop slipping. On the
appointments board, the front desk sees every open request, asks Claude to read it
into service, day, time and who it is for, sees which patients match the sender's
phone, and confirms a suggested (or another) free slot. Confirming books the
appointment, closes the request and shows a simulated SMS reply. Claude only reads;
a person always picks the patient and confirms.

## Design reference

Build the right-hand "Requests to confirm" panel of
`design/wireframes/02-front-desk-appointments-board.html` on the existing board page,
with the shared theme. Wireframe names, times and counts are illustrative. The
wireframe's "Pick another slot" button becomes a list of slot choices with the
suggestion pre-selected, which needs no extra screen.

## In scope

- An inbox panel on `/front-desk/appointments` headed "Requests to confirm (N)", listing requests with status `new`: urgent first, then oldest first. Each card shows channel, received time, language, the message as plain text, and the sender's phone.
- **Read with Claude** on a request that has no valid reading: a server action sends only the message, the demo date and the channel to Claude using `lib/ai/prompts/booking-request.md`, validates the JSON, and saves it to `booking_requests.parsed`. Seeded readings in the older shape count as unread.
- A read request shows "Claude read this as" (service, day, time, for whom, name and reason when given), a red "Possible emergency: call back now" banner when `urgent`, and a "Claude was unsure, check the message" note when confidence is below 0.6.
- **Phone matches:** patients with the sender's phone and children linked to it through `guardians`, as radio choices; one is pre-selected only when the reading names a person who matches, or when the reading is for a child or for self and exactly one record of that kind exists. No match shows a note to find or register the patient in Patients or Children and disables confirming.
- **Slot choices:** for bookable services (GEN, PAED, MAT, CAS), free slots on the preferred day (or the next 7 days when no day is given or that day is full), with a suggested slot pre-selected (first free slot matching the preferred time, otherwise the first free slot). LAB, IMG, PHARM and UNKNOWN show a note to book through Patients instead.
- **Confirm and send SMS:** books the chosen patient into the chosen slot through the same validation as F1 (`channel` = the request's channel), marks the request `confirmed` with `handled_by`, `appointment_id`, `matched_patient` and `suggested_slot`, writes audit rows, and shows a simulated SMS to the sender's phone in the request's language.
- **Close without booking:** with a required confirmation tick, marks the request `rejected` (for spam, duplicates or requests handled by phone) and writes an audit row.
- Errors stay on the card, translated and announced: Claude declined, Claude unreachable, invalid reading, slot taken, patient not linked to the phone, request already handled by someone else.
- The board's live refresh also listens to `booking_requests`.

## Out of scope

- Receiving real WhatsApp messages or SMS, sending real SMS
- Registering adult patients (no adult registration exists; F1c registers children)
- Editing Claude's reading by hand, reopening closed or confirmed requests, request history
- Auto-reading requests on page load (each Claude call is a deliberate click)
- Changes to `supabase/` (requests through `docs/handoff.md`)

## Build loop

Per `blueprint/config.json`: `workflow.stepReview` is `feature` (one review packet
at the end, no per-step approval pauses) and `workflow.checkpointCommits` is
`disabled`. `/complete` creates the final feature commit.

## Build steps

- [x] 1. **Reading contract (pure).** Add `lib/front-desk/requests.ts` with pure functions: validate a reading against the prompt's output schema (exact fields, enums, `preferred_day` as a real `YYYY-MM-DD` or null, `preferred_time` as morning, afternoon, evening, `HH:MM` or any, confidence between 0 and 1), map `service_code` to a bookable service code or none, choose the suggested slot from a slot list for a preferred day and time, and choose the pre-selected patient from phone matches and the reading.
  Done when: a one-off fixture script checks valid and invalid readings (missing field, wrong enum, bad date, the old seed shape), each time-of-day rule including an exact time, a full preferred day falling back to the next free slot, and patient pre-selection for name match, single child, single self and ambiguous cases; `npm run lint` passes.
- [x] 2. **Claude reader.** Add `lib/ai/booking-request.ts` (server only): load the system prompt and output schema from `lib/ai/prompts/booking-request.md` the same way `app/api/visit-note/_lib/claude.ts` does; call `claude-opus-5-5` with `output_config: { effort: "medium", format: { type: "json_schema", schema } }`, `max_tokens` 16000, no `fallbacks` (the prompt file's rule), a 60-second request timeout and at most one retry; treat `stop_reason` `refusal` as declined and any non-`end_turn` stop, unparsable JSON or a reading that fails step 1's validation as failed. The user message is exactly `Today is <Weekday> <YYYY-MM-DD> (Nairobi). Channel: <channel>.\nMessage:\n<raw_text>` using `demoNow()`.
  Done when: a one-off script calls the reader on the six example messages in `lib/ai/prompts/examples/booking-requests.json` and every result passes validation, and the Kiswahili paediatrics message reads as PAED, 2026-12-01, morning, child (matching `booking-01.output.json`). This makes about six real Claude calls.
- [x] 3. **Read action and inbox panel.** Add `readBookingRequest` to a new `lib/front-desk/request-actions.ts` (`"use server"`, `requireRole(["front_desk"])` first): load the request through the user session, require status `new`, call the reader, save `parsed`, and return a result key; nothing else changes on the row. Render the inbox panel on the board page from a server loader in `lib/front-desk/requests-data.ts`, with cards for unread and read requests as described, phone matches, slot choices and the suggested slot. Set `maxDuration` on the board route so a Claude call is not cut off.
  Done when (live, front desk account): the panel lists the four open seeded requests urgent first then oldest first, unread cards offer Read with Claude, reading the Kiswahili paediatrics request saves a valid reading and shows PAED, tomorrow morning, a child, with Amina and Yusuf Ahmed offered and neither pre-selected (two children, no name), and a slot on 1 December in the morning pre-selected; a refusal or failure shows its message on that card; a doctor account cannot call the action.
- [x] 4. **Confirm and close.** Extract the appointment-creation part of `bookAppointment` into a shared server-only helper used by both F1 and the inbox, so slot validation stays in one place. Add `confirmBookingRequest` and `closeBookingRequest` to `request-actions.ts`. Confirm: role check; request id, patient id and slot validated; request must be `new`; the patient must be linked to the request's phone (own phone or a guardian with that phone), checked on the server; the service is the reading's bookable service; create the appointment through the helper (`channel` = request channel); then update the request only `where status = 'new'`, and if no row changed, delete the appointment just created and return "already handled"; then write audit rows for the appointment and the request; redirect back to the board showing the booking and the simulated SMS (to the sender's phone, in the request language). Close: role check, required confirmation tick, update only `where status = 'new'`, audit row.
  Done when (live): confirming the Kiswahili request for Amina in the suggested slot creates one appointment (channel whatsapp) and marks the request confirmed with all four fields set and two audit rows; the SMS is in Kiswahili to 0733 908 112; confirming the same request again says it was already handled and creates nothing; a patient not linked to the phone and a taken slot are each refused with nothing written; closing without the tick is refused, with the tick marks the request rejected with an audit row; F1 booking still passes its existing checks after the refactor. Test rows are removed and the requests are restored to their seeded state.
- [x] 5. **Live refresh, strings, handoff, final gate.** Add `booking_requests` to the board's Realtime listener. Every new string in both message files with identical key sets. Add a handoff line if anything is needed from the data track. Restore every request and remove every test row.
  Done when: key parity passes, `npm run lint` and `npm run build` pass, and the seeded counts and the five requests' `status`, `parsed`, `handled_by`, `appointment_id` match the values recorded before the feature.

## Files / areas

- New: `lib/front-desk/requests.ts` (pure), `lib/front-desk/requests-data.ts`, `lib/front-desk/request-actions.ts`, `lib/ai/booking-request.ts`, `components/front-desk/inbox/` (panel, request card, read button, confirm and close forms)
- Changed: `app/front-desk/appointments/page.tsx` (panel, `maxDuration`), `lib/front-desk/actions.ts` (shared appointment helper), `components/front-desk/board/LiveRefresh.tsx` (also `booking_requests`), `messages/en.json`, `messages/sw.json`, possibly `docs/handoff.md`
- Untouched: `lib/ai/prompts/` (data track), `app/api/visit-note/`, `app/visits/`, `components/notes/`, `components/staffing/`, `supabase/`, `scripts/`

## Data / contracts

- **Reads and writes, user session only:** `booking_requests` (read; update `parsed`, `status`, `handled_by`, `appointment_id`, `matched_patient`, `suggested_slot`), `patients` and `guardians` (read for phone matches), `appointments` (insert, and delete only the appointment this action just created when the request was already handled), `services`, `settings`, `audit_log` (insert with own `staff_id`), RPC `bookable_doctors`. RLS from migration 003 allows all of this for the front desk only. No service-role key in app code.
- **Reading shape (`parsed`):** exactly the prompt file's output schema (`service_code`, `preferred_day`, `preferred_time`, `for_whom`, `patient_name`, `reason`, `urgent`, `language`, `confidence`). Anything else, including the seeded `{for, when, service}` shape, is treated as unread and replaced when read again. The reading is a suggestion only and never books by itself.
- **What goes to Claude:** the message text, the demo date and the channel. Never the phone number, patient records or staff data. Model `claude-opus-5-5`, effort medium, no fallback model, as the prompt file requires.
- **Request lifecycle:** `new` to `confirmed` (with `appointment_id`) or `rejected`. Both transitions are conditional on the row still being `new`, so two clerks cannot both act on one request; a lost race on confirm deletes the appointment it created.
- **Patient choice is a trust boundary:** the server re-derives the phone matches and refuses any patient not among them.
- **Audit:** confirm writes `create` on `appointments` and `update` on `booking_requests`; close writes `update` on `booking_requests`; reading writes nothing (no patient record changes).
- **Rendering:** request text is user-controlled and rendered as plain text (no HTML), with line breaks kept.

## Testing

- No test runner is configured, so tests are not a gate. Pure functions are checked with one-off fixture scripts.
- Step 2 and step 3 make real Claude API calls (roughly ten in total) using the project's `ANTHROPIC_API_KEY`; this costs a little and is needed to observe the reader.
- Live checks use the front desk demo account over HTTP; every test row is removed and every request is restored afterwards. No reseed.
- Browser-only behaviour (focus on errors, the panel at 375 px and 1440 px, live refresh of the panel) needs the user to look. No Browser tests command exists.

## Notes for the AI

- Follow the established Claude pattern in `app/api/visit-note/_lib/claude.ts` and the prompt file's call rules; do not edit Stephane's files.
- Keep the shared appointment helper's behaviour identical for F1 (re-run the F1 booking checks after the refactor).
- Work on `dev-charles`; do not commit or push.

## Open questions

Non-blocking, with the assumption each step uses.

1. **Close without booking.** Assumed in scope with a required tick, because requests with no matching patient (adults cannot be registered yet) would otherwise stay open forever. Remove it if the inbox should only ever confirm.
2. **SMS reply target and language.** Assumed: the sender's phone, in the request's language (not the patient's preference).
3. **Realtime for `booking_requests`.** The publication request from 4a is still open; until then the inbox refreshes with the board every 30 seconds.
4. **Atomic confirm.** Confirm uses a conditional update plus a compensating delete. A transactional database function like `approve_note()` would be stronger; that is a data-track change.

## Implementation notes (recorded during /implement)

- **Prerequisite:** the build was broken on `main` by a merge that dropped a comma in both message files; the data track fixed it in `be6ac23`, and `dev-charles` was fast-forwarded to it before any change.
- **Shared booking helper:** `lib/front-desk/booking.ts` (plain server module, not `"use server"`, so it is not callable from the browser) now holds slot validation and appointment insert for both F1 and the inbox; every caller checks the role first. F1's full booking suite passed again after the refactor.
- **Claude:** `lib/ai/booking-request.ts` read all six example messages into valid readings (six calls), and the live inbox check made two more. The Kiswahili paediatrics message read as PAED, 2026-12-01, morning, child; the emergency example came back urgent with CAS. The refusal path was not triggered live; it is covered by the `stop_reason` check.
- **Verified live (front desk account):** four open requests oldest first with the count; Read with Claude saves a valid reading and leaves the status `new`; a doctor cannot call the action; the card shows the reading, Fatuma, Amina and Yusuf with nobody pre-selected, and Dr Kaur's Tuesday 08:00 pre-selected as suggested; confirming for Amina books one `whatsapp` appointment, sets all four request fields and writes two audit rows; the Kiswahili SMS goes to 0733908112; a second confirm, a taken slot and a patient not linked to the phone each write nothing; closing needs the tick and then marks the request `rejected` with one audit row. All requests were restored exactly and all test rows removed.
- **Error display on stale cards:** when a request was handled elsewhere, the browser keeps the stale card and shows "already handled"; a fresh page simply no longer lists it.
- **Left for the user's browser:** focus on errors, the panel at 375 px and 1440 px, and the panel refreshing with the board.


<!-- blueprint:completion {"schemaVersion":2,"specBytes":15203,"specSha256":"17d088bdee6cadbaf605be4d9912e3b5862e790d3a1feb231bab198a6e63b0ac","branch":"refs/heads/dev-charles","head":"23f6fb05ef447235a3c9fd9a9c2b250133bb01bf","baseRef":"refs/heads/main","baseCommit":"fc333845ae3107b8a5a2d4bfeee5fa11a75e50d8","sourceTree":"c2039860809594d2b32fb6ed1bc0c17aa12e0129","landing":"local-merge","absentOptional":[]} -->

## Findings

### 4b/F-16 [P2] closed - Feature commit adds DEMO.md with the shared password for every demo account in plain text

**File:** DEMO.md:7
**Found:** 2026-11-29 by /audit independent (scope: current; lens: security)
**Why it matters:** The 4b commit (`af3d463`, not yet pushed) adds a demo runbook that prints one shared password for all six demo logins, including admin, on an internet-facing Vercel and Supabase deployment of a project the overview says is open source. Anyone reading the repository could sign in to the hosted demo, change seeded data before the judged demo, and spend Claude API credit through Read with Claude and the visit-note flow. The file is also outside the spec's Files / areas list. The value is not repeated here.
**Suggested fix:** Before pushing, remove the password from `DEMO.md` (say where to get it, for example a private team channel), and rotate the demo accounts' password if it was ever shared publicly. Keep the rest of the runbook, or move it to its own docs change. No current requirement is lost.
**Resolution:** Closed 2026-11-29 by /audit independent (scope: current, target `23f6fb0`). `git ls-tree -r --name-only 23f6fb0` lists no `DEMO.md`; `git log --all -- DEMO.md` returns no commit (the earlier `af3d463` is not reachable); `.gitignore:36` ignores `DEMO.md` (`git check-ignore -v DEMO.md` confirms) and the local copy shows as ignored. A scan of the `fc33384..23f6fb0` diff found no password, API key or service-role key. Rotating the demo password stays advisable only if the old commit was ever pushed, which this review cannot verify offline.

## Independent review

**Status:** passed
**Target commit:** 23f6fb05ef447235a3c9fd9a9c2b250133bb01bf
**Base commit:** fc333845ae3107b8a5a2d4bfeee5fa11a75e50d8
**Base ref:** main
**Spec hash:** 17d088bdee6cadbaf605be4d9912e3b5862e790d3a1feb231bab198a6e63b0ac
**Prepared by:** claude
**Builder model:** claude-opus-5-5
**Requested reviewer:** claude
**Requested model:** claude-opus-5-5
**Requested execution:** automatic
**Requested at:** 2026-11-29T01:54:10Z
**Workflow:** regular
**Check required:** no
**Reviewer adapter:** claude
**Reviewer model:** claude-opus-5-5
**Reviewer context:** fresh subagent
**Actual execution:** automatic
**Reviewed at:** 2026-11-29T01:57:20Z
**Scope:** current
**Lenses:** quality, security, performance, tests
**Verdict:** passed
**Check result:** not-required

### Handoff

Review the active spec and the complete `<base>..<target>` delta in a fresh
session or isolated subagent without the builder conversation. Run all Audit lenses from scratch.
Run Check when required above. Do not edit product code, accept findings, or
reuse the existing findings as the review scope.

### Commands

- `git rev-parse HEAD`: pass (equals Target commit)
- `git merge-base main 23f6fb05ef447235a3c9fd9a9c2b250133bb01bf`: pass (equals Base commit)
- `sha256sum blueprint/context/current-feature.md`: pass (equals Spec hash)
- `git status --short`: pass (only review.md and findings.md modified)
- `git diff fc33384..23f6fb0` (stat and full diff of all 15 files): pass
- `git ls-tree -r --name-only HEAD`, `git log --all -- DEMO.md`, `git check-ignore -v DEMO.md`: pass (DEMO.md not tracked, in no reachable commit, ignored at .gitignore:36)
- Secret pattern scan of the diff (API keys, JWTs, service-role, password assignments): pass (no matches; .env.example values are empty)
- `npm run lint`: pass
- `npx --no-install tsc --noEmit -p .`: pass
- i18n key parity script over messages/en.json and messages/sw.json: pass (identical key sets; every inbox error, note, channel, language, time and forWhom key used by the code exists)
- `/check`: not run (Check required: no)

### Evidence

- Range `fc33384..23f6fb0` has two commits. `be6ac23` is the teammate's two-line comma fix in both message files; it was treated as context only. `23f6fb0` is the 4b feature.
- Authorization: the three exported functions in `lib/front-desk/request-actions.ts` (`"use server"`) call `requireRole(["front_desk"])` first. `requireRole` uses `auth.getUser()`. `handled_by` and audit `staff_id` come from the verified profile. `lib/front-desk/booking.ts` and `requests-data.ts` are not `"use server"`, so the write helpers `createAppointmentForSlot` and `audit` cannot be called from the browser. `actions.ts` exports only its four existing actions plus types.
- Trust boundaries in confirm: request id, patient id and doctor id are checked with `isUuid`, and the start must be a valid date. The request must be `new`. The service comes from the stored reading after `parseReading` re-validates it, never from the form. The patient must be in the server's own re-derived `phoneCandidates(from_phone)`. The doctor and slot must be in `loadAvailability` for that service and pass `hasConflict`. The channel is limited to the allowed list.
- RLS in migration 003 allows front-desk select, update and delete on `booking_requests` and `appointments` (so the compensating delete is permitted), and audit inserts only with the user's own `staff_id`. The service-role key is not used in app code.
- Claude call (`lib/ai/booking-request.ts`): model `claude-opus-5-5`, `output_config` with effort medium and a `json_schema` format taken from the prompt file, `max_tokens` 16000, no `fallbacks` and no beta header, timeout 60 s, `maxRetries` 1. A `refusal` maps to declined. A non-`end_turn` stop, a missing text block, bad JSON or a reading that fails `parseReading` maps to failed. Only the demo date, the channel and the raw text are sent; the phone number and patient records are not.
- Prompt injection: the request text is untrusted. Its output is limited by the schema and by `parseReading` (exact keys, enums, a real date, confidence from 0 to 1). The reading only pre-fills choices among patients linked to the phone, and a person always confirms. The text is rendered as escaped React text with `whitespace-pre-line`, with no `dangerouslySetInnerHTML`.
- Confirm race: the conditional update `.eq("status","new").select("id")` claims the request. If no row comes back, the action deletes its own appointment (F-18 still applies). Two audit rows are written after the claim, and close writes one audit row.
- Forms: radio groups are scoped per form, error IDs are unique per request, and `ErrorAlert` has `role="alert"` and receives focus. The fieldsets reference the error, the radios are `required`, and slot chips are visually hidden radios inside labels with a visible focus style.
- Performance: availability is memoised per service inside `loadInbox`. Phone candidate queries still run once per request (F-20 still applies).
- Tests: no test runner is configured, so there are no skipped or focused tests to inspect. Behaviour was not exercised in this review (no server, no Claude call).

### Findings

- F-16 changed from open to closed (DEMO.md is no longer tracked, is in no reachable commit, and is ignored)
- F-17, F-18, F-19, F-20 re-examined and still present in the target code; left unchanged (all P3)
- New: F-21 [P3] open, slot choices show only the suggestion's day and the first four slots per doctor
- New: F-22 [P3] open, Claude reader failures are swallowed without any server log
- No P0 or P1 finding is open or fixed

### Remaining risk

- No live or browser verification in this review: no dev server, no Supabase, no Claude call. Runtime behaviour relies on the builder's recorded live checks.
- No unit test runner and no Browser tests command exist. Focus on errors, the 375 px and 1440 px layouts and Realtime refresh remain unverified (Realtime also depends on the open publication request in docs/handoff.md).
- `npm run build` was not run in this review. Lint and typecheck pass.
- Prompt injection can still mislead the reading, for example by suppressing `urgent` on a real emergency. This is limited by showing the raw message on every card and by human confirmation.
- Confirm is not atomic (F-04, F-05, F-18). The data-track function `confirm_booking_request()` is still pending.
- Whether the old commit containing the demo password was ever pushed cannot be verified offline. If it was, rotate the demo password.

## Try it now

1. Sign in as `front-desk@demo.gnrsh.test` (password in `.env.local` as `DEMO_PASSWORD`) and open **Appointments**.
2. In "Requests to confirm", select **Read with Claude** on the Kiswahili WhatsApp message ("Habari, nataka kumleta mtoto wangu..."): it reads as Paediatrics, 1 December, morning, for a child.
3. Choose Amina Ahmed, keep the suggested slot (Dr Kaur, Tuesday 08:00) and select **Confirm and send SMS**: the booking and a Kiswahili SMS to 0733 908 112 appear, and the request leaves the inbox.
4. This writes real rows and calls Claude; run `scripts/reset_demo.py` afterwards.
