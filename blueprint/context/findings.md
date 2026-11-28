# Findings

> **Generated file.** The findings ledger: review findings raised by `/audit`
> against the work in progress, each with a durable ID, severity (P0-P3), and
> status. `/implement` marks repaired findings `fixed`, a later `/audit` pass
> moves them to `closed`, and `/complete` refuses to land while any P0 or P1
> finding is `open` or `fixed`, then archives resolved findings with the work
> and resets this file.

### F-01 [P2] open - Staff lookup failure after sign-in leaves a session that breaks every page, including /login

**File:** lib/auth/actions.ts:28, lib/auth/actions.ts:34, app/layout.tsx:26, lib/auth/session.ts:32
**Found:** 2026-11-28 by /audit independent (scope: current; lens: quality, security)
**Why it matters:** `signInWithPassword` has already written the session cookies when `fetchStaffProfile` runs. If that query errors (it throws on any PostgREST error), the catch returns `unexpected` without signing out, so the browser keeps a valid session. The root layout then calls `getStaffProfile()` on every route, including `/login`, and the same error propagates. There is no `app/error.tsx` or `app/global-error.tsx`, so with a persistent query error (schema drift, or a future `roles` or `staff` policy that errors instead of filtering) the user gets the default error page everywhere and has no sign-out control to recover; only clearing cookies helps. The same hard dependency means a Supabase outage (`isAuthRetryableFetchError`, session.ts:48) also takes down `/login`, and demo mode too when Supabase is configured.
**Suggested fix:** In `signIn`, sign out (best effort) before returning `unexpected` whenever a session was created, for example by moving `fetchStaffProfile` into its own try block that calls `supabase.auth.signOut()` on failure. Optionally add a small `app/error.tsx` so a failed profile lookup shows a translated message with a link back to `/login` instead of the framework error page. No current requirement is lost.
**Resolution:**

### F-02 [P3] open - Failed sign-in clears the typed email and marks both fields invalid for non-credential errors

**File:** components/auth/LoginForm.tsx:22, components/auth/LoginForm.tsx:44, components/auth/LoginForm.tsx:59
**Found:** 2026-11-28 by /audit independent (scope: current; lens: quality)
**Why it matters:** With React 19.3, a `<form action={...}>` driven by `useActionState` resets uncontrolled inputs when the action transition completes, so after "Email or password is incorrect" the staff member must retype the email as well as the password. Separately, `aria-invalid` and `aria-describedby` are set on both inputs for the `noAccess` and `unexpected` errors, which tells screen-reader users the field values are wrong when they are not.
**Suggested fix:** Return the submitted email in the error state (never the password) and use it as the email input's `defaultValue`, or keep the email controlled. Set `aria-invalid` only for the `invalid` error, and keep `aria-describedby` pointing at the alert for all errors.
**Resolution:**

### F-03 [P3] unverified - /login is excluded from the proxy, so a token refresh there cannot persist cookies

**File:** proxy.ts:23, lib/supabase/server.ts:22, app/login/page.tsx:11
**Found:** 2026-11-28 by /audit independent (scope: current; lens: security)
**Why it matters:** The matcher excludes `/login`, but the root layout and the login page still call `getStaffProfile()` -> `auth.getUser()`. With an expired access token, supabase-js refreshes inside a Server Component, where `setAll` throws and is swallowed, so the rotated refresh token is not written back. The immediate redirect to the role home usually falls inside Supabase's refresh-token reuse interval, so the impact is likely nil, but a slow follow-up request could hit reuse detection and end the session. Not verified because real sign-in cannot yet be exercised (`roles` is empty).
**Suggested fix:** Verify once a real staff user exists (sign in, wait past access-token expiry, open `/login`). If a sign-out reproduces, keep `/login` inside the matcher for session refresh while still skipping the unauthenticated redirect for it.
**Resolution:**
