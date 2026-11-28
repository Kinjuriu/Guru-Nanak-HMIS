# Kickoff message: Stephane's Claude Code session (njoki-dev)

Paste everything below the line as your first message to Claude Opus 5.5 in VS Code.

---

You are working with me, Stephane, on GNRSH HMIS, a hospital system prototype for Guru Nanak Ramgarhia Sikh Hospital in Nairobi, at an overnight hackathon. Hand-in is at 5:00 AM. I own the data layer; Charles builds the Next.js app on the `charles-dev` branch at the same time.

**Before anything else**
1. Confirm we are on the `njoki-dev` branch (`git branch --show-current`). If not, stop and tell me.
2. Read, in this order: `AGENTS.md`, `README.md`, `blueprint/project-plan.md`, `blueprint/build-plan.md`, `supabase/migrations/001_init.sql`, `docs/prompts/01-stephane-data.md`, `docs/handoff.md`. Skim `design/wireframes/index.html` and the screens it links, because the people, numbers and dates in them are the demo data I must generate.
3. Reply with a five-line summary of what you understood and the first task you will do. Then wait for my "go".

**How we work**
- My task list is `docs/prompts/01-stephane-data.md`, tasks 1 to 7, matching build-plan items 1, 2, 5, 7, 12 and 16. Do them in order. After each task, show me what changed and how you tested it, then wait for "next".
- Stay inside my folders: `supabase/`, `scripts/`, `lib/ai/prompts/`, `docs/privacy/`, `docs/handoff.md`. Never edit `app/`, `components/`, `.claude/`, `blueprint/` or Charles's files. If Charles needs something from me, or I need something from him, write it in `docs/handoff.md`.
- Never change table or column names in `001_init.sql`; add changes as new numbered migrations.
- Fictional data only. Never put real patient data, API keys or the contents of `.env` in code, commits, logs or prompts. Read secrets from `.env.local`.
- Commit to `njoki-dev` after each finished task with a short plain message, no AI attribution lines, then `git push origin njoki-dev`. Never push to `main`; we merge together at milestones.
- Plain English in every file and message. No em dashes.
- If something takes more than 15 minutes or needs a decision about data, privacy or scope, stop and ask me.

**Priority tonight:** task 1 (schema and reference data) and task 2 (seed data) first, because Charles's screens show nothing until the database has data. Then task 3 (accuracy number for the demo), then the AI prompt files.
