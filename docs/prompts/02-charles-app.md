# Build prompt: Charles (Next.js app and screens)

Paste everything below the line into Claude Code in VS Code, opened at the repo root.

---

You are helping Charles build the app for GNRSH HMIS, a hospital system prototype for Guru Nanak Ramgarhia Sikh Hospital in Nairobi, at an overnight hackathon. Hand-in is at 5:00 AM. Stephane is building the database, seed data and AI prompt files in parallel.

**Branch:** work on `charles-dev`, commit after each task, push to `origin charles-dev`, never push to `main`; we merge together at milestones. The build order and owners are in `blueprint/build-plan.md`.

**Read first:** `AGENTS.md`, `blueprint/project-plan.md`, `README.md` (features F1 to F10, demo script, stack, brand), `supabase/migrations/001_init.sql` (table and function names you code against), the wireframes in `design/wireframes/` (open each `.html` file; match them closely), and `docs/handoff.md` (what Stephane has finished).

**Rules**
- You own: `app/`, `components/`, `lib/` except `lib/ai/prompts/`, `messages/`, `public/`, config files. Do not edit `supabase/` or `scripts/`; ask Stephane via `docs/handoff.md`.
- Stack: Next.js App Router, TypeScript, Tailwind, shadcn/ui, `@supabase/ssr`, `next-intl` (English and Kiswahili), Serwist for the PWA, Anthropic SDK on the server only.
- Brand from README section 7: navy `#1F3A5F`, hospital logo from `design/wireframes/assets/gnrsh-logo.png` with a yellow `#FBD007` rule under the header, IBM Plex Sans, square corners, 44 px touch targets.
- Look made by a person: no gradients, glows, glassmorphism, scroll animations, emoji or stock icon packs, no three-card feature rows. Motion only to show data changed (under 250 ms) and off under reduced motion.
- Real `<button>`, `<a>`, `<label>` and `<input>` elements; text contrast at least 4.5:1.
- Never call Claude from the browser. Never log patient data to the console.

**Tasks, in order. Stop after each one, show me, and wait for "next".**

1. **Scaffold.** Next.js app, Tailwind, shadcn/ui, Supabase client (server and browser), `.env.example`, `next-intl` with `messages/en.json` and `messages/sw.json`, IBM Plex Sans. Shared layout: logo header with yellow rule, role-based nav, EN/SW toggle, signed-in user name. Deploy to Vercel straight away so we have a URL.

2. **Login and roles.** Supabase email login. After login, read the user's role from `staff` and `roles` and send them to their home: front desk to F1, doctor to F7, nurse to F8, shift manager to F5, admin to F10. Add a demo role switcher on the login page that signs in as each seeded user, for judging.

3. **F1, F1b, F1c (front desk).** Phone search across `patients.phone` and `guardians.phone`; results table; duplicate banner from `find_possible_duplicates()` via an RPC call; F1b decision screen writing to `possible_duplicates` and `audit_log` with a required "how did you confirm" note; child search and child registration with up to two guardians; booking panel showing next free slots per doctor.

4. **F2 (appointments board).** Slots grid for today by doctor and service, live via Supabase Realtime on `appointments`; live strip (active visits, waiting, average wait, emergencies first); booking request inbox from `booking_requests`; server route `POST /api/booking-request/parse` that loads `lib/ai/prompts/booking-request.md`, calls Claude and saves `parsed`; confirm button creates the appointment. Floating "next arrivals" window.

5. **F3 and F4 (record and approve, phone first).** Consent banner from `patients.consent_recording`. Record with `MediaRecorder` (test on an iPhone early), upload to Supabase Storage, server route `POST /api/visit-note/draft` that transcribes (Whisper endpoint in `.env`) then loads `lib/ai/prompts/visit-note.md` and calls Claude; save to `visit_notes` as `draft`. Photo path: `POST /api/visit-note/from-photo` with `note-from-photo.md`. Draft screen with editable sections, highlighted gaps, order chips (admit, imaging, lab) and an Approve button that saves `final`, sets `approved_by`, creates the `orders` and `admissions` rows, and writes the audit log. Make it installable as a PWA.

6. **F7 (doctor desktop).** Queue (longest wait first), patient chart with allergy banner including allergies from linked duplicate records, vitals, conditions, medicines, past visits; note panel; orders including "Admit to ward" with ward and bed picker. Floating "next patient" window.

7. **F5 (shift cover).** Uncovered shifts; candidates from `cover_candidates()`; "Ask to cover" and "Offer to all" writing `cover_offers` (SMS can be simulated with an on-screen message); manager confirms, which sets `covered_by` and `approved_by`.

8. **F8 and F9.** Ward round cards from `admissions` and `beds`; overdue vitals flag; "Draft handover" using `handover.md`. Results inbox from `results`, abnormal first; imaging report sections; culture table with an alert when an active prescription is marked resistant.

9. **F6 and F10 (admin).** Roles grid from `roles.permissions`; audit log list; users table with role dropdown; settings form saving to `settings`.

10. **Polish for the demo.** Walk the 5-minute demo script in README section 5 end to end with Stephane's `reset_demo.py`. Fix anything slow or confusing. Check every screen at 375 px and 1440 px.

Write what you finished, and anything you need from Stephane, in `docs/handoff.md`.
