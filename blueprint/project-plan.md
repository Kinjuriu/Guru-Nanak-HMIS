# Project Plan

GNRSH HMIS, built at Claude Impact Lab: Health, Nairobi, 28 to 29 November 2026, by Stephane (data) and Charles (app). Full spec: `README.md`. Wireframes: `design/wireframes/`. Schema: `supabase/migrations/001_init.sql`.


## 1. Problem - What problem are we solving?

Guru Nanak Ramgarhia Sikh Hospital in Nairobi runs its day across separate systems or on paper: registering patients, booking appointments, writing clinical notes, ordering tests, admitting to wards and organising staff. When these jobs are split up:

- The same patient ends up with several records (for example "Mohammed Ahmed" and "Mohamed Ahmed"), so a doctor can miss an allergy recorded under another file.
- Booking requests (phone, WhatsApp, English and Kiswahili) slip through.
- Doctors type notes while the patient is talking, and visit notes take too long.
- When a nurse calls in sick, nobody can quickly tell who is free, qualified and under their hours limit.

**Purpose:** one portal with one shared patient record, built as an open-source prototype for the Claude Impact Lab: Health hackathon (Claude Community Kenya, Hackhouse Africa, 28 to 29 November 2026) and donated to the hospital. It solves problems from two tracks:

| Track | Problem | What the portal does |
|---|---|---|
| Front desk and outreach | Booking requests that slip | Find the patient by phone number, catch duplicates before booking, book from each doctor's calendar, read phone and WhatsApp requests in English or Kiswahili |
| Clinical and staffing | Visit notes that take too long | Record the visit with consent, Claude drafts a structured note, the clinician checks and approves it before anything is saved |
| Clinical and staffing | Cover for a missed shift | List staff who are free, qualified and under their hours limit; the shift manager picks or offers the shift by SMS |

Out of scope tonight: the rest of the Records track, health camp follow-up, "Where's my result?" for reception, and medicine requests.

**Design rules from the event, which shape every decision:**

1. Fictional data only. We generate our own test data.
2. Open source (MIT), donated to the hospital.
3. Staff decide, not the tool. The system suggests and flags; a person always confirms. Nothing from the AI is saved to a record until a clinician approves it, and duplicates are never merged automatically.

## 2. Users - Who is this for?

Hospital staff, each with their own login and a home screen for their role:

| Role | Main screens |
|---|---|
| Front desk | F1, F1b, F1c, F2 |
| Doctor | F3, F4, F7, F9 |
| Nurse | F3, F4, F8 |
| Shift manager | F5 |
| Admin | F6, F10 |

Patients are indirect users: they receive SMS confirmations, give or refuse recording consent, and read a privacy notice in English and Kiswahili. Children are registered with up to two guardians so either parent (or a grandmother) can bring them in. Doctors and nurses mostly use phones (installed as a PWA); front desk and doctors at their desks use desktop browsers.

Secondary audience for tonight: the hackathon judges watching a 5-minute demo.

## 3. Features - What does the MVP need?

- F1. Front desk: find a patient by phone number and book
- F1b. Front desk: duplicate check with side-by-side records and a recorded decision
- F1c. Front desk: child via guardian, with up to two guardians
- F2. Front desk: live appointments board and booking request inbox (Claude reads English and Kiswahili messages)
- F3. Doctor or nurse phone: record a visit with a consent banner, or photograph handwritten notes
- F4. Doctor or nurse phone: check and approve Claude's draft note, with gaps flagged and suggested orders
- F5. Shift manager: cover a missed shift with ranked candidates and SMS offers
- F6. Admin: roles grid and audit log
- F7. Doctor desktop: queue, patient chart, note panel and orders (including admit to ward)
- F8. Nurse: ward round, one card per bed, draft handover
- F9. Doctor: results inbox (imaging report, culture and sensitivity with resistance alert)
- F10. Admin: users and hospital settings
- Cross-cutting: login by role, English and Kiswahili language toggle, demo role switcher

## 4. Data - What are we storing?

All of it fictional in this repository. Main tables (owned by the data side, Stephane):

- Patients, guardians, possible duplicates (with score and reason)
- Services, appointments, booking requests (English and Kiswahili text)
- Visits, visit notes (including approval status), orders, results
- Beds and admissions
- Staff, roles, shifts, availability, cover offers
- Settings
- Audit log (who viewed or changed which record)

Files in Supabase Storage: photos of handwritten notes. Audio recordings are sent for transcription with consent; whether they are retained is a setting to decide and stated in the privacy notice.

Two database functions carry the core logic: `find_possible_duplicates(patient_id)` (flags at a score of 0.6 or more) and `cover_candidates(shift_id)`.

## 5. Tech - What stack are we using?

| Layer | Choice |
|---|---|
| Language | TypeScript |
| Frontend and server | Next.js (React); server routes keep API keys off devices |
| UI | Tailwind CSS and shadcn/ui, IBM Plex Sans, restyled to the hospital brand |
| Database, login, storage | Supabase (PostgreSQL) with row-level security; self-hostable later |
| Duplicate matching | `pg_trgm`, `fuzzystrmatch` |
| Speech to text | Browser MediaRecorder, then Whisper on the server (handles Kiswahili) |
| Note drafting, handwriting, booking requests, handover | Claude API |
| Translations | `next-intl` (English and Kiswahili files) |
| Mobile app | PWA with Serwist (Android and iPhone) |
| Data scripts | Python (`seed.py`, `accuracy.py`, `reset_demo.py`) |
| API testing | Postman |
| Hosting | Vercel and Supabase free tiers |

The only step leaving our own database is sending a transcript, photo or booking message to the Claude API (or audio to Whisper), and only with consent. For a fully closed network the hospital can self-host Supabase and swap in an offline speech model and a local language model.

## 6. Monetize - How will this make money?

It will not. The project is open source under the MIT licence and donated to Guru Nanak Ramgarhia Sikh Hospital. Running costs for the demo stay on free tiers (Vercel, Supabase). Ongoing cost to the hospital would be mainly Claude API and speech-to-text usage, which we will estimate for the closing slide of the demo ("cost").

## 7. UI/UX - How should this look and feel?

Calm, clinical, and quick to scan. Built to the hospital's brand, with no stock gradients or icon packs.

**The wireframes are the source of truth for the look.** The HTML wireframes already exist in the repo at `design/wireframes/` (one per feature, same number as the F-number, plus an `index.html`). Every page in the app replicates their theme: the same colours, typography, spacing, header with logo and yellow rule, buttons, badges, banners and tables. Pull the theme into shared Tailwind config and shadcn/ui tokens once (feature 1) so all screens reuse it, rather than restyling each page. Where this plan and a wireframe disagree on a visual detail, the wireframe wins.

- Colours: interface navy `#1F3A5F`, text `#1B2430`, muted text `#52606D`, borders `#D5DBE1`, page `#F4F6F8`
- Hospital logo in the header with a yellow `#FBD007` rule beneath it (never used for text)
- Red `#B42318` and orange `#8A3B00` only for warnings; green `#1E7B4F` for done
- Typeface: IBM Plex Sans; square corners
- 44 px minimum touch targets
- English and Kiswahili toggle on every screen
- Phone-first for the recording and approval flow (F3, F4, F8); desktop-first for front desk, doctor desktop and admin
- Floating windows that stay on screen for "next arrivals" (F2) and "next patient" (F7)
- The AI always shows as a draft that a person checks: gaps are flagged, suggested orders are chips the clinician confirms
- Wireframes: `design/wireframes/` (one per feature, same number), live canvas at https://claude.ai/artifact/69UgtnUU21dF87hV1tQt4U

## 8. Deployment - Where and how will this ship?

- **Host:** Vercel for the Next.js app; Supabase for database, login and storage
- **App type:** Next.js (React) web app, installable as a PWA
- **Build command:** `npm run build`
- **Start command:** `npm run start` (Vercel runs this itself; local development uses `npm run dev`)
- **Env vars (by name):** Supabase URL, Supabase anon key, Supabase service role key (server only), Claude API key (server only), speech-to-text key for Whisper (server only). Exact names live in `.env.example`.
- **Database:** Supabase Postgres, schema from `supabase/migrations/001_init.sql`, seeded with `python scripts/seed.py`
- **Storage:** Supabase Storage for handwritten note photos
- **Workers or cron:** none planned tonight; transcription and drafting run in server routes
- **Health check path:** not decided; `/api/health` proposed
- **Domain:** default Vercel domain for the demo
- **Demo reset:** `reset_demo.py` restores the demo data so the walkthrough can be rehearsed repeatedly
- **Self-hosting later:** the hospital can run Supabase on its own servers

## 9. Usage model and constraints

- **Scale:** a prototype for a 5-minute judged demo; real hospital user counts are not established
- **Operation:** internet-facing demo on Vercel and Supabase free tiers
- **Users:** trusted staff roles with separate logins; the demo adds a role switcher
- **Data:** fictional records only. No real patient data is used, stored or shared, ever
- **Compliance:** written to Kenya's Data Protection Act, 2019. A patient notice in English and Kiswahili covers what is collected and why, who sees it by role, that AI drafts notes and a clinician always checks them, that visits are recorded only with consent, retention, patient rights (see, correct, delete, refuse or withdraw consent), and how to reach the data protection officer
- **Security:** row-level security enforces what each role can see in the database (hiding a screen is never the only protection); an audit log records who viewed or changed which record; API keys stay on the server
- **Human in the loop:** clinician approval is required before any AI draft is saved; duplicates are linked only after front desk asks the patient and records how they confirmed, and an admin can undo a link
- **Recording consent:** the doctor tells the patient and records only with consent; if consent is refused, notes are handwritten and photographed
- **Explicit non-requirements:** the rest of the Records track, health camp follow-up, "Where's my result?" for reception, medicine requests, production-scale performance or availability guarantees, and multi-hospital (multi-tenant) use