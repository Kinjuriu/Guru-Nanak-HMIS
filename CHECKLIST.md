# Checklist (hand-in 5:00 AM, Sunday 29 November)

## Together, now
- [ ] Push repo with README, schema, wireframes, prompts
- [ ] Create Supabase project; share URL and keys privately (never commit `.env.local`)
- [ ] Get an Anthropic API key from the event credits; put it in `.env.local` only
- [ ] Each opens Claude Code in VS Code with their prompt from `docs/prompts/`

## Stephane (data)
- [ ] 1. Schema applied (`001_init.sql`) and reference data (`002_seed_reference.sql`)
- [ ] 2. `seed.py` with the demo cast, planted duplicates, staff, shifts, results, admission
- [ ] 3. `accuracy.py` result: ___ of ___ duplicates caught, ___ false flags
- [ ] 4. AI prompt files plus 10 test transcripts, outputs checked
- [ ] 5. RLS check passes (front desk cannot read visit notes)
- [ ] 6. Privacy notice in English and Kiswahili
- [ ] 7. `reset_demo.py` restores the demo state

## Charles (app)
- [ ] 1. Scaffold, layout, EN/SW toggle, deployed to Vercel
- [ ] 2. Login, role homes, demo role switcher
- [ ] 3. F1, F1b, F1c front desk
- [ ] 4. F2 appointments board and booking request parsing
- [ ] 5. F3 and F4 record, draft, approve (tested on an iPhone)
- [ ] 6. F7 doctor desktop with admit to ward
- [ ] 7. F5 shift cover
- [ ] 8. F8 ward round and F9 results
- [ ] 9. F6 and F10 admin
- [ ] 10. Demo walk-through at 375 px and 1440 px

## Milestones
- [ ] 12:30 AM check-in 2: login, F1, F2 and note drafting working end to end
- [ ] 3:00 AM: F5, F7, F8, F9 done; Kiswahili toggle works
- [ ] 4:00 AM: accuracy number in the demo; two full rehearsals
- [ ] 4:30 AM: record the 2-minute video
- [ ] 5:00 AM: final push and hand in repo link and video
