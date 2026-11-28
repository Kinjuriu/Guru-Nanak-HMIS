-- GNRSH HMIS: first schema
-- Fictional data only. Run in the Supabase SQL editor or with `npx supabase db push`.
-- Feature tags in comments (F1, F2 ...) match the README feature list.

create extension if not exists pg_trgm;        -- name similarity (Mohammed vs Mohamed)
create extension if not exists fuzzystrmatch;  -- sound-alike matching

-- ---------- Reference tables ----------

create table services (
  id           uuid primary key default gen_random_uuid(),
  code         text unique not null,           -- 'GEN', 'PAED', 'MAT', 'LAB', 'IMG', 'CAS', 'MED_WARD'
  name_en      text not null,
  name_sw      text not null,
  kind         text not null check (kind in ('outpatient','inpatient','lab','imaging','pharmacy'))
);

create table roles (
  id           uuid primary key default gen_random_uuid(),
  name         text unique not null,           -- front_desk, doctor, nurse, nurse_in_charge, shift_manager, admin
  inherits     text[] default '{}',            -- roles this role builds on (F10)
  permissions  jsonb not null default '{}'     -- e.g. {"patients":"edit","visit_notes":"none"}
);

create table staff (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid unique references auth.users(id),
  full_name        text not null,
  role_id          uuid not null references roles(id),
  cadre            text not null check (cadre in ('doctor','clinical_officer','nurse','midwife','lab','radiographer','front_desk','admin')),
  qualifications   text[] not null default '{}',   -- e.g. {'KRCHN','midwife'}
  licence_expiry   date,
  employment_type  text not null check (employment_type in ('regular','locum')),
  department       text,
  max_hours_week   int not null default 45,
  phone            text,
  active           boolean not null default true
);

-- ---------- Patients (F1, F1b, F1c) ----------

create table patients (
  id                 uuid primary key default gen_random_uuid(),
  hospital_number    text unique not null,          -- GN-004512
  first_name         text not null,
  middle_name        text,
  last_name          text not null,
  sex                text not null check (sex in ('F','M')),
  date_of_birth      date not null,
  national_id        text,
  phone              text,                          -- null for most children
  preferred_language text not null default 'en' check (preferred_language in ('en','sw')),
  allergies          text[] not null default '{}',
  consent_recording  boolean not null default false,
  consent_at         timestamptz,
  source             text not null default 'new' check (source in ('new','migrated')),
  created_at         timestamptz not null default now()
);
create index patients_phone_idx on patients (phone);
create index patients_name_trgm on patients using gin ((first_name || ' ' || last_name) gin_trgm_ops);

create table guardians (                           -- up to two per child (F1c)
  id                  uuid primary key default gen_random_uuid(),
  child_id            uuid not null references patients(id) on delete cascade,
  guardian_patient_id uuid references patients(id),   -- set when the guardian is also a patient
  full_name           text not null,
  relationship        text not null,               -- mother, father, grandmother ...
  phone               text not null,
  position            int not null check (position in (1,2)),
  unique (child_id, position)
);
create index guardians_phone_idx on guardians (phone);

create table possible_duplicates (                 -- staff decide, never auto-merge (F1b)
  id            uuid primary key default gen_random_uuid(),
  patient_a     uuid not null references patients(id),
  patient_b     uuid not null references patients(id),
  score         numeric(4,3) not null,             -- 0 to 1
  reason        text not null,                     -- 'same DOB, same phone, names 93% similar'
  status        text not null default 'open' check (status in ('open','same_person','different_people','escalated')),
  decided_by    uuid references staff(id),
  decided_at    timestamptz,
  decision_note text,
  unique (patient_a, patient_b)
);

-- Candidate duplicates for one patient. Front desk calls this at check-in.
create or replace function find_possible_duplicates(p_id uuid, min_score numeric default 0.6)
returns table (other_id uuid, score numeric, reason text) language sql stable as $$
  select * from (
  select o.id,
         round((similarity(p.first_name||' '||p.last_name, o.first_name||' '||o.last_name) * 0.6
              + (case when p.date_of_birth = o.date_of_birth then 0.25 else 0 end)
              + (case when p.phone is not null and p.phone = o.phone then 0.15 else 0 end))::numeric, 3) as score,
         concat_ws(', ',
           case when p.date_of_birth = o.date_of_birth then 'same date of birth' end,
           case when p.phone = o.phone then 'same phone' end,
           'names ' || round(similarity(p.first_name||' '||p.last_name, o.first_name||' '||o.last_name)*100) || '% similar')
  from patients p join patients o on o.id <> p.id
  where p.id = p_id
    and (similarity(p.first_name||' '||p.last_name, o.first_name||' '||o.last_name) > 0.4
         or dmetaphone(p.last_name) = dmetaphone(o.last_name))
  ) c where c.score >= min_score
  order by 2 desc
$$;

-- ---------- Appointments and booking requests (F2) ----------

create table appointments (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references patients(id),
  service_id  uuid not null references services(id),
  staff_id    uuid references staff(id),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'confirmed' check (status in ('requested','confirmed','checked_in','in_service','done','no_show','cancelled')),
  channel     text not null check (channel in ('phone','whatsapp','online','walk_in')),
  priority    text not null default 'normal' check (priority in ('normal','emergency')),
  checked_in_at timestamptz
);
create index appointments_day_idx on appointments (starts_at);

create table booking_requests (
  id              uuid primary key default gen_random_uuid(),
  received_at     timestamptz not null default now(),
  channel         text not null check (channel in ('phone','whatsapp','online')),
  language        text not null check (language in ('en','sw')),
  raw_text        text not null,
  from_phone      text,
  parsed          jsonb,          -- Claude's reading: {"service":"PAED","when":"tomorrow morning","for":"child"}
  matched_patient uuid references patients(id),
  suggested_slot  timestamptz,
  status          text not null default 'new' check (status in ('new','confirmed','rejected')),
  handled_by      uuid references staff(id),
  appointment_id  uuid references appointments(id)
);

-- ---------- Visits, notes, orders, results, admission (F3, F4, F7, F8, F9) ----------

create table visits (
  id             uuid primary key default gen_random_uuid(),
  patient_id     uuid not null references patients(id),
  appointment_id uuid references appointments(id),
  service_id     uuid not null references services(id),
  staff_id       uuid not null references staff(id),
  started_at     timestamptz not null default now(),
  vitals         jsonb        -- {"bp":"188/118","pulse":88,"temp":36.8,"weight":84}
);

create table visit_notes (
  id           uuid primary key default gen_random_uuid(),
  visit_id     uuid not null references visits(id) on delete cascade,
  source       text not null check (source in ('audio','photo','typed')),
  transcript   text,
  draft        jsonb,         -- {"complaint":..,"history":..,"examination":..,"assessment":..,"plan":..,"gaps":[..]}
  final        jsonb,
  status       text not null default 'draft' check (status in ('draft','approved')),
  approved_by  uuid references staff(id),
  approved_at  timestamptz
);

create table orders (
  id          uuid primary key default gen_random_uuid(),
  visit_id    uuid not null references visits(id),
  kind        text not null check (kind in ('lab','imaging','prescription','admission','follow_up')),
  detail      text not null,  -- 'CT head without contrast', 'U&E', 'Medical ward'
  status      text not null default 'ordered' check (status in ('ordered','in_progress','resulted','done','cancelled')),
  ordered_at  timestamptz not null default now()
);

create table results (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references orders(id),
  patient_id   uuid not null references patients(id),
  report       jsonb not null,   -- imaging: {technique, comparison, findings, impression}; culture: {organism, cfu, sensitivities:[{drug,result}]}
  abnormal     boolean not null default false,
  reported_by  text,
  reported_at  timestamptz not null default now(),
  seen_by      uuid references staff(id),
  seen_at      timestamptz
);

create table beds (
  id        uuid primary key default gen_random_uuid(),
  ward_id   uuid not null references services(id),
  label     text not null
);

create table admissions (
  id            uuid primary key default gen_random_uuid(),
  patient_id    uuid not null references patients(id),
  visit_id      uuid references visits(id),
  ward_id       uuid not null references services(id),
  bed_id        uuid references beds(id),
  admitted_by   uuid not null references staff(id),
  admitted_at   timestamptz not null default now(),
  reason        text not null,
  discharged_at timestamptz
);

-- ---------- Staffing (F5) ----------

create table shifts (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid references staff(id),          -- null once the original person is absent
  service_id  uuid not null references services(id),
  required_cadre text not null,
  required_qualification text,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'scheduled' check (status in ('scheduled','absent','offered','covered')),
  absent_reason text,
  covered_by  uuid references staff(id),
  approved_by uuid references staff(id)
);

create table availability (                       -- mostly for locums
  id        uuid primary key default gen_random_uuid(),
  staff_id  uuid not null references staff(id),
  starts_at timestamptz not null,
  ends_at   timestamptz not null
);

create table cover_offers (
  id         uuid primary key default gen_random_uuid(),
  shift_id   uuid not null references shifts(id),
  staff_id   uuid not null references staff(id),
  sent_at    timestamptz not null default now(),
  response   text check (response in ('accepted','declined')),
  responded_at timestamptz
);

-- Staff who can cover a shift: right cadre and qualification, valid licence,
-- not already working at that time, under weekly hours. Regulars first.
create or replace function cover_candidates(p_shift uuid)
returns table (staff_id uuid, full_name text, employment_type text, hours_this_week numeric)
language sql stable as $$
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
  order by (st.employment_type = 'regular') desc, hrs.h asc
$$;

-- ---------- Settings and audit (F6, F10) ----------

create table settings (
  key   text primary key,
  value jsonb not null
);

create table audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  staff_id   uuid references staff(id),
  action     text not null,          -- 'view','create','update','link_duplicate','approve_note','offer_cover'
  table_name text not null,
  record_id  uuid,
  detail     text
);

-- ---------- Row-level security (starter rules) ----------

create or replace function my_role() returns text language sql stable security definer as $$
  select r.name from staff s join roles r on r.id = s.role_id where s.user_id = auth.uid()
$$;

alter table patients            enable row level security;
alter table guardians           enable row level security;
alter table possible_duplicates enable row level security;
alter table appointments        enable row level security;
alter table booking_requests    enable row level security;
alter table visits              enable row level security;
alter table visit_notes         enable row level security;
alter table orders              enable row level security;
alter table results             enable row level security;
alter table admissions          enable row level security;
alter table shifts              enable row level security;
alter table cover_offers        enable row level security;
alter table staff               enable row level security;
alter table audit_log           enable row level security;

create policy patients_read  on patients for select using (my_role() is not null);
create policy patients_write on patients for all using (my_role() in ('front_desk','admin')) with check (my_role() in ('front_desk','admin'));
create policy guardians_all  on guardians for all using (my_role() in ('front_desk','admin','doctor','nurse','nurse_in_charge'));
create policy dup_front      on possible_duplicates for all using (my_role() in ('front_desk','admin'));
create policy appt_read      on appointments for select using (my_role() is not null);
create policy appt_write     on appointments for all using (my_role() in ('front_desk','doctor','admin'));
create policy req_front      on booking_requests for all using (my_role() in ('front_desk','admin'));
create policy clinical_visits on visits for all using (my_role() in ('doctor','nurse','nurse_in_charge'));
create policy clinical_notes  on visit_notes for all using (my_role() in ('doctor','nurse','nurse_in_charge'));
create policy clinical_orders on orders for all using (my_role() in ('doctor','nurse','nurse_in_charge'));
create policy clinical_results on results for all using (my_role() in ('doctor','nurse','nurse_in_charge'));
create policy clinical_adm    on admissions for all using (my_role() in ('doctor','nurse','nurse_in_charge'));
create policy shifts_read    on shifts for select using (my_role() is not null);
create policy shifts_write   on shifts for all using (my_role() in ('shift_manager','nurse_in_charge','admin'));
create policy offers_mgr     on cover_offers for all using (my_role() in ('shift_manager','nurse_in_charge','admin'));
create policy staff_read     on staff for select using (my_role() is not null);
create policy staff_admin    on staff for all using (my_role() = 'admin');
create policy audit_insert   on audit_log for insert with check (my_role() is not null);
create policy audit_read     on audit_log for select using (my_role() = 'admin');
