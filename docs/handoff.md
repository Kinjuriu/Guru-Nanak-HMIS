# Handoff log

Each of us adds a line when something is ready for the other, or when we need something.

- 23:30 Schema `supabase/migrations/001_init.sql` ready; `find_possible_duplicates()` and `cover_candidates()` tested on PostgreSQL 16.
- 01:23 (Stephane) 001_init.sql and 002_seed_reference.sql applied on Supabase. Ready to read: 9 services (codes GEN, PAED, MAT, CAS, LAB, IMG, PHARM, MED_WARD, MAT_WARD, each with name_en and name_sw), 6 roles, beds "Bed 1" to "Bed 8" in MED_WARD and "Bed 1" to "Bed 10" in MAT_WARD, and settings from wireframe 10. roles.permissions keys match the wireframe 06 columns: patients, visit_notes, appointments, roster, staff; values none, view, view_own, edit, edit_own_patients, edit_own_ward. nurse_in_charge lists its full set, so you do not need to merge inherited roles. Setting duplicate_score_threshold (0.6) is the score for the F1b banner. NEXT_PUBLIC_SUPABASE_URL must be the base URL only (https://<ref>.supabase.co), not ending in /rest/v1. Patients and staff are still empty; seed data comes next.
