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

### F-04 [P2] open - Concurrent bookings can take the same doctor slot (check-then-insert, no constraint)

**File:** lib/front-desk/actions.ts:136, lib/front-desk/actions.ts:137, lib/front-desk/actions.ts:140
**Found:** 2026-11-29 by /audit independent (scope: current; lens: security, performance)
**Why it matters:** `bookAppointment` recomputes free slots and runs `hasConflict`, then inserts in a separate call. Two front desk users who submit the same `<doctor>|<start>` slot within that window both pass the checks and both insert a `confirmed` appointment, so one doctor gets two patients at the same time and both patients get a confirmation SMS. Nothing in `appointments` (001) or 003/005 prevents overlap. The spec records this as a known gap (Data / contracts, Concurrency; docs/handoff.md), so it is not a blocker, but it is a real data-integrity risk once more than one desk is booking.
**Suggested fix:** Request from the data track either an exclusion constraint on `appointments (staff_id, tstzrange(starts_at, ends_at))` filtered to active statuses, or a `book_appointment(...)` security-definer function that locks and inserts in one transaction; then map the constraint violation (23P01) to `slotTaken`. No current requirement is lost.
**Resolution:**

### F-05 [P3] open - Main write and audit insert are separate calls; a failed audit reports `unexpected` after the record was saved, and a walk-in retry duplicates the check-in

**File:** lib/front-desk/actions.ts:156, lib/front-desk/actions.ts:200, lib/front-desk/actions.ts:259, lib/front-desk/actions.ts:433
**Found:** 2026-11-29 by /audit independent (scope: current; lens: quality)
**Why it matters:** Each action inserts the main row, then the `audit_log` row. If the audit insert fails, the user sees "unexpected" although the appointment, check-in, decision or child already exists, and the record has no audit entry. Retrying is safe for booking (slot now taken), decisions (already decided) and child registration (duplicate check fires), but `checkInWalkIn` has no such guard, so a retry creates a second `checked_in` appointment for the same patient. Documented as an accepted gap in the spec's Atomicity note.
**Suggested fix:** Ask the data track for transactional functions (record plus audit) as already listed in docs/handoff.md. Until then, optionally make the walk-in action refuse a second `checked_in` walk-in for the same patient and service on the same demo day. No current requirement is lost.
**Resolution:**

### F-06 [P3] open - Duplicate decision update does not re-check status, so a racing request can overwrite a final decision

**File:** lib/front-desk/actions.ts:238
**Found:** 2026-11-29 by /audit independent (scope: current; lens: security)
**Why it matters:** `decideDuplicate` reads the pair row, refuses `same_person` / `different_people`, then updates by `id` only. Two clerks deciding the same open or escalated pair at once both pass the read, and the later write silently replaces the earlier "final" decision (both audit rows remain). Likewise, two concurrent first decisions on a pair with no row hit the `unique (patient_a, patient_b)` constraint and the loser sees "unexpected" instead of "already decided".
**Suggested fix:** Add `.in("status", ["open", "escalated"])` to the update and treat zero updated rows as `alreadyDecided` (select the id back to count). Map a 23505 on the insert path to `alreadyDecided`. No current requirement is lost.
**Resolution:**

### F-07 [P3] open - "Register anyway" can succeed without recording the different-people pair

**File:** lib/front-desk/actions.ts:429
**Found:** 2026-11-29 by /audit independent (scope: current; lens: quality)
**Why it matters:** Step 8 says registering anyway "also records the pair as `different_people` with that note". If that `possible_duplicates` insert fails, the action only logs and continues, so the child is created with no recorded decision; F1 will later raise a duplicate banner for a pair staff already resolved. The confirmation note survives only in the audit detail.
**Suggested fix:** Treat the failed insert like the audit failure (report `unexpected` after the main write, as the spec's atomicity rule does), or include it in the transactional function requested from the data track. No current requirement is lost.
**Resolution:**

### F-08 [P3] open - F1 page parses `appointment_minutes` differently from the actions

**File:** app/front-desk/page.tsx:108, lib/front-desk/actions.ts:78, lib/front-desk/slots.ts:44
**Found:** 2026-11-29 by /audit independent (scope: current; lens: quality, performance)
**Why it matters:** The actions use `appointmentMinutes()` (finite and greater than zero, else 30), but the page uses `Number(...) || 30`, which accepts a negative value. With a negative admin setting, `computeFreeSlots` steps backwards and its loop never ends, hanging the F1 render. Only reachable through an admin misconfiguration, hence P3; it is also duplicated logic.
**Suggested fix:** Export `appointmentMinutes` from a non-action module (for example `queries.ts`) and use it in both places. No current requirement is lost.
**Resolution:**
