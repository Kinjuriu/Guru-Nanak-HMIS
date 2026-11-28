-- GNRSH HMIS: row-level security fixes (wireframe 06)
-- Found by scripts/rls_check.sql. Run after 001_init.sql and 002_seed_reference.sql.
-- Safe to run more than once. No table or column names change.
--
-- Fixes:
--   - Shift manager could read patient contact details (wireframe 06: no access).
--   - Admin could edit patients, guardians, booking requests, appointments, shifts and
--     cover offers (wireframe 06: view only).
--   - Doctors could edit appointments; doctors and nurses could edit guardians (view only).
--   - Front desk could read the roster; doctors and nurses could read everyone's shifts
--     (wireframe 06: no access, view own).
--   - Nurse in charge could edit shifts and cover on every ward (edit own ward).
--   - Every role could read every staff record, including phone and licence expiry
--     (wireframe 06: only shift manager and admin). Names stay readable through the
--     new staff_directory view so booking and audit screens can show them.
--   - Any staff member could write audit rows in someone else's name.
--   - cover_candidates() ran with the caller's rights, so it leaked the roster to front
--     desk and to other wards, and would show nothing to the nurse in charge once staff
--     records were locked down.
--   - roles, services, beds, settings and availability had RLS on but no policies, so
--     the app could not read them at all.
--   - Doctors and nurses could not read possible_duplicates, which the chart needs for
--     linked allergies.
--
-- Not enforced yet: "edit own patients" (doctor) and "edit own ward" (nurse) on visits,
-- notes, orders, results and admissions. Any doctor or nurse can still edit any clinical
-- record. Needs a rule for who "owns" a patient before it can go in the database.

-- ---------- Helpers ----------

alter function my_role() set search_path = public;

create or replace function my_staff_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from staff where user_id = auth.uid()
$$;

-- The inpatient ward named in the signed-in staff member's department ('Medical ward').
create or replace function my_ward_id() returns uuid
language sql stable security definer set search_path = public as $$
  select sv.id from staff s
  join services sv on sv.name_en = s.department and sv.kind = 'inpatient'
  where s.user_id = auth.uid()
$$;

-- ---------- Contact details: patients, guardians, possible duplicates ----------
-- Front desk edits. Doctor, nurse, nurse in charge and admin view. Shift manager none.

drop policy if exists patients_read  on patients;
drop policy if exists patients_write on patients;
create policy patients_read  on patients for select
  using (my_role() in ('front_desk','doctor','nurse','nurse_in_charge','admin'));
create policy patients_write on patients for all
  using (my_role() = 'front_desk') with check (my_role() = 'front_desk');

drop policy if exists guardians_all   on guardians;
drop policy if exists guardians_read  on guardians;
drop policy if exists guardians_write on guardians;
create policy guardians_read  on guardians for select
  using (my_role() in ('front_desk','doctor','nurse','nurse_in_charge','admin'));
create policy guardians_write on guardians for all
  using (my_role() = 'front_desk') with check (my_role() = 'front_desk');

-- Admin keeps write here: F1b says an admin can undo a link.
drop policy if exists dup_front on possible_duplicates;
drop policy if exists dup_read  on possible_duplicates;
drop policy if exists dup_write on possible_duplicates;
create policy dup_read  on possible_duplicates for select
  using (my_role() in ('front_desk','doctor','nurse','nurse_in_charge','admin'));
create policy dup_write on possible_duplicates for all
  using (my_role() in ('front_desk','admin')) with check (my_role() in ('front_desk','admin'));

-- ---------- Appointments and booking requests ----------
-- appt_read (every signed-in role) stays as it is.

drop policy if exists appt_write on appointments;
create policy appt_write on appointments for all
  using (my_role() = 'front_desk') with check (my_role() = 'front_desk');

drop policy if exists req_front on booking_requests;
drop policy if exists req_read  on booking_requests;
drop policy if exists req_write on booking_requests;
create policy req_read  on booking_requests for select using (my_role() in ('front_desk','admin'));
create policy req_write on booking_requests for all
  using (my_role() = 'front_desk') with check (my_role() = 'front_desk');

-- ---------- Roster: shifts, cover offers, availability ----------
-- Shift manager edits all. Admin views all. Nurse in charge edits her own ward.
-- Doctors and nurses view their own shifts. Front desk none.

drop policy if exists shifts_read  on shifts;
drop policy if exists shifts_write on shifts;
create policy shifts_read on shifts for select using (
  my_role() in ('shift_manager','admin')
  or (my_role() = 'nurse_in_charge' and service_id = my_ward_id())
  or (my_role() in ('doctor','nurse','nurse_in_charge') and my_staff_id() in (staff_id, covered_by)));
create policy shifts_write on shifts for all using (
  my_role() = 'shift_manager'
  or (my_role() = 'nurse_in_charge' and service_id = my_ward_id())
) with check (
  my_role() = 'shift_manager'
  or (my_role() = 'nurse_in_charge' and service_id = my_ward_id()));

drop policy if exists offers_mgr   on cover_offers;
drop policy if exists offers_read  on cover_offers;
drop policy if exists offers_write on cover_offers;
create policy offers_read on cover_offers for select using (
  my_role() in ('shift_manager','admin')
  or (my_role() = 'nurse_in_charge'
      and exists (select 1 from shifts sh where sh.id = shift_id and sh.service_id = my_ward_id())));
create policy offers_write on cover_offers for all using (
  my_role() = 'shift_manager'
  or (my_role() = 'nurse_in_charge'
      and exists (select 1 from shifts sh where sh.id = shift_id and sh.service_id = my_ward_id()))
) with check (
  my_role() = 'shift_manager'
  or (my_role() = 'nurse_in_charge'
      and exists (select 1 from shifts sh where sh.id = shift_id and sh.service_id = my_ward_id())));

alter table availability enable row level security;
drop policy if exists avail_read  on availability;
drop policy if exists avail_write on availability;
create policy avail_read on availability for select using (
  my_role() in ('shift_manager','nurse_in_charge','admin') or staff_id = my_staff_id());
create policy avail_write on availability for all
  using (my_role() = 'shift_manager') with check (my_role() = 'shift_manager');

-- Runs with owner rights so the nurse in charge can see candidates from any ward
-- without reading their staff records, but only for shifts she is allowed to cover.
-- Same body as 001 plus the last condition.
create or replace function cover_candidates(p_shift uuid)
returns table (staff_id uuid, full_name text, employment_type text, hours_this_week numeric)
language sql stable security definer set search_path = public as $$
  with s as (select * from shifts where id = p_shift),
  hrs as (
    select st.id as sid,
           coalesce(sum(extract(epoch from (x.ends_at - x.starts_at)) / 3600), 0) as h
    from staff st
    cross join s
    left join shifts x
      on (x.staff_id = st.id or x.covered_by = st.id)
     and x.status <> 'absent'
     and x.starts_at >= date_trunc('week', s.starts_at)
     and x.starts_at <  date_trunc('week', s.starts_at) + interval '7 days'
    group by st.id
  )
  select st.id, st.full_name, st.employment_type, hrs.h
  from staff st
  join hrs on hrs.sid = st.id
  cross join s
  where st.active
    and st.id is distinct from s.staff_id   -- not the person who is off
    and st.cadre = s.required_cadre
    and (s.required_qualification is null or s.required_qualification = any(st.qualifications))
    and (st.licence_expiry is null or st.licence_expiry >= s.ends_at::date)
    and not exists (
      select 1 from shifts o
      where (o.staff_id = st.id or o.covered_by = st.id) and o.status <> 'absent'
        and tstzrange(o.starts_at, o.ends_at) && tstzrange(s.starts_at, s.ends_at))
    and (st.employment_type = 'regular'
         or exists (select 1 from availability a
                    where a.staff_id = st.id and a.starts_at <= s.starts_at and a.ends_at >= s.ends_at))
    and hrs.h + extract(epoch from (s.ends_at - s.starts_at)) / 3600 <= st.max_hours_week
    and (my_role() in ('shift_manager','admin')
         or (my_role() = 'nurse_in_charge' and s.service_id = my_ward_id()))
  order by (st.employment_type = 'regular') desc, hrs.h asc
$$;

-- ---------- Staff ----------
-- Full records: shift manager and admin, plus your own row. staff_admin (admin edits) stays.

drop policy if exists staff_read on staff;
create policy staff_read on staff for select
  using (my_role() in ('shift_manager','admin') or user_id = auth.uid());

-- Names only, for booking grids, queues and the audit log. The view runs with owner
-- rights to get past staff_read, so it filters to signed-in staff itself and is
-- read only (a simple view would otherwise let callers update staff through it).
create or replace view staff_directory as
  select id, full_name, cadre, department, employment_type, active
  from staff
  where my_role() is not null;
revoke all on staff_directory from anon, authenticated;
grant select on staff_directory to authenticated;

-- ---------- Audit log ----------
-- Add rows only as yourself. audit_read (admin) stays.

drop policy if exists audit_insert on audit_log;
create policy audit_insert on audit_log for insert with check (staff_id = my_staff_id());

-- ---------- Reference tables: roles, services, beds, settings ----------
-- Every signed-in role reads them; admin edits (F6, F10).

alter table roles    enable row level security;
alter table services enable row level security;
alter table beds     enable row level security;
alter table settings enable row level security;

drop policy if exists roles_read     on roles;
drop policy if exists roles_admin    on roles;
drop policy if exists services_read  on services;
drop policy if exists services_admin on services;
drop policy if exists beds_read      on beds;
drop policy if exists beds_admin     on beds;
drop policy if exists settings_read  on settings;
drop policy if exists settings_admin on settings;

create policy roles_read     on roles    for select using (my_role() is not null);
create policy roles_admin    on roles    for all using (my_role() = 'admin') with check (my_role() = 'admin');
create policy services_read  on services for select using (my_role() is not null);
create policy services_admin on services for all using (my_role() = 'admin') with check (my_role() = 'admin');
create policy beds_read      on beds     for select using (my_role() is not null);
create policy beds_admin     on beds     for all using (my_role() = 'admin') with check (my_role() = 'admin');
create policy settings_read  on settings for select using (my_role() is not null);
create policy settings_admin on settings for all using (my_role() = 'admin') with check (my_role() = 'admin');
