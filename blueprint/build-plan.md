# Build Plan

Build order for GNRSH HMIS. Owner in brackets: S = Stephane on `njoki-dev`, C = Charles on `charles-dev`. Merge into `main` at each milestone. Details per feature are in `README.md` section 3 and the matching wireframe.

## Your features

- [ ] 1. **Database and reference data** (S) - apply `001_init.sql`, add services, roles, beds and settings
- [ ] 2. **Seed data and demo reset** (S) - fictional demo cast, planted duplicates, staff, shifts, results, admission; `reset_demo.py`
- [ ] 3. **Login and role homes** (C) - Supabase login, route each role to its home, demo role switcher
- [ ] 4. **F1 Find patient and book** (C) - phone search, results, booking panel with doctors' free slots
- [ ] 5. **F1b Duplicate check** (C, S) - `find_possible_duplicates()` banner and decision screen; accuracy test by S
- [ ] 6. **F1c Child via guardian** (C) - guardian phone search, child registration with two guardians
- [ ] 7. **AI prompt files** (S) - visit note, note from photo, booking request, handover; tested on 10 transcripts
- [ ] 8. **F2 Appointments board and booking requests** (C) - live grid, waiting strip, inbox parsed by Claude
- [ ] 9. **F3 Record visit** (C) - consent banner, MediaRecorder, upload, transcription; photo fallback
- [ ] 10. **F4 Approve draft** (C) - editable sections, gaps, order chips, approve saves note, orders, admission
- [ ] 11. **F7 Doctor desktop** (C) - queue, chart with linked allergies, note panel, admit to ward
- [ ] 12. **F5 Shift cover** (C, S) - `cover_candidates()`, ask or offer to all, manager confirms
- [ ] 13. **F9 Results** (C) - inbox, imaging report, culture table with prescription alert
- [ ] 14. **F8 Ward round** (C) - bed cards, overdue vitals, handover draft
- [ ] 15. **F6 and F10 Admin** (C) - roles grid, audit log, users and settings
- [ ] 16. **Privacy and access checks** (S) - RLS check script, patient notice in English and Kiswahili
- [ ] 17. **Demo polish** (C, S) - run the 5-minute script, fix friction, check 375 px and 1440 px
