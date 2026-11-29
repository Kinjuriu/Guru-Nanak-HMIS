# Build Plan

Build order for GNRSH HMIS. Owner in brackets: S = Stephane on `njoki-dev`, C = Charles on `charles-dev`. Merge into `main` at each milestone. Details per feature are in `README.md` section 3 and the matching wireframe.


Charles's app features for the GNRSH HMIS, in build order. The Supabase schema, row-level security, seed data, duplicate-matching logic, audit log, AI prompt files and privacy notice belong to Stephane's data plan, so they are not listed here. Each screen reads from that schema and prompt files.

**Look and feel:** the HTML wireframes already in the repo at `design/wireframes/` define the theme. Every feature below replicates the matching wireframe, and all screens share one set of theme tokens (colours, IBM Plex Sans, square corners, 44 px touch targets, header with logo and yellow rule) set up in feature 1. Do not restyle per page.

## Your features

- [x] 1. **Scaffold, shared layout, language toggle, deploy** - Next.js and TypeScript project with Tailwind, shadcn/ui and IBM Plex Sans; extract the theme from `design/wireframes/` into shared tokens and a common layout (header, navigation, banners, buttons, tables); `next-intl` English and Kiswahili toggle, PWA setup, and a first deploy to Vercel
- [x] 2. **Login and role home screens** - Supabase login by role (front desk, doctor, nurse, shift manager, admin), a home screen for each role in the shared theme, and a demo role switcher
- [x] 3. **Front desk screens (F1, F1b, F1c)** - Build from wireframes `01`, `01b`, `01c`: find a patient by phone number and book, duplicate check with side-by-side records and a recorded decision, and child registration via up to two guardians
- [ ] 4. **Appointments board and booking request reading (F2)** - Build from wireframe `02`: live board by doctor or service, active/waiting strip, floating next-arrivals window, and an inbox where Claude reads English and Kiswahili requests for front desk to confirm
  - [x] 4a. **Appointments board (F2 board)** - Live board by doctor or service for today, active and waiting strip, floating next-arrivals window, and live updates
  - [ ] 4b. **Booking request inbox (F2 inbox)** - Claude reads English and Kiswahili phone and WhatsApp requests; front desk picks the patient and slot, confirms, and a simulated SMS is shown
- [ ] 5. **Record, draft and approve (F3, F4)** - Build from wireframes `03` and `04`: consent banner, recording with Whisper transcription, handwritten-note photo flow read by Claude, a draft note with gaps flagged and suggested order chips, nothing saved until approval; tested on an iPhone
- [ ] 6. **Doctor desktop (F7)** - Build from wireframe `07`: waiting queue with a floating next-patient window, patient chart with allergy banner, note panel, and orders including admit to ward
- [ ] 7. **Shift cover (F5)** - Build from wireframe `05`: uncovered shifts by urgency, ranked cover candidates with reasons for anyone hidden, ask one person or offer to all by SMS, manager confirms
- [ ] 8. **Ward round and results (F8, F9)** - Build from wireframes `08` and `09`: one card per bed with draft handover, and a results inbox with imaging report and culture and sensitivity resistance alert
- [ ] 9. **Admin screens (F6, F10)** - Build from wireframes `06` and `10`: roles grid and audit log view, users with role dropdown, and hospital settings
- [ ] 10. **Demo walkthrough** - Run the full Mohammed Ahmed demo at phone and desktop widths, and check every page still matches the wireframe theme