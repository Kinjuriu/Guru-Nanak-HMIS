# Feature: Login and role home screens

**From build-plan:** feature 2
**Build attempt:** 1
**Branch:** dev-charles
**Status:** verified

## Goal

Staff sign in with Supabase email and password, and land on a home screen for
their role. Each role home is reachable only by its role. A demo role switcher on
the login page lets judges pick a role without an account; the choice is kept in
browser localStorage and involves no Supabase session. This replaces the temporary
specimen page from feature 1 and gives every later feature a trusted way to know
who is signed in and what role they hold.

## Design reference

Reuse the shared theme and components from feature 1 (`components/layout/`,
`components/ui/`). There is no login or role-home wireframe: build them from the
existing tokens and patterns (header, `PageContainer`, `Banner`, `Button`),
matching `design/wireframes/01-front-desk-find-and-book.html` for form field
styling (label above input, `1px #9AA5B1` border, 16 px input text, 44 px
buttons). Do not invent new visual styles.

## In scope

- Supabase email and password sign-in on `/login`, with the standard staff form (email, password, submit)
- Server-side session handling with `@supabase/ssr`, refreshed by `proxy.ts`; unauthenticated requests to app pages redirect to `/login`
- Role lookup from `staff` joined to `roles` for the signed-in user, and a role to home mapping
- A home screen per role, each guarded to its own role:

  | Role (`roles.name`) | Home |
  |---|---|
  | `front_desk` | `/front-desk` |
  | `doctor` | `/doctor` |
  | `nurse`, `nurse_in_charge` | `/nurse` |
  | `shift_manager` | `/shift-manager` |
  | `admin` | `/admin` |

- `/` redirects: signed in to the role home, signed out to `/login`. A signed-in user who opens `/login` goes to their home.
- Sign out (server action) from the header, returning to `/login`
- Header shows the signed-in staff name and role, and a nav with the role's Home link (replaces the "Not signed in" placeholder and the single Home item from feature 1)
- Demo role switcher on `/login`: one button per role (front desk, doctor, nurse, shift manager, admin) that stores the chosen role in browser `localStorage` and opens that role's home. Enabled only when `NEXT_PUBLIC_DEMO_ROLE_SWITCHER=true`. Demo mode is a UI-only identity: there is no Supabase session, so it cannot read or write database rows protected by RLS.
- In demo mode the server cannot see the role, so with the flag on: the proxy does not redirect the role routes and `/`, each role layout falls back to a client guard that reads `localStorage` (a valid role matching the route renders, otherwise it redirects to `/login` or to the demo user's own home), and the header shows the demo identity with a sign-out that clears it
- English and Kiswahili strings for everything new, in both message files

## Out of scope

- Sign-up, password reset, magic links, MFA, "remember me", invitation flows
- Creating or editing staff, roles or permissions (seeded by the data track; admin screens are feature 9)
- Any F1 to F10 screen. Role homes are placeholders that name the role's future screens as plain text, not links.
- Supabase browser client and Realtime (added with the first feature that needs them)
- Service-role key usage (not needed here)
- Seeded Supabase demo users and a shared demo password (demo mode does not sign in to Supabase)
- Any database access from demo mode, and carrying a demo role into later features' data queries (those need a real session)
- A `next` or return-to URL parameter after login
- Changes to `supabase/` (RLS, seed users): request through `docs/handoff.md`
- Application-level rate limiting (Supabase Auth applies its own)

## Build loop

Per `blueprint/config.json`: `workflow.stepReview` is `feature` (one review packet
at the end, no per-step approval pauses) and `workflow.checkpointCommits` is
`disabled`. `/complete` creates the final feature commit.

## Build steps

- [x] 1. **Prerequisites, dependencies, env names.** Confirm the work branch contains feature 1 (`app/layout.tsx` and `package.json` exist; the work happens on `dev-charles`, which was realigned to `main` at `998ce85`). Stop and tell the user if not. Ask the user for the Supabase project: URL and anon key placed in `.env.local` (never committed), `001_init.sql` applied, and at least one auth user with a matching `staff` row for the real-login check. Install `@supabase/supabase-js` and `@supabase/ssr` after asking (network). Add `NEXT_PUBLIC_DEMO_ROLE_SWITCHER` (empty by default) to `.env.example`. Real sign-in needs at least one real staff user to verify; demo mode needs none. Check that an env file with the two Supabase values exists (`.env.local` or `.env`, both git-ignored) by variable name only, never printing values.
  Done when: `npm run build` passes with the new dependencies, `.env.example` lists the new name, and the env file has non-empty `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or the step reports exactly what is missing and the real-login checks are marked not run).
- [x] 2. **Roles, staff profile, route guard.** Add `lib/supabase/server.ts` (server client from `@supabase/ssr` using the request cookies and the public URL and anon key, throwing a clear named error if either is missing). Add `lib/auth/roles.ts` (pure: the role to home table above, the allowed roles per route segment, `homeForRole`, `canAccess`). Add `lib/auth/session.ts` with a request-cached `getStaffProfile()` that verifies the user on the server (use the verification method the installed `@supabase/ssr` docs recommend, never `getSession` alone) and reads `staff` with `roles(name)` through the user's own session; and `requireRole(allowed)` that redirects signed-out users to `/login` and wrong-role users to their own home. A user with no `staff` row, `active = false`, or an unknown role name has no access.
  Done when: `npm run build` and `npm run lint` pass, and a one-off script (not committed) checks `homeForRole` and `canAccess` against the table above for every role name plus an unknown one.
- [x] 3. **Proxy and login page.** Add `proxy.ts` (check the Next.js proxy convention in `node_modules/next/dist/docs` for this installed version) that refreshes the Supabase session cookies and redirects unauthenticated requests to `/login`, except that when `NEXT_PUBLIC_DEMO_ROLE_SWITCHER=true` it skips the redirect (pages and layouts decide, because demo mode has no session). The matcher must exclude `_next`, `/login`, `/manifest.webmanifest`, `/serwist`, `/icons`, `/apple-icon.png`, `/gnrsh-logo.png` and `favicon.ico`, so the PWA install files stay public. Add `app/login/page.tsx` with a client form (`useActionState`) and a `signIn` server action in `lib/auth/actions.ts`: email and password are required strings; on success redirect to the role home; on bad credentials return one generic message ("Email or password is incorrect", no hint which one); on a signed-in account with no access, sign out and return a "no access" message; on any other failure return a generic "Could not sign in, try again" message and log nothing about the user. Labels for each input, `aria-invalid` and `aria-describedby` on errors, an error region with `role="alert"` that receives focus, a pending state that disables the submit button, errors cleared on the next submit.
  Done when (real-login checks need a real staff user): with the demo flag off and signed out, `/` and `/doctor` redirect to `/login` while `/manifest.webmanifest`, `/serwist/sw.js`, `/icons/icon-192.png`, `/apple-icon.png` and `/gnrsh-logo.png` still return 200 without a session; a wrong password shows the generic alert and sets no session cookie; a valid staff login lands on that role's route; an authenticated user with no active staff row sees the no-access message and ends with no session cookie.
- [x] 4. **Role homes, guards, header.** Add `app/front-desk`, `app/doctor`, `app/nurse`, `app/shift-manager` and `app/admin`, each with a `layout.tsx` calling `requireRole` for its roles (when there is no real profile and the demo flag is on, render a `DemoGuard` client component instead of redirecting; it reads `localStorage` and redirects as described in In scope) and a `page.tsx` that shows the role title, a greeting with the staff name and department, and its future screens as plain text (from the README users table: front desk F1, F1b, F1c, F2; doctor F3, F4, F7, F9; nurse F3, F4, F8; shift manager F5; admin F6, F10) with a short "coming in later features" note. Replace `app/page.tsx` with the redirect logic. Pages that later read data must call `requireRole` themselves; layouts alone are not the guard. Update `components/layout/Header.tsx` to take the profile: show the name and a translated role label, a Home nav item for the role, and a sign-out button (`<form>` with a server action) when signed in; show the language toggle always. With the demo flag on and no real profile, a small client component shows the demo identity from `localStorage` (translated role label and a "Demo" marker) and its sign-out clears the key and goes to `/login`. Remove the specimen content and its now unused message keys.
  Done when: each role's real account lands on its home with its name and role shown in the header; opening another role's route redirects to the user's own home; a signed-in user opening `/login` is redirected home; sign out lands on `/login` and the next request to a role route redirects to `/login`; the language toggle still works on `/login` and on every home; `npm run lint` and `npm run build` pass.
- [x] 5. **Demo role switcher (localStorage).** Add `lib/demo-role.ts` (client-safe): the five demo role keys, the single storage key `gnrsh.demoRole`, `readDemoRole()` (returns a valid key or `null`; an unknown or tampered value is ignored and removed), `setDemoRole` and `clearDemoRole`. Add a client `DemoRoleSwitcher` on `/login`, rendered only when `NEXT_PUBLIC_DEMO_ROLE_SWITCHER === "true"`, with one button per role (translated labels, and a note that it is for demonstration and uses no account) that stores the role and navigates to that role's home. Add the `DemoGuard` and the header demo identity from step 4 if not already done. Demo identity names are fixed translated labels (for example "Demo doctor"), not data from the database.
  Done when: with the flag off, the switcher is absent from the page HTML and a hand-set `localStorage` value is ignored (the role route redirects to `/login`); with the flag on, each button opens its role home showing the demo identity, another role's route redirects to the demo user's own home, a hand-edited invalid value sends the visitor to `/login` and is cleared, sign out clears the key, and a real Supabase session, when present, takes precedence over a demo value. The browser behavior needs the user to click through; curl can only check the flag-off HTML.
- [x] 6. **Docs and handoff.** Update `AGENTS.md` (env var names and the env file note under Commands) and add a line to `docs/handoff.md` for the data track: real sign-in expects an active `staff` row with a valid role for each auth user, the demo switcher is browser-only and needs no seeded users, later data screens need real sessions (so seeded demo users with a shared password are still wanted before feature 3), and `roles` has no RLS yet (overview open question 2). List the env var names the user must set in Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEMO_ROLE_SWITCHER`); do not set them.
  Done when: the handoff line exists in the log format, `AGENTS.md` names the env vars, and `npm run lint` and `npm run build` pass.

## Files / areas

- New: `proxy.ts`, `lib/supabase/server.ts`, `lib/auth/roles.ts`, `lib/auth/session.ts`, `lib/auth/actions.ts`, `lib/demo-role.ts`
- New: `app/login/page.tsx` (and client components under `components/auth/`: login form, `DemoRoleSwitcher`, `DemoGuard`, header demo identity), `app/front-desk/{layout,page}.tsx`, `app/doctor/{layout,page}.tsx`, `app/nurse/{layout,page}.tsx`, `app/shift-manager/{layout,page}.tsx`, `app/admin/{layout,page}.tsx`
- Changed: `app/page.tsx` (redirect), `app/layout.tsx` and `components/layout/Header.tsx` (profile, nav, sign out), `messages/en.json`, `messages/sw.json`, `.env.example`, `AGENTS.md`, `docs/handoff.md`, `package.json` and `package-lock.json`
- Untouched: `supabase/`, `design/`, `README.md`, `docs/prompts/`, `lib/ai/prompts/`

## Data / contracts

- Real sign-in reads only: `staff` (`user_id`, `full_name`, `department`, `active`, `role_id`) joined to `roles` (`name`), through the signed-in user's own session. The anon key is the only Supabase key used. No writes, no service-role key, no audit rows in this feature. Demo mode touches no Supabase API at all.
- Profile shape returned by `getStaffProfile()`: `{ userId: string; fullName: string; department: string | null; role: RoleName }` or `null`, where `RoleName` is the union of the six `roles.name` values in the schema. `null` means signed out or no access.
- Role to home and segment to allowed roles are the table in In scope. Route segments `/front-desk`, `/doctor`, `/nurse`, `/shift-manager`, `/admin` are reserved for those roles; later features add sub-routes under them. Where shared screens (F3, F4) live is decided in feature 5.
- Sign-in action result shape: `{ error: "invalid" | "noAccess" | "unexpected" } | undefined` (success redirects). Error keys map to translated messages; no raw Supabase error text is shown.
- Trusted actor source is the server-verified Supabase user, never a cookie or form field. Role comes from the database each request, not from the client.
- Demo mode contract: `localStorage` key `gnrsh.demoRole`, value exactly one of `front_desk`, `doctor`, `nurse`, `shift_manager`, `admin`; anything else is invalid, ignored and removed. Demo mode is a display and navigation convenience only. It is not authentication: no server decision, database query, or audit row may trust it, and the server never reads it.
- Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (existing); `NEXT_PUBLIC_DEMO_ROLE_SWITCHER` (`"true"` enables, anything else off), new in `.env.example`. The agent never creates or commits the env file.
- Every user-visible string goes through `next-intl`; both message files keep identical key sets.

## Testing

- No test runner is configured, so tests are not a gate. The role mapping logic is small and pure; verify it with a one-off script in step 2 and say so in the review packet.
- Evidence: `npm run lint`, `npm run build`, curl checks of redirects and public files (flag off), and live sign-in checks against the real Supabase project with at least one real staff user. Demo mode is checked by the user clicking through the five roles. Done-whens that need a real staff user or a browser are reported as not run until they are, and the feature is not marked verified without them.
- No Browser tests command exists. Do not claim automated browser coverage. Visual and keyboard checks of the login form and homes (375 px and 1440 px, focus order, error announcement) need the user to look.

## Notes for the AI

- Branch: the user asked to build the whole plan on `dev-charles` rather than one branch per feature. It was realigned to `main` (`998ce85`, feature 1 plus the teammate's plan edits); the old tip is kept as `dev-charles-before-realign`. Implement on `dev-charles` without creating a feature branch. The team kickoff prompt says Charles works on `charles-dev`, pushes there and never pushes to `main`; `/complete` squash-merges into `main`, so raise the branch and merge flow with the user at completion instead of deciding it here.
- Follow `coding-standards.md`: server components by default, `'use client'` only for the login form, no `any`, no comments that restate code, no em dashes in generated text. Use the Next.js docs bundled in `node_modules/next/dist/docs` for `proxy.ts`, and the installed `@supabase/ssr` docs for cookie handling.
- Security stance (established boundary: auth, sessions): verify the real user on the server on every protected request; keep keys server-side; do not log credentials, emails or staff data; generic login errors. The demo switcher is off unless the env flag is set, and with it on, anyone can pick any role in the browser. That is acceptable only because demo mode grants no data access. RLS in the database remains the real data protection.
- Demo mode weakens the sign-in redirect on purpose while the flag is on. Keep every demo-only branch behind the flag so a non-demo deployment keeps the strict behavior.
- No validation library is chosen yet (see `coding-standards.md` TODO). Two required strings do not justify one; check with `typeof` and non-empty after trim. Revisit when the first larger form lands.
- Do not commit, push, create `.env.local`, or set Vercel env vars.

## Open questions

Non-blocking, with the assumption each build step uses.

1. **Demo mode and later features (decided by the user, recorded as a risk).** Demo accounts are browser `localStorage` only, with no Supabase session. Features 3 onward read RLS-protected tables, which return nothing without a real session. Before feature 3, either seed real demo users (data track) and add a session-based switcher, or accept an empty-data demo. The switcher can be swapped later without changing the route guards.
2. **`nurse_in_charge` home.** Assumed: the nurse home.
3. **Wrong-role access.** Assumed: redirect to the user's own home rather than a "not allowed" page.
4. **`roles` has no RLS yet** (overview open question 2). The real-login role lookup embeds `roles(name)`; a later restrictive policy must still allow it for signed-in staff.
5. **Env file.** No `.env` or `.env.local` was found at spec time; step 1 needs one for real-login checks.

## Verification gaps (recorded at implement time)

Deferred by the user because `roles` is empty in the Supabase project (no staff can exist). Not run:

- Valid staff sign-in landing on the role home, and the signed-in header showing name and role
- An authenticated account with no active staff row seeing the no-access message and ending with no session cookie
- Real-session precedence over a demo value
- Sign-out of a real session

Run these once the data track seeds `roles` and one auth user with a `staff` row. Observed and passing: wrong-password sign-in (generic alert, no cookie) against the real project; demo mode click-through, wrong-role redirect, tampered `localStorage` value and flag-off behavior (user-confirmed in the browser); public PWA files return 200 without a session.


<!-- blueprint:completion {"schemaVersion":2,"specBytes":18671,"specSha256":"b146721137a1edc8b0cbd08afda599a0ded845e90d10c6afdc23c6cc5a1f3f02","branch":"refs/heads/dev-charles","head":"76e316731cfc698f6c7d87ea184a415bb070ccc4","baseRef":"refs/heads/main","baseCommit":"998ce85891a07e91176696401c8b8b051eb68ae6","sourceTree":"82cff887e42b99693944a8a604e46edaee8611e0","landing":"local-merge","absentOptional":[]} -->

## Independent review

**Status:** passed
**Target commit:** 76e316731cfc698f6c7d87ea184a415bb070ccc4
**Base commit:** 998ce85891a07e91176696401c8b8b051eb68ae6
**Base ref:** main
**Spec hash:** b146721137a1edc8b0cbd08afda599a0ded845e90d10c6afdc23c6cc5a1f3f02
**Prepared by:** claude
**Builder model:** claude-sonnet-5-5
**Requested reviewer:** claude
**Requested model:** claude-opus-5-5
**Requested execution:** automatic
**Requested at:** 2026-11-28T23:04:25Z
**Workflow:** regular
**Check required:** no
**Reviewer adapter:** claude
**Reviewer model:** claude-opus-5-5
**Reviewer context:** fresh subagent
**Actual execution:** automatic
**Reviewed at:** 2026-11-28T23:06:14Z
**Scope:** current
**Lenses:** quality, security, performance, tests
**Verdict:** passed
**Check result:** not-required

### Commands

- `git rev-parse HEAD`: pass (equals Target commit)
- `git merge-base main 76e316731cfc698f6c7d87ea184a415bb070ccc4`: pass (equals Base commit)
- `sha256sum blueprint/context/current-feature.md`: pass (equals Spec hash)
- `git status --short --untracked-files=all`: pass (only `blueprint/context/review.md` modified)
- `git diff 998ce85..76e3167`: pass (full delta, 38 files, reviewed)
- `npm run lint`: pass
- Message key parity script (en.json vs sw.json key sets): pass (identical)
- `npm run build`: unavailable (not run by the reviewer; Check not required)

### Evidence

- Every source file in the delta was read: `proxy.ts`, `lib/supabase/{proxy,server,env}.ts`, `lib/auth/{actions,roles,session}.ts`, `lib/demo-role.ts`, `components/auth/*`, `components/roles/RoleHome.tsx`, `components/layout/Header.tsx`, `app/page.tsx`, `app/layout.tsx`, `app/login/page.tsx`, the five role `layout.tsx`/`page.tsx` pairs, messages, `.env.example`, `AGENTS.md`, `docs/handoff.md`, `package.json`.
- Auth: server verification uses `auth.getUser()` (session.ts:47); the proxy uses `getClaims()`; no `getSession` anywhere. Role is read from `staff` joined to `roles` per request; inactive, missing, or unknown roles return `null`.
- Authorization: `RoleGate` calls `requireRole(rolesFor(segment))` for real users; the demo path is reached only when `isDemoEnabled()` and there is no real profile, and the server never reads `localStorage`. A real session takes precedence over a demo value in `RoleGate`, `Header`, and `app/page.tsx`.
- Demo mode grants no Supabase session or data access; with the flag off the proxy and `requireRole` redirect signed-out requests to `/login`.
- Redirects use only fixed paths from `homeForRole`; no `next` parameter, so no open redirect.
- Sign-in errors map to three keys; no raw Supabase text is shown; the logged message is the error message only, no email or password.
- Matcher excludes `_next/`, `login`, `manifest.webmanifest`, `serwist/`, `icons/`, `apple-icon.png`, `gnrsh-logo.png`, `favicon.ico` as specified.
- Only the anon key and public URL are used; no service-role key in the delta.
- Login form: labelled inputs, `role="alert"` region focused on error, pending state disables submit.
- `DemoGuard` and `useDemoRole` use a server snapshot of `null`/not-ready, so there is no hydration mismatch.

### Findings

- F-01 [P2] open: staff lookup failure after sign-in leaves a session that breaks every page, including `/login`
- F-02 [P3] open: failed sign-in clears the typed email; `aria-invalid` set on both fields for non-credential errors
- F-03 [P3] unverified: `/login` excluded from the proxy, so a token refresh there cannot persist cookies

### Remaining risk

- Real sign-in paths not exercised: valid staff sign-in and header, no-access sign-out leaving no cookie, real-session precedence over demo, and real sign-out (the Supabase `roles` table is empty, so no staff user can exist). Recorded as spec verification gaps.
- `npm run build` not run by the reviewer; relies on the builder's recorded pass.
- No unit test runner: `homeForRole`/`canAccess` have only the builder's uncommitted one-off script, no durable tests.
- No browser test harness: hydration, focus, keyboard, and 375 px/1440 px layout of the login form and homes not verified by the reviewer.
- In demo mode the role page server output is sent in the RSC payload to any visitor even when `DemoGuard` hides it. It is static text today; later pages that read data must call `requireRole` themselves, as the spec requires.
- Each protected request does proxy `getClaims` plus `getUser` and a `staff` query (cached per request). Acceptable now; not profiled.

## Try it now

1. Set `NEXT_PUBLIC_DEMO_ROLE_SWITCHER=true` in `.env.local`, run `npm run dev`, and open http://localhost:3000/login.
2. Click **Open as Doctor**: you land on `/doctor` with "Demo · Doctor" in the header.
3. Type `/admin` in the address bar: you are sent back to `/doctor`.
4. Click **Sign out**: you return to `/login`.

Not done: valid staff sign-in, the no-access account, real-session precedence and real sign-out (the Supabase `roles` table is empty; see the spec's Verification gaps).
