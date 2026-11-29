# GNRSH HMIS - Project Overview

<!-- blueprint:source-hash b8a843719d9abfc4e4db26361add99b8b90bad93b01bfc941b53b6ebd613d306 -->

> One portal with one shared patient record for Guru Nanak Ramgarhia Sikh Hospital, Nairobi: front desk booking with duplicate checks, AI-drafted visit notes a clinician approves, and shift cover. An open-source (MIT) prototype built for the Claude Impact Lab: Health hackathon (28 to 29 November 2026) and donated to the hospital.

## Problem

The hospital runs registration, booking, clinical notes, orders, ward admission and staffing across separate systems or on paper. The same patient ends up with several records (so an allergy under another file is missed), booking requests slip, visit notes take too long, and nobody can quickly tell who can cover a sick colleague's shift.

Event design rules: fictional data only; open source (MIT); staff decide, not the tool. Nothing from the AI is saved until a clinician approves it, and duplicates are never merged automatically.

## Users

Hospital staff with their own login and a role home screen. Patients are indirect users (SMS confirmations, recording consent, bilingual privacy notice). Hackathon judges watch a 5-minute demo.

| Role | Screens | Device |
|---|---|---|
| Front desk | F1, F1b, F1c, F2 | Desktop |
| Doctor | F3, F4, F7, F9 | Phone (PWA) and desktop |
| Nurse | F3, F4, F8 | Phone (PWA) |
| Shift manager | F5 | Desktop |
| Admin | F6, F10 | Desktop |

Children are registered with up to two guardians so either parent or a grandmother can bring them in.

## Usage model

- **Scale and operation:** prototype for a judged demo; internet-facing on Vercel and Supabase free tiers; real hospital user counts not established
- **Users:** trusted staff roles with separate logins; the demo adds a role switcher
- **Data:** fictional records only; no real patient data used, stored or shared
- **Compliance:** written to Kenya's Data Protection Act, 2019 (bilingual patient notice, retention, patient rights, data protection officer contact)
- **Security:** database row-level security enforces role access (hiding a screen is never the only protection); audit log of views and changes; API keys server-side only
- **Human in the loop:** clinician approval before any AI draft is saved; duplicates linked only after front desk asks the patient and records how they confirmed; an admin can undo a link
- **Recording consent:** record only with consent; if refused, handwritten notes are photographed
- **Non-requirements:** rest of the Records track, health camp follow-up, "Where's my result?" for reception, medicine requests, production-scale performance or availability guarantees, multi-hospital use

## Features

App features in build order (the data track owns schema, RLS, seed data, duplicate logic, AI prompt files and privacy notice). Headline feature: **5 (record, draft and approve)**. Each screen replicates its wireframe in `design/wireframes/` (same number); where plan and wireframe differ on a visual detail, the wireframe wins.

1. **Scaffold, shared layout, language toggle, deploy** - Next.js project, theme tokens extracted from the wireframes, shared layout, `next-intl` EN/SW toggle, PWA setup, first Vercel deploy.
2. **Login and role home screens** - Supabase login by role, a home per role, demo role switcher.
3. **Front desk (F1, F1b, F1c)** - phone search and booking, duplicate check with recorded decision, child registration via up to two guardians.
4. **Appointments board and booking requests (F2)** - live board, active/waiting strip, floating next-arrivals window, Claude-read English and Kiswahili request inbox.
5. **Record, draft, approve (F3, F4)** - consent banner, recording with Whisper, handwritten-note photo read by Claude, draft with flagged gaps and order chips, saved only on approval; tested on iPhone.
6. **Doctor desktop (F7)** - waiting queue, floating next-patient window, chart with allergy banner, note panel, orders including admit to ward.
7. **Shift cover (F5)** - uncovered shifts by urgency, ranked candidates with reasons for hidden staff, ask one or offer to all by SMS, manager confirms.
8. **Ward round and results (F8, F9)** - card per bed with draft handover; results inbox with imaging report and culture resistance alert.
9. **Admin (F6, F10)** - roles grid, audit log, users with role dropdown, hospital settings.
10. **Demo walkthrough** - full Mohammed Ahmed demo at phone and desktop widths; check theme against wireframes.

## Data model

Defined in `supabase/migrations/001_init.sql` (data track owns it; app code against these names). All ids are `uuid` unless noted.

> Locked shapes: table and function names, the `status`/`kind`/`channel` check values, and the JSON shapes below. Ask the data track via `docs/handoff.md` before assuming changes.

### patients

- `hospital_number` (text, unique, e.g. GN-004512), `first_name`, `middle_name`, `last_name`, `sex` (F|M), `date_of_birth`, `national_id`, `phone` (null for most children)
- `preferred_language` (en|sw), `allergies` (text[]), `consent_recording` (bool), `consent_at`, `source` (new|migrated), `created_at`
- Indexed on `phone` and trigram name

### guardians

- `child_id` -> patients, `guardian_patient_id` -> patients (when the guardian is also a patient), `full_name`, `relationship`, `phone`, `position` (1|2), unique per (`child_id`, `position`)

### possible_duplicates

- `patient_a`, `patient_b` -> patients, `score` (0 to 1), `reason`, `status` (open|same_person|different_people|escalated), `decided_by` -> staff, `decided_at`, `decision_note`
- Function `find_possible_duplicates(p_id, min_score = 0.6)` returns `other_id`, `score`, `reason`

### services, roles, staff

- `services`: `code` (GEN, PAED, MAT, LAB, IMG, CAS, MED_WARD), `name_en`, `name_sw`, `kind` (outpatient|inpatient|lab|imaging|pharmacy); wards are services
- `roles`: `name` (front_desk, doctor, nurse, nurse_in_charge, shift_manager, admin), `inherits` (text[]), `permissions` (jsonb, e.g. `{"patients":"edit"}`)
- `staff`: `user_id` -> auth.users, `full_name`, `role_id`, `cadre`, `qualifications` (text[]), `licence_expiry`, `employment_type` (regular|locum), `department`, `max_hours_week` (default 45), `phone`, `active`

### appointments, booking_requests

- `appointments`: `patient_id`, `service_id`, `staff_id`, `starts_at`, `ends_at`, `status` (requested|confirmed|checked_in|in_service|done|no_show|cancelled), `channel` (phone|whatsapp|online|walk_in), `priority` (normal|emergency), `checked_in_at`
- `booking_requests`: `received_at`, `channel`, `language`, `raw_text`, `from_phone`, `parsed` (jsonb, e.g. `{"service":"PAED","when":"tomorrow morning","for":"child"}`), `matched_patient`, `suggested_slot`, `status` (new|confirmed|rejected), `handled_by`, `appointment_id`

### visits, visit_notes, orders, results

- `visits`: `patient_id`, `appointment_id`, `service_id`, `staff_id`, `started_at`, `vitals` (jsonb `{bp, pulse, temp, weight}`)
- `visit_notes`: `visit_id`, `source` (audio|photo|typed), `transcript`, `draft` and `final` (jsonb `{complaint, history, examination, assessment, plan, gaps[]}`), `status` (draft|approved), `approved_by`, `approved_at`
- `orders`: `visit_id`, `kind` (lab|imaging|prescription|admission|follow_up), `detail`, `status` (ordered|in_progress|resulted|done|cancelled), `ordered_at`
- `results`: `order_id`, `patient_id`, `report` (jsonb: imaging `{technique, comparison, findings, impression}`; culture `{organism, cfu, sensitivities[{drug, result}]}`), `abnormal`, `reported_by`, `reported_at`, `seen_by`, `seen_at`

### beds, admissions

- `beds`: `ward_id` -> services, `label`
- `admissions`: `patient_id`, `visit_id`, `ward_id`, `bed_id`, `admitted_by`, `admitted_at`, `reason`, `discharged_at`

### shifts, availability, cover_offers

- `shifts`: `staff_id` (null once absent), `service_id`, `required_cadre`, `required_qualification`, `starts_at`, `ends_at`, `status` (scheduled|absent|offered|covered), `absent_reason`, `covered_by`, `approved_by`
- `availability` (mostly locums): `staff_id`, `starts_at`, `ends_at`
- `cover_offers`: `shift_id`, `staff_id`, `sent_at`, `response` (accepted|declined), `responded_at`
- Function `cover_candidates(p_shift)` returns `staff_id`, `full_name`, `employment_type`, `hours_this_week`

### settings, audit_log

- `settings`: `key` (text pk), `value` (jsonb)
- `audit_log`: `id` (bigserial), `at`, `staff_id`, `action` (view, create, update, link_duplicate, approve_note, offer_cover), `table_name`, `record_id`, `detail`

### Access

`my_role()` returns the signed-in user's role name. RLS starter rules: front desk and admin write patients and duplicates; doctors, nurses and nurse in charge own visits, notes, orders, results and admissions; shift manager, nurse in charge and admin write shifts and offers; only admin reads `audit_log`; any signed-in role may insert audit rows.

Files in Supabase Storage: photos of handwritten notes. AI prompt files live in `lib/ai/prompts/` (for example `booking-request.md`, `visit-note.md`, `note-from-photo.md`, `handover.md`), owned by the data track.

## Tech stack

- **TypeScript, Next.js (React)** - screens and server routes; routes keep API keys off devices
- **Tailwind CSS, shadcn/ui, IBM Plex Sans** - UI restyled to the hospital brand
- **Supabase (PostgreSQL)** - login, storage, row-level security, realtime; self-hostable later
- **`pg_trgm`, `fuzzystrmatch`** - duplicate name matching
- **MediaRecorder then Whisper (server)** - speech to text, handles Kiswahili
- **Claude API (server)** - note drafting, handwriting, booking requests, handover
- **`next-intl`** - English and Kiswahili message files
- **Serwist** - PWA for Android and iPhone
- **Python** - `seed.py`, `accuracy.py`, `reset_demo.py`
- **Postman** - API testing

Only a transcript, photo or booking message sent to Claude (or audio to Whisper) leaves our database, and only with consent. A closed network could self-host Supabase with offline speech and local language models.

## Monetization

Not in v1. Open source under MIT and donated to the hospital; demo runs on free tiers. Ongoing cost would be mainly Claude API and speech-to-text usage, estimated for the demo's closing slide.

## UI/UX

Calm, clinical, quick to scan. Wireframes in `design/wireframes/` are the source of truth; theme tokens are set once in feature 1.

- Navy `#1F3A5F`, text `#1B2430`, muted `#52606D`, borders `#D5DBE1`, page `#F4F6F8`; logo header with yellow `#FBD007` rule (never for text); red `#B42318` and orange `#8A3B00` only for warnings; green `#1E7B4F` for done
- IBM Plex Sans, square corners, 44 px touch targets, EN/SW toggle on every screen
- Phone-first: F3, F4, F8. Desktop-first: front desk, doctor desktop, admin
- Floating windows: next arrivals (F2), next patient (F7)
- AI output always a draft: gaps flagged, orders as chips the clinician confirms

Screens (route names are not yet decided; `> TODO` at feature 1):

- F1 find and book, F1b duplicate check, F1c child via guardian, F2 appointments board
- F3 record visit, F4 approve draft, F5 shift cover, F6 roles and audit
- F7 doctor desktop, F8 ward round, F9 results, F10 users and settings
- Login with demo role switcher; role home screens

## Deployment

- **Host:** Vercel (app), Supabase (database, login, storage); default Vercel domain for the demo
- **Type and commands:** Next.js web app and PWA; `npm run build`, `npm run start` (local: `npm run dev`)
- **Env vars:** Supabase URL, anon key, service role key (server only), Claude API key (server only), Whisper endpoint or key (server only); exact names in `.env.example`
- **Database:** `supabase/migrations/001_init.sql`, seeded with `python scripts/seed.py`; `reset_demo.py` restores demo state
- **Workers or cron:** none; transcription and drafting run in server routes
- **Health check:** `/api/health` proposed, not decided

## Open questions

> Resolve in the plans or with the data track, then re-run `/overview`.

1. **Allergies across linked records vs RLS.** F7 must show allergies from linked duplicate records, but `possible_duplicates` is readable only by front desk and admin, and the schema has no explicit link table (only `status = 'same_person'`). Doctors cannot currently find linked records. Needs a data-track decision (policy, view, or function).
2. **Tables without RLS.** 14 of 19 tables enable RLS; `services`, `roles`, `beds`, `availability` and `settings` do not. F6 and F10 write `roles` and `settings`, which the plan says the database should enforce by role.
3. **Whisper config.** The plan says a "speech-to-text key" while `.env.example` has `WHISPER_ENDPOINT` only.
4. **Audio retention** is undecided (plan section 4); it must be settled and stated in the privacy notice.
5. **Route names and health check path** are undecided.
6. **Nurse and shift manager data access.** Shift manager has no read access to `patients` or `visits` (fine for F5). Nurse cannot write `patients`; confirm nothing in F3 or F8 needs it.
7. **Postman** is in the stack but no build item covers it; treat as an ad hoc tool unless you want a feature.
8. **Brand wording.** The plan says "no stock icon packs"; shadcn/ui bundles `lucide-react` by default, so icons need a hand-made or inline approach. Confirm.
