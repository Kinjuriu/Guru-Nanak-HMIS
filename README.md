# GNRSH HMIS

**A hospital management information system (HMIS) prototype for Guru Nanak Ramgarhia Sikh Hospital, Nairobi.**
Built overnight at Claude Impact Lab: Health (Claude Community Kenya, Hackhouse Africa, 28 to 29 November 2026) by Stephane and Charles.

> Prototype only. Every record in this repository is fictional. No real patient data is used, stored or shared, ever.

- Wireframes: open `design/wireframes/index.html` in a browser, or the live canvas at https://claude.ai/artifact/69UgtnUU21dF87hV1tQt4U
- Database: `supabase/migrations/001_init.sql`
- Build prompts: `docs/prompts/`
- Task list: `CHECKLIST.md`

---

## 1. What this is

An HMIS is the software a hospital uses to run its day: registering patients, booking appointments, writing clinical notes, ordering tests, admitting patients to wards and organising staff. When these jobs live in separate systems, or on paper, the same patient ends up with several records, bookings slip, doctors type while patients talk, and nobody knows who can cover a sick colleague's shift.

This project builds **one portal with one shared patient record** and solves problems from two of the event's tracks:

| Track | Problem from the hospital | What the portal does |
|---|---|---|
| Front desk and outreach | Booking requests that slip | Front desk finds the patient by phone number, catches duplicate records before booking, books from each doctor's calendar, and confirms phone or WhatsApp requests in English or Kiswahili |
| Clinical and staffing | Visit notes that take too long | The doctor or nurse records the conversation with consent, Claude drafts a structured note, and the clinician checks, fixes and approves it before anything is saved |
| Clinical and staffing | Cover for a missed shift | When someone calls in sick, the system lists staff who are free, qualified and under their hours limit, and the shift manager picks or offers the shift by SMS |

Out of scope tonight: the rest of the Records track, health camp follow-up, "Where's my result?" for reception, and medicine requests.

The event's three rules shape every design choice:

1. **Fictional data only.** We generate our own test data.
2. **Open source, donated to the hospital.** MIT licence.
3. **Staff decide, not the tool.** The system suggests and flags; a person always confirms.

---

## 2. Roles

| Role | Main screens |
|---|---|
| Front desk | F1, F1b, F1c, F2 |
| Doctor | F3, F4, F7, F9 |
| Nurse | F3, F4, F8 |
| Shift manager | F5 |
| Admin | F6, F10 |

Every role has its own login. What each role can see is enforced in the database with row-level security (the database checks each request against the user's role), so hiding a screen is never the only protection.

---

## 3. Features

Each feature has a wireframe in `design/wireframes/` with the same number. Build them in this order.

### F1. Front desk: find patient and book
- Search by phone number. Show every record linked to that number (families share phones), with sex, date of birth, how the record is linked (own number or guardian) and last visit.
- If a possible duplicate exists, show a banner linking to F1b before booking.
- Booking panel: pick service, see next free slots per doctor, book and send an SMS in the patient's language, or check in as a walk-in.
- Wireframe: `01-front-desk-find-and-book.html`

### F1b. Front desk: duplicate check
- Raised at check-in when `find_possible_duplicates()` returns a score of 0.6 or more.
- Side-by-side records with the reason ("same date of birth, same phone, names 79% similar") and any differences that matter, such as allergies.
- Front desk asks the patient, then chooses: same person (link), different people, or not sure (escalate). They must say how they confirmed. Saved to the audit log. Never merges automatically; an admin can undo a link.
- Wireframe: `01b-front-desk-duplicate-check.html`

### F1c. Front desk: child via guardian
- Search by a guardian's phone number to list the children linked to them.
- Register a child with up to two guardians, so either parent (or a grandmother) can bring the child in.
- Duplicate check also runs for children: similar name and same birth date under either guardian.
- Wireframe: `01c-front-desk-child-via-guardian.html`

### F2. Front desk: live appointments board
- Grid of time slots by doctor or service for today; free slots are dashed and clickable.
- Live strip: active visits, number waiting, average wait, with emergencies marked.
- Booking request inbox: phone and WhatsApp requests in English or Kiswahili. Claude reads each one into service, day and patient; front desk confirms the slot.
- Floating "next arrivals" window that stays on screen.
- Wireframe: `02-front-desk-appointments-board.html`

### F3. Doctor or nurse phone: record visit
- Consent banner shows whether the patient agreed to recording.
- Record, live transcript, stop. If consent is no, photograph handwritten notes instead.
- Installed on phones as a progressive web app (PWA).
- Wireframe: `03-doctor-phone-record-visit.html`

### F4. Doctor or nurse phone: check and approve draft
- Claude's draft in sections: complaint, history, examination, assessment, plan. Gaps are flagged ("pulse not mentioned").
- Orders suggested from the plan (admit, imaging, lab) as chips the doctor confirms.
- Nothing is saved to the record until the clinician taps approve.
- Wireframe: `04-doctor-phone-approve-draft.html`

### F5. Shift manager: cover a missed shift
- Uncovered shifts, most urgent first.
- `cover_candidates()` lists staff with the right cadre and qualification, a valid licence, no clashing shift and hours to spare, regular staff before locums, with the reason anyone is hidden.
- Ask one person, or offer to all by SMS (first to accept), then the manager confirms.
- Wireframe: `05-shift-manager-cover.html`

### F6. Admin: roles and audit log
- Grid of what each role can see and edit. Roles can build on other roles (Nurse in charge = Nurse + roster edit).
- Audit log of who viewed or changed which record.
- Wireframe: `06-admin-roles-audit.html`

### F7. Doctor desktop: queue, chart and note
- Queue of waiting patients, longest wait first, plus a floating "next patient" window.
- Patient chart: allergy banner (including allergies from linked records), triage vitals, conditions, medicines, past visits.
- Note panel: record, upload photo or type. Orders: admit to ward, lab, imaging, prescription, follow-up.
- Wireframe: `07-doctor-desktop.html`

### F8. Nurse: ward round
- One card per bed: who has been seen, notes waiting for approval, overdue vitals, patients who declined recording, new admissions.
- "Draft handover" summarises approved notes for the next shift.
- Wireframe: `08-nurse-ward-round.html`

### F9. Doctor: results
- Inbox of results for the doctor's patients, abnormal first.
- Imaging report in standard sections: reason, technique, comparison, findings, impression.
- Culture and sensitivity: organism, colony count, antibiotic results, and an alert when the current prescription is one the organism resists.
- Wireframe: `09-doctor-results.html`

### F10. Admin: users and settings
- Users with a role dropdown, department, regular or locum, and status.
- Hospital settings: language, outpatient hours, appointment length, weekly hours limit, AI drafting on or off, SMS confirmations, recording consent rule.
- Wireframe: `10-admin-users-settings.html`

---

## 4. User journeys

**Adult outpatient who gets admitted (the demo).** Mohammed Ahmed, 48, arrives with a week of headaches. Front desk searches his phone number; three records share it (him, his daughter Amina, for whom he is a guardian, and an old record "Mohamed Ahmed" from the previous system). The duplicate banner opens F1b; he confirms his old file number, and front desk links the records, so the doctor now sees both his allergies. Front desk checks him in for Dr Otieno. At triage his BP is 188/118. Dr Otieno tells him the visit will be recorded, records it on a phone (F3), and approves Claude's draft (F4), which orders a CT head and admits him to the medical ward. The CT report arrives in F9. On the ward, he appears as a new admission in bed 6 (F8). That evening the maternity night nurse calls in sick, and the shift manager finds cover in one screen (F5).

**Child.** Fatuma brings her son Yusuf. Front desk searches her number (F1c), finds her two linked children, registers Yusuf if new with Fatuma as his guardian (her own number, 0733 908 112), and books paediatrics. Next time, either parent's number finds him.

**Booking request.** A WhatsApp message in Kiswahili asks for a paediatrics visit tomorrow morning. Claude reads it, matches the phone to Fatuma's children, and suggests a slot (F2). Front desk confirms and the system sends an SMS.

**Patient says no to recording.** The doctor writes by hand, photographs the page (F3), Claude reads the handwriting into the same draft (F4), and the doctor approves it.

---

## 5. Demo script (5 minutes)

1. F1, F1b: find Mohammed, catch and link the duplicate (60 s)
2. F2: show the board and confirm a Kiswahili WhatsApp request (45 s)
3. F3, F4: record the visit, approve the draft with admit and CT orders (75 s)
4. F9, F8: the CT result, then Mohammed on the ward (40 s)
5. F5: the night nurse calls in sick; cover offered in one tap (40 s)
6. Close: privacy, open source, cost (20 s)

---

## 6. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript | One language for screens and server code; types catch mistakes early |
| Frontend and server | Next.js (React) | Screens and server routes in one project; server routes keep the Claude API key off devices |
| UI | Tailwind CSS and shadcn/ui, IBM Plex Sans | Restyled to the hospital brand; no stock gradients or icon packs |
| Database, login, storage | Supabase (PostgreSQL) | Login, row-level security and file storage included; free tier tonight; self-hostable on hospital servers later |
| Duplicate matching | `pg_trgm`, `fuzzystrmatch` | Name similarity inside the database |
| Speech to text | Browser MediaRecorder, then Whisper on the server | Works in installed iPhone apps; Whisper handles Kiswahili |
| Note drafting, handwriting, booking requests | Claude API | Drafts notes, reads photos, reads messages |
| Translations | `next-intl` | English and Kiswahili files translators can edit |
| Mobile app | PWA with Serwist | Same app installs on Android and iPhone |
| Data scripts | Python | Seed data and accuracy test |
| API testing | Postman | Test server routes before screens exist |
| Hosting | Vercel and Supabase | Free tiers |

Everything runs inside our database except one step: sending a transcript, photo or booking message to the Claude API, only with consent. For a fully closed network, the hospital self-hosts Supabase and swaps in an offline speech model and a local language model.

---

## 7. Brand

- Interface navy `#1F3A5F`, text `#1B2430`, muted text `#52606D`, borders `#D5DBE1`, page `#F4F6F8`
- Hospital logo in the header with a yellow `#FBD007` rule beneath it (from the logo; never used for text)
- Red `#B42318` and orange `#8A3B00` only for warnings; green `#1E7B4F` for done
- IBM Plex Sans; square corners; 44 px minimum touch targets

---

## 8. Database

See `supabase/migrations/001_init.sql`. Main tables: `patients`, `guardians`, `possible_duplicates`, `services`, `appointments`, `booking_requests`, `visits`, `visit_notes`, `orders`, `results`, `beds`, `admissions`, `staff`, `roles`, `shifts`, `availability`, `cover_offers`, `settings`, `audit_log`. Two functions do the core logic:

- `find_possible_duplicates(patient_id)` scores name similarity, date of birth and phone, and explains why.
- `cover_candidates(shift_id)` lists who can cover a shift.

Both were tested on PostgreSQL 16 with sample rows.

---

## 9. Privacy

Written to Kenya's Data Protection Act, 2019. The patient notice, in English and Kiswahili, says what we collect and why, who can see it by role, that AI drafts notes and a clinician always checks them, that visits are recorded only with consent, how long records are kept, the patient's rights (see, correct, delete, refuse or withdraw consent), and how to reach the data protection officer. The system keeps an audit log, enforces roles in the database, keeps API keys on the server, and never stores real patient data in this repository.

---

## 10. Test data

`scripts/seed.py` generates fictional records: 150 patients with Kenyan names, families sharing phones, children with one or two guardians, about 10 planted duplicates, 30 staff (regular and locum) with qualifications and a two-week roster, appointments, booking requests in both languages, visits, results, admissions, and 10 scripted visit conversations for the note-drafting demo. `scripts/accuracy.py` reports how many planted duplicates were caught and how many pairs were flagged wrongly.

---

## 11. Getting started

```bash
git clone https://github.com/Kinjuriu/Guru-Nanak-HMIS.git
cd Guru-Nanak-HMIS
npm install
cp .env.example .env.local     # add Supabase URL and keys, Claude API key
npx supabase db push           # or paste supabase/migrations/001_init.sql into the SQL editor
python scripts/seed.py         # fictional data
npm run dev
```

---

## 12. Licence and credits

MIT licence. Donated to Guru Nanak Ramgarhia Sikh Hospital.

Built with and inspired by OpenMRS and KenyaEMR (registration, service queues, ward app, roles), OpenCR (patient matching with human review), OpenScribe and FreeScribe (AI scribe design), Bahmni, Supabase, Synthea, and Claude.
