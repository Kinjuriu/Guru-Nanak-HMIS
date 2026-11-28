-- GNRSH HMIS: doctors may update the status of their own appointments
-- Run after 003_rls_fixes.sql. Safe to run more than once. No table or column names change.
--
-- A doctor can update an appointment only when staff_id is their own staff id, and only
-- the status and checked_in_at columns (for example "in service", "done", "no-show").
-- Front desk keeps full edit rights through appt_write from 003.
--
-- Row-level security picks the rows; it cannot limit columns. The trigger below does that:
-- if a doctor changes any other column, the update fails with a permission error.

drop policy if exists appt_doctor_status on appointments;
create policy appt_doctor_status on appointments for update
  using (my_role() = 'doctor' and staff_id = my_staff_id())
  with check (my_role() = 'doctor' and staff_id = my_staff_id());

create or replace function appointments_doctor_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if my_role() = 'doctor'
     and (new.id, new.patient_id, new.service_id, new.staff_id, new.starts_at, new.ends_at,
          new.channel, new.priority)
         is distinct from
         (old.id, old.patient_id, old.service_id, old.staff_id, old.starts_at, old.ends_at,
          old.channel, old.priority) then
    raise exception 'Doctors can change only status and checked_in_at on their own appointments'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

drop trigger if exists appointments_doctor_columns on appointments;
create trigger appointments_doctor_columns
  before update on appointments
  for each row execute function appointments_doctor_columns();
