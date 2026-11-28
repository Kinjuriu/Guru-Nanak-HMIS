# Coding Standards

> Tuned by `/onboard` to the stack in `README.md` section 6. The app is not
> scaffolded yet, so structure and tooling below are the plan, not observed
> conventions. Revisit after the scaffold lands.

## Stack

- Next.js App Router, TypeScript, React
- Tailwind CSS and shadcn/ui, IBM Plex Sans
- Supabase (PostgreSQL, auth, storage, Realtime) via `@supabase/ssr`
- `next-intl` for English and Kiswahili (`messages/en.json`, `messages/sw.json`)
- Serwist for the installable PWA
- Anthropic SDK on the server only; Whisper endpoint for speech to text
- Python for data scripts (`scripts/`)
- Package manager: npm

## TypeScript

- Strict mode enabled
- No `any` types - use proper typing or `unknown`
- Define interfaces for props, API responses, and data models
- Use type inference where obvious, explicit types where helpful

## React

- Functional components only
- Keep components focused - one job per component
- Extract reusable logic into custom hooks

## Next.js

- Server components by default; `'use client'` only for interactivity, hooks, or
  browser APIs (MediaRecorder, camera, Realtime subscriptions)
- Server Actions for form submissions and simple mutations
- Route handlers under `app/api/` for Claude and Whisper calls and file uploads
  (for example `POST /api/visit-note/draft`, `POST /api/booking-request/parse`)
- Never call Claude from the browser; `ANTHROPIC_API_KEY` and
  `SUPABASE_SERVICE_ROLE_KEY` stay server-side

## File Organization

No `src/` directory (see `docs/prompts/02-charles-app.md`):

- Pages and routes: `app/[route]/page.tsx`, `app/api/[route]/route.ts`
- Components: `components/[feature]/ComponentName.tsx`, shadcn/ui in `components/ui/`
- Lib and utilities: `lib/`
- AI prompt files: `lib/ai/prompts/*.md` (owned by the data track)
- Translations: `messages/`
- Database migrations: `supabase/migrations/` (owned by the data track)
- Data scripts: `scripts/` (owned by the data track)

Ownership: the app track owns `app/`, `components/`, `lib/` except
`lib/ai/prompts/`, `messages/`, `public/`, and config files. Changes to
`supabase/` or `scripts/` are requested through `docs/handoff.md`.

## Naming

- Components: PascalCase (`PatientSearch.tsx`)
- Files: match component name or kebab-case
- Functions: camelCase
- Constants: SCREAMING_SNAKE_CASE
- Types/Interfaces: PascalCase (no prefix)
- Database: snake_case, matching `001_init.sql`

## Styling and brand

- Tailwind CSS for all styling, shadcn/ui restyled to the hospital brand
- Brand from `README.md` section 7: navy `#1F3A5F`, text `#1B2430`, muted
  `#52606D`, borders `#D5DBE1`, page `#F4F6F8`; yellow `#FBD007` only as the
  rule under the header, never for text; red `#B42318` and orange `#8A3B00` only
  for warnings, green `#1E7B4F` for done
- Light theme; square corners; 44 px minimum touch targets
- No gradients, glows, glassmorphism, scroll animations, emoji, stock icon packs,
  or three-card feature rows
- No icon library is installed (`components.json` sets `iconLibrary: "none"`);
  use text or inline SVG where a wireframe needs a glyph
- Motion only to show data changed, under 250 ms, and off under reduced motion
- Match the numbered wireframe in `design/wireframes/` for each feature
- Check screens at 375 px and 1440 px

## Accessibility

- Real `<button>`, `<a>`, `<label>`, and `<input>` elements
- Text contrast at least 4.5:1
- All user-facing strings go through `next-intl`, in both languages

## Database and data access

- Schema changes are SQL migrations in `supabase/migrations/`; no ORM
- Code against the table and function names in `001_init.sql`; call
  `find_possible_duplicates()` and `cover_candidates()` via Supabase RPC
- Row-level security enforces what each role can see; hiding a screen is never
  the only protection. Use the user's session client for reads and writes; the
  service-role client only in server code that genuinely needs it
- Write `audit_log` rows for record views and changes the spec calls out
  (duplicate decisions, note approval, role changes)

## Clinical safety rules

- Staff decide, not the tool: AI output is a draft or suggestion until a person
  confirms it. Nothing from Claude is saved as final without clinician approval
- Never auto-merge patient records; linking needs a human decision and a
  "how did you confirm" note
- Fictional data only. Never commit real patient data or `.env.local`
- Never log patient data to the console or server logs

## Validation and error handling

> TODO: no validation library is chosen yet. Validate request bodies in route
> handlers and Server Actions at the boundary; pick a library (for example Zod)
> when the first form or route lands, then record it here.

- Return `{ success, data, error }` from Server Actions
- Show staff a plain, actionable error message; never a raw stack trace

## Testing

The blueprint installs no test runner; testing is opt-in at the project level,
because the overlay can't know your stack. Adding unit testing is an explicit
setup task the AI can do through the normal workflow, either as a build-plan item
or with `/tests`. The setup should choose the stack-native runner, wire the
scripts or commands, add a small example test, and update the Commands section
of `AGENTS.md`.

When `AGENTS.md` declares a `Verify` command, treat it as the umbrella automated
gate. It combines only the checks this project actually has, in this order when
available: typecheck, tests, then build. The command does not enable an absent
test runner or replace focused evidence. It gives local work and optional CI one
exact command to run. `/ci` owns Verify and CI setup. `/tests` adds the real test
command to Verify when it already exists, but never creates CI only because
testing was configured.

**The opt-in switch is one signal: a `test` command in the Commands section of
`AGENTS.md`.** Declare one and **tests become a gate for logic-bearing steps**,
not an optional extra; leave it out and the loop verifies logic with the evidence
it already uses (run it, a screenshot, the build). Adding the runner is itself a
deliberate step, never a silent mid-step install. This is the single definition
of the switch; the skills and `ai-interaction.md` only point back here.

- **What to test (the scope rule):** pure logic where a wrong answer is possible -
  parsers, formatters, validators, id/slug builders, server actions. These have
  assertable inputs and outputs and real edge cases (empty, missing, malformed).
- **What not to test:** UI components and integration-level surfaces (render or
  export routes, anything driving a real browser or external service). Verify those
  with a screenshot and the build, not brittle unit tests.
- **The gate (when a runner is configured):** a build step that adds in-scope logic
  must ship a passing test in the same reviewable diff. The project's test command
  must be green before the step is approved, before any checkpoint commit, and
  before `/complete` merges. UI and integration-only steps are exempt and ride on
  screenshot plus build evidence.
- **When it's named:** the `/feature` spec's Testing section predicts the coverage,
  `/implement` writes the test with the step, and if a step surfaces logic the spec
  didn't foresee, add a focused test then.
- An empty suite should fail, not pass, so "no tests ran" never looks like "passed".
- Test files live next to source files (for example `feature.test.ts`).
- Run them via the project's test command (see Commands in `AGENTS.md`), not a
  hardcoded tool name.

Stack binding: the Next.js app would use Vitest, `vi.mock()` for
external dependencies (Supabase, Anthropic SDK), and `vi.useFakeTimers()` for
time-dependent logic; the Python scripts would use pytest.

## Browser Verification

For UI and integration behavior, prefer real browser evidence over reading the
code and assuming it works.

- Browser automation is separately opt-in through `/tests browser`. That setup
  reuses a compatible runner or prefers Playwright for supported projects, then
  documents the exact command as `Browser tests` in `AGENTS.md`.
- When `Browser tests` is declared, add focused coverage for stable behavioral
  done-whens when it is proportionate, and run the documented command during
  `/check`. Do not assume it proves visual fidelity, real authenticated-profile
  behavior, browser chrome, or another claim the test does not observe.
- If no Browser tests command is declared, do not add a runner silently in the
  middle of an unrelated feature. Use the available dev server, browser
  screenshots, build output, API output, or manual evidence instead.
- Browser tests are not part of the default Verify command or CI unless the user
  separately chooses that slower gate.
- Browser evidence is especially important for flows that click, type, submit,
  navigate, download files, render complex layouts, or depend on client-side
  state.

## Code Quality

- No commented-out code unless specified
- No unused imports or variables
- Keep functions under 50 lines when possible

## Comments

Write code that explains itself; comment only what the code cannot say.
Over-commenting is a common AI tell, so resist it.

- Comment the **why**, not the **what**. Delete any comment that restates the code.
- No banner/header blocks, section dividers, or step-by-step narration of obvious
  code. A file does not need a comment announcing each region.
- A comment earns its place only when it captures something the code can't: a
  non-obvious decision, a gotcha or workaround, why a value is what it is, or a
  link to a spec or issue.
- Prefer self-documenting names and small functions over explanatory comments.
- Keep doc comments minimal: a one-line purpose on an exported type or function is
  plenty; don't write JSDoc that just repeats the signature.
- When in doubt, leave the comment out.

## Writing

- No em dashes (U+2014) in generated content: docs, comments, commit messages,
  READMEs, specs. They read as AI-generated.
- Use a hyphen for `term - description` separators; rephrase prose with commas,
  parentheses, or a colon. Avoid en dashes and the ellipsis character too.
