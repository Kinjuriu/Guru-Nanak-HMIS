# Build prompt: Stephane (data, database and AI prompts)

Paste everything below the line into Claude Code in VS Code, opened at the repo root.

---

You are helping Stephane build the data layer of GNRSH HMIS, a hospital system prototype for Guru Nanak Ramgarhia Sikh Hospital in Nairobi, at an overnight hackathon. Hand-in is at 5:00 AM. Charles is building the Next.js app in parallel, so stay inside the folders you own.

**Read first:** `README.md` (features F1 to F10, journeys, demo script), `supabase/migrations/001_init.sql` (the schema, already tested on PostgreSQL 16), and the wireframes in `design/wireframes/`. Every name, number and patient in the wireframes is the demo data you must generate.

**Rules**
- Fictional data only. Never use real patient data.
- You own: `supabase/`, `scripts/`, `lib/ai/prompts/`, `docs/privacy/`. Do not edit `app/`, `components/` or other files Charles owns. If you need a change there, write it in `docs/handoff.md`.
- Do not change table or column names in `001_init.sql`; Charles codes against them. Add new things in `002_*.sql` migrations.
- Plain English in all text. No em dashes.

**Tasks, in order. Stop after each one, show me what you did, and wait for "next".**

1. **Apply the schema.** Help me run `001_init.sql` on our Supabase project (SQL editor or `npx supabase db push`). Then write `002_seed_reference.sql` with services (General consultation, Paediatrics, Maternity, Casualty, Laboratory, Imaging, Pharmacy, Medical ward, Maternity ward), the six roles with `permissions` matching wireframe 06 (front_desk, doctor, nurse, nurse_in_charge inheriting nurse, shift_manager, admin), beds for the two wards, and default settings matching wireframe 10.

2. **Seed script `scripts/seed.py`.** Python, using `supabase-py` and `faker` with Kenyan names (mix of Kikuyu, Luo, Luhya, Kalenjin, Kamba, Somali, Swahili-coast and Kenyan Sikh and Asian names). Read the Supabase URL and service key from `.env.local`. Generate:
   - 150 patients, Kenyan phone numbers (07xx or 01xx), about 30 families sharing one phone, a mix of `source = 'new'` and `'migrated'`.
   - 40 children with one or two guardians (`guardians` table).
   - About 10 planted duplicates: spelling variants (Mohammed/Mohamed, Wanjiku/Wanjiru, Achieng/Akinyi is NOT a duplicate), same DOB and phone, one with a different allergy. Save the list of planted pairs to `scripts/planted_duplicates.json` for the accuracy test.
   - The exact demo cast from the wireframes: Mohammed Ahmed GN-004512 (born 12 Mar 1978, allergy sulfa), Mohamed Ahmed GN-009871 (migrated, allergy penicillin), Fatuma Ahmed GN-009872, children Amina (4 Jun 2019, two guardians) and Yusuf (9 Jan 2023, one guardian), Ann Muthoni, Lucy Odhiambo, Brian Wekesa.
   - 30 staff: doctors (Dr Otieno, Dr Kaur, Dr Wambui), nurses and midwives with `KRCHN` qualification (Sr. Faith Chebet, Sr. Ruth Nyambura, Sr. Mary Wanjiku, Sr. Achieng), locums with `availability` rows (Sr. Gurpreet Sandhu), a shift manager (Sr. Harjit Kaur), front desk (Wanjiru Kamau), admin (P. Singh). Two weeks of shifts; Sr. Mary Wanjiku's maternity night shift on the demo day marked `absent`.
   - Today's appointments across services, 5 booking requests (3 Kiswahili, 2 English, WhatsApp and phone), visits with vitals, two results (CT head report and urine culture with sensitivities, as in wireframe 09), and Mohammed's admission to Medical ward bed 6.
   - Make the script safe to re-run (clear seeded rows first).

3. **Accuracy test `scripts/accuracy.py`.** Run `find_possible_duplicates()` for every patient, compare with `planted_duplicates.json`, and print: planted pairs caught, missed, and false flags, at thresholds 0.5, 0.6 and 0.7. Recommend the threshold. This number goes in the demo ("caught 10 of 10, 1 false flag").

4. **AI prompt files in `lib/ai/prompts/`.** Charles's API routes load these. Each file is a system prompt plus the exact JSON output shape.
   - `visit-note.md`: input is a visit transcript (English, Kiswahili or mixed) plus patient context (age, sex, allergies, current medicines, triage vitals). Output JSON: `{complaint, history, examination, assessment, plan, orders:[{kind, detail}], gaps:[string], language_detected}`. Rules: write in English; never invent findings; anything not said goes in `gaps`; flag allergy clashes; the clinician approves everything.
   - `note-from-photo.md`: same output from a photo of handwriting; mark unreadable words as `[unclear]`.
   - `booking-request.md`: input is a WhatsApp or phone message; output `{service_code, preferred_day, preferred_time, for_whom, patient_name, language, confidence}`.
   - `handover.md`: input is a list of approved ward notes; output a short handover list per bed.
   - Add 10 fictional visit transcripts in `lib/ai/prompts/examples/` (3 mixed English and Kiswahili, 1 with the patient declining a medicine, 1 where the doctor forgets the pulse) and test each prompt against them with the Claude API. Save outputs next to them.

5. **Row-level security check.** Write `scripts/rls_check.sql` that sets each role and tries one allowed and one forbidden action per table (for example, front desk reading `visit_notes` must fail). Fix any policy that leaks.

6. **Privacy notice** in `docs/privacy/notice-en.md` and `docs/privacy/notice-sw.md`, under Kenya's Data Protection Act 2019, following README section 9. One page, plain language, readable aloud at the front desk.

7. **Demo data reset** `scripts/reset_demo.py` that restores the exact state shown in the wireframes, so we can rehearse the 5-minute demo again and again.

When you finish each task, add a line to `docs/handoff.md` saying what is ready for Charles to use.
