-- Proposal from the app track (Charles) for the data track (Stephane).
-- Applied as supabase/migrations/005_front_desk_booking.sql without staff_display_names
-- (names come from the staff_directory view). Kept for the record.
-- Why: on the live project the front desk role cannot read `shifts` (0 rows) or
-- `staff` (own row only), so the F1 booking panel cannot list doctors or free
-- slots, and screens cannot show a doctor's or decider's name. These two
-- read-only functions expose only what the screens need, instead of opening the
-- whole `shifts` and `staff` tables to the front desk.
-- Suggested file: supabase/migrations/003_front_desk_booking.sql

-- Doctors' working shifts for one outpatient service, for booking (F1, F2).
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
revoke all on function bookable_doctors(uuid, timestamptz, int) from public;
grant execute on function bookable_doctors(uuid, timestamptz, int) to authenticated;

-- Display names for staff ids already shown on a record (appointment doctor,
-- duplicate decision maker). Names only; no phone, licence or hours.
create or replace function staff_display_names(p_ids uuid[])
returns table (id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select st.id, st.full_name
  from staff st
  where my_role() is not null and st.id = any(p_ids)
$$;
revoke all on function staff_display_names(uuid[]) from public;
grant execute on function staff_display_names(uuid[]) to authenticated;
