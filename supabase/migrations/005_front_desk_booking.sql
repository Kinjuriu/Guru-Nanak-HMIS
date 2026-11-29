-- GNRSH HMIS: front desk booking (F1, F2)
-- Run after 004_doctor_appointment_status.sql. Safe to run more than once.
-- No table or column names change. No new tables, so no new RLS policies.
--
-- From Charles's proposal (docs/proposals/front-desk-booking.sql). The front desk
-- cannot read `shifts` (wireframe 06: roster, no access), so the booking panel cannot
-- list doctors or their working hours. bookable_doctors() returns only the doctor's id,
-- name and shift times for one outpatient service, for front desk and admin. It does
-- not return phone, licence, hours worked or any other staff column.
--
-- Changes from the proposal:
--   - staff_display_names() is left out. staff_directory (003) already gives every
--     signed-in role id and full_name, so screens read names from there.
--   - Execute is revoked from anon as well as public. Supabase grants execute on new
--     functions to anon directly, so revoking from public alone leaves it callable.
--
-- Drift check against the live database (29 Nov 2026): tables, columns, constraints,
-- indexes, policies, triggers and the staff_directory view match 001 to 004. The one
-- live-only object is the Supabase project setting that turns RLS on for every new
-- table in public: function rls_auto_enable() and event trigger ensure_rls. It was
-- created by Supabase, not by SQL from either of us, and is not recreated here.

-- Doctors' working shifts for one outpatient service, for booking.
-- A covered shift lists the covering doctor. Absent and offered shifts are left out.
create or replace function bookable_doctors(p_service uuid, p_from timestamptz, p_days int default 7)
returns table (staff_id uuid, full_name text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select st.id, st.full_name, s.starts_at, s.ends_at
  from shifts s
  join staff st on st.id = case when s.status = 'covered' then s.covered_by else s.staff_id end
  join roles r on r.id = st.role_id
  where my_role() in ('front_desk', 'admin')
    and s.service_id = p_service
    and s.status in ('scheduled', 'covered')
    and s.ends_at > p_from
    and s.starts_at < p_from + make_interval(days => p_days)
    and st.active
    and r.name = 'doctor'
  order by st.full_name, s.starts_at
$$;
revoke all on function bookable_doctors(uuid, timestamptz, int) from public, anon;
grant execute on function bookable_doctors(uuid, timestamptz, int) to authenticated;
