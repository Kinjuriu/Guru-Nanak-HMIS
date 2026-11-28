# Feature: Scaffold, shared layout, language toggle, deploy

**From build-plan:** feature 1
**Build attempt:** 1
**Status:** verified
**Branch:** feature/scaffold-shared-layout-language-toggle-deploy

## Goal

Create the Next.js app that every later feature builds on: TypeScript, Tailwind,
shadcn/ui and IBM Plex Sans, with the wireframe theme extracted once into shared
tokens and a common layout (logo header with yellow rule, navigation, language
toggle). English and Kiswahili work through `next-intl`, the app is installable
as a PWA, and a first deploy to Vercel gives the team a URL.

## Design reference

Source of truth is `design/wireframes/` (start from `01-front-desk-find-and-book.html`
for the header, buttons, table and banner, `index.html` for page chrome). Where
`project-plan.md` and a wireframe disagree on a visual detail, the wireframe wins.
Tokens to extract (all appear inline in the wireframes):

- Navy `#1F3A5F` (hover `#142842`), text `#1B2430`, muted `#52606D`, borders `#D5DBE1` and `#E6EAEE`, input border `#9AA5B1`, page `#F4F6F8`, surface `#FFFFFF`
- Header: white background, `4px solid #FBD007` bottom rule, logo 44 px high, padding `10px 24px`
- Warning banner: background `#FDF3EC`, border `#C2610F`, text `#8A3B00`; red `#B42318`; green `#1E7B4F`
- IBM Plex Sans 400, 500, 600; square corners; 44 px minimum touch targets
- Language toggle: bordered group, active button navy with white text

## In scope

- Next.js App Router + TypeScript project at the repo root (no `src/`), npm, scaffolded outside the repo and copied in because the repo is not empty
- Tailwind v4 with the theme tokens in `app/globals.css` (`@theme`), radius 0
- shadcn/ui initialised and restyled to the tokens; add only components the layout and specimen page use
- IBM Plex Sans via `next/font`
- Shared layout components: header with logo and yellow rule, nav, language toggle, user area placeholder, page container, warning banner, button variants, table, badge
- `next-intl` with `messages/en.json` and `messages/sw.json`, cookie-based locale (no URL prefix), EN/SW toggle in the header, `<html lang>` follows the locale
- A home page `/` that renders the shared components (a theme specimen) so the theme and toggle can be checked
- PWA: web manifest, icons, and a Serwist service worker so the app is installable on Android and iPhone
- First deploy to Vercel (user-run) and the resulting URL recorded in `docs/handoff.md`

## Out of scope

- Supabase clients, login, roles, role-based navigation, signed-in user name (feature 2). The header shows a placeholder where the user name will go.
- Any F1 to F10 screen, route or data fetching
- Claude and Whisper routes
- Real translations beyond the shared chrome and specimen strings (each feature adds its own keys to both files)
- Offline data caching or push notifications (service worker only for installability)
- Test runner, CI, Verify command

## Build loop

Per `blueprint/config.json`: `workflow.stepReview` is `feature` (one review packet
at the end, no per-step approval pauses) and `workflow.checkpointCommits` is
`disabled`. `/complete` creates the final feature commit.

## Build steps

- [x] 1. **Scaffold and copy in.** In a new empty directory outside the repo (for example `/tmp/gnrsh-scaffold`), run `create-next-app` with TypeScript, Tailwind, App Router, ESLint, npm, no `src/` directory, import alias `@/*`, and package name `gnrsh-hmis`. Copy the generated files into the repo root without overwriting `README.md`, `.gitignore`, `.env.example`, `AGENTS.md`, `CLAUDE.md`, or anything under `blueprint/`, `docs/`, `design/`, `supabase/`; merge needed lines into `.gitignore` instead. Run `npm install`. Ask before running the scaffolder and installs (the user must approve network use).
  Done when: `npm run lint` and `npm run build` pass and `npm run dev` serves the default page at http://localhost:3000.
- [x] 2. **Theme tokens, font, shadcn/ui.** Replace the default styles with the wireframe tokens in `app/globals.css` `@theme` (colours, radius 0, font), load IBM Plex Sans (400, 500, 600) with `next/font`, run `shadcn init`, then add `button`, `table`, `badge` only. Restyle them to the wireframe look (navy primary, outline variant, 44 px min height for primary actions, visible focus ring). Do not install `lucide-react` or any icon pack; use text or inline SVG only where a wireframe needs a glyph.
  Done when: a temporary render of each component matches the wireframe colours, square corners and font (compare against `01-front-desk-find-and-book.html` in a browser), and `npm run build` passes.
- [x] 3. **Shared layout.** Copy `design/wireframes/assets/gnrsh-logo.png` to `public/`. Build `components/layout/` with `Header` (logo, yellow rule, `Nav`, language toggle slot, user placeholder), `Nav` taking an items list (labels are translation keys; this feature passes a single Home item), `PageContainer` (max width 1280, padding 24), and `Banner` (warning variant). Use real `<header>`, `<nav aria-label>`, `<main>`, `<button>` and `<a>` elements. Wire `app/layout.tsx` to render them.
  Done when: the header matches the wireframe at 375 px and 1440 px (wraps cleanly, no horizontal scroll), the logo has alt text, and the build passes.
- [x] 4. **English and Kiswahili.** Add `next-intl` with request config that reads a `locale` cookie (`en` default, `sw`), `messages/en.json` and `messages/sw.json` with matching keys for the header, nav, banner, specimen text and a language toggle. The toggle is two `<button>`s in a `role="group"` with `aria-label`, `aria-pressed` on the active one, and a server action that sets the cookie and revalidates. Set `<html lang>` from the locale. Missing keys must fail the build or be caught by a small script, not render blank.
  Done when: clicking SW switches all visible strings to Kiswahili without a page reload flicker of English, the choice survives refresh, `<html lang>` updates, and both message files have identical key sets (checked by a one-off script or lint-time check; not a test runner).
- [x] 5. **Specimen home page.** `app/page.tsx` shows a heading, a warning banner, primary and outline buttons, a small table with the wireframe table styling (header row muted, row borders `#E6EAEE`, horizontal scroll container), and badges, all with translated strings. This page is temporary scaffolding for review; feature 2 replaces it with the role home.
  Done when: the page renders the shared components in both languages at 375 px and 1440 px, text contrast is at least 4.5:1 for body and muted text on `#F4F6F8` and white (check the token pairs), and keyboard Tab order reaches the toggle and buttons with a visible focus ring.
- [x] 6. **PWA.** Add `app/manifest.ts` (name "GNRSH HMIS", short name, `start_url` `/`, `display` `standalone`, theme colour navy, background `#F4F6F8`), icons at 192 and 512 px plus a maskable icon in `public/` derived from the logo, an apple touch icon, and a Serwist service worker (`app/sw.ts`) with the Next config wrapper. First check that the installed Next.js version's default bundler works with the current Serwist package; if it does not, stop and report the incompatibility rather than dropping Serwist or switching bundlers silently. Service worker is registered in production builds only.
  Done when: `npm run build && npm run start` serves `/manifest.webmanifest` and `/sw.js`, the service worker registers in the production build (browser devtools Application panel or Lighthouse installability), and `public/sw.js` generated files are ignored by git.
- [x] 7. **Commands and docs.** Update the Commands section of `AGENTS.md` so the npm commands are no longer marked planned and match `package.json` scripts. Add the actual `lint` and `build` commands. Remove the TODO about the scaffold. Note the icon-pack decision in `coding-standards.md` if it is not already stated.
  Done when: every command listed in `AGENTS.md` exists in `package.json` and runs.
- [ ] 8. **Deploy to Vercel (user-run). DEFERRED by the user at implement time; feature not fully complete until deployed.** The user imports the GitHub repo into Vercel (or runs the Vercel CLI), keeps framework preset Next.js, `npm run build`, default output, and sets no secrets yet. The agent does not create the project, push, or deploy. The user records the production URL in `docs/handoff.md` (a new line, in the existing log format).
  Done when: the deployed URL loads the specimen page, the language toggle works there, and the manifest is reachable at `/manifest.webmanifest`. If the user defers the deploy, this step is reported as not done and the feature is not fully complete.

## Files / areas

- New: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `components.json`, `next-env.d.ts` (ignored)
- New: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/manifest.ts`, `app/sw.ts`
- New: `components/layout/`, `components/ui/` (button, table, badge), `i18n/request.ts`, `lib/utils.ts`, `lib/locale.ts` (cookie and server action)
- New: `messages/en.json`, `messages/sw.json`, `public/gnrsh-logo.png`, `public/icons/`
- Changed: `.gitignore` (merge only), `AGENTS.md` (Commands), `docs/handoff.md` (deploy line), possibly `blueprint/context/coding-standards.md` (icon note)
- Untouched: `supabase/`, `design/`, `README.md`, `docs/prompts/`, `.env.example`

## Data / contracts

- No persisted data and no Supabase in this feature.
- Locale: cookie `locale`, values `en` or `sw`, default `en`, invalid values fall back to `en`. The server action accepts only those two values.
- Message files are flat-ish JSON with namespaced keys by area (`layout`, `nav`, `common`, `home`); later features add their own namespaces to both files.
- `Nav` item shape: `{ href: string; labelKey: string }`; feature 2 supplies role-based items.
- `.env.example` stays as is; this feature reads no env vars. Do not create `.env.local`.

## Testing

- No test runner is configured, so tests are not a gate. The locale-cookie validation and the message key parity check are small logic; verify the key parity with a one-off script during step 4 and say so in the review packet rather than adding a runner.
- Evidence: `npm run lint`, `npm run build`, browser screenshots of `/` at 375 px and 1440 px in English and Kiswahili, keyboard focus pass, production-mode service worker registration, and the deployed URL.
- No Browser tests command exists. Do not claim automated browser coverage. Do not claim iPhone install was tested unless it was.

## Notes for the AI

- The scaffolder cannot run in the repo root. Use the outside-directory approach in step 1, and ask before running it.
- Follow `coding-standards.md`: server components by default, `'use client'` only for the toggle if needed, no `any`, no comments that restate code, no em dashes in generated text.
- Visual rules from the plan: no gradients, glows, glassmorphism, scroll animations, emoji, stock icon packs, or three-card feature rows. Motion only for data changes, under 250 ms, off under reduced motion.
- Decisions made here, easy to revisit: cookie-based locale (no `/en` or `/sw` URL prefix, so later routes stay unprefixed); no icon library (resolves overview open question 8 for now); header nav and user area are placeholders until feature 2.
- Open question 5 in the overview (route names, `/api/health`) is not decided here; do not add a health route in this feature.
- Do not commit or push. Do not create the Vercel project.


<!-- blueprint:completion {"schemaVersion":2,"specBytes":11533,"specSha256":"c078039285a7d11ee34a198a257b6c24524fee3b7d5cecf17f01aea167e2cad0","branch":"refs/heads/feature/scaffold-shared-layout-language-toggle-deploy","head":"7dbacfbb629c8eee45856dda12c1a6b625e1bea0","baseRef":"refs/heads/main","baseCommit":"7dbacfbb629c8eee45856dda12c1a6b625e1bea0","sourceTree":"6cfbfa477d7a257432aae76f0cedbc411b11d74c","landing":"local-merge","absentOptional":[]} -->

## Try it now

1. Run `npm run dev` and open http://localhost:3000.
2. Click **SW** in the header: every visible string switches to Kiswahili and `<html lang>` becomes `sw`. Refresh and the choice stays. Click **EN** to switch back.
3. Resize to 375 px and 1440 px: the header wraps cleanly, the table scrolls horizontally, and Tab shows a focus ring on the toggle and buttons.
4. For the PWA, run `npm run build && npm run start` and check devtools, Application, Service Workers for `/serwist/sw.js`.

Not done: the Vercel deploy (step 8, deferred by the user). Not tested: installing on an iPhone.
