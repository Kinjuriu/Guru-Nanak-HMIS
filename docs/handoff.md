# Handoff log

Each of us adds a line when something is ready for the other, or when we need something.

- 23:30 Schema `supabase/migrations/001_init.sql` ready; `find_possible_duplicates()` and `cover_candidates()` tested on PostgreSQL 16.
- 01:23 (Stephane) 001_init.sql and 002_seed_reference.sql applied on Supabase. Ready to read: 9 services (codes GEN, PAED, MAT, CAS, LAB, IMG, PHARM, MED_WARD, MAT_WARD, each with name_en and name_sw), 6 roles, beds "Bed 1" to "Bed 8" in MED_WARD and "Bed 1" to "Bed 10" in MAT_WARD, and settings from wireframe 10. roles.permissions keys match the wireframe 06 columns: patients, visit_notes, appointments, roster, staff; values none, view, view_own, edit, edit_own_patients, edit_own_ward. nurse_in_charge lists its full set, so you do not need to merge inherited roles. Setting duplicate_score_threshold (0.6) is the score for the F1b banner. NEXT_PUBLIC_SUPABASE_URL must be the base URL only (https://<ref>.supabase.co), not ending in /rest/v1. Patients and staff are still empty; seed data comes next.
- 01:47 (Stephane) Seed data is in Supabase (150 patients, 30 staff, 132 shifts, story up to Mohammed's admission at 12:10 on Mon 30 Nov 2026). Re-run with `scripts/.venv/bin/python scripts/seed.py` (add `--stage morning` for the demo start, where the duplicate is still open and Mohammed is not admitted yet). Notes for the app:
  - Phones are stored as digits only (0712345678). Strip spaces from the search box before querying `patients.phone` and `guardians.phone`.
  - Demo day is fixed at 30 Nov 2026 to match the wireframes. If screens filter on the real "today", they will be empty on 29 Nov; use a DEMO_DAY constant or ask me to reseed with `--day`.
  - `staff.full_name` includes the title as shown in the wireframes ("Dr Daniel Otieno", "Sr. Faith Chebet").
  - There are no conditions or medicines tables. Current medicines = `orders` of kind prescription; conditions = assessments in approved `visit_notes.final`. Tell me if you want proper columns and I will add a migration.
  - Linked allergies: Mohammed's pair is in `possible_duplicates` with status same_person, so show the allergies of both records. The other planted pairs are not in that table; call `find_possible_duplicates()` at check-in to find them.
  - Lab and radiographer staff have the nurse role for now (there is no lab role).
  - seed.py truncates its tables with cascade, so any table of yours that references patients or staff gets cleared too. Staff logins (`staff.user_id`) are kept.
- 01:56 (Stephane) Duplicate accuracy (`scripts/accuracy.py`): at 0.6, 10 of 10 planted duplicates caught, 2 false flags (two pairs with the same common name but different date of birth and phone). At 0.7 one real duplicate is missed (new phone number). Keep the banner threshold at 0.6, as in settings.duplicate_score_threshold. Demo line: "caught 10 of 10 planted duplicates; 2 false flags, both people with the same name, and staff decide every one."
