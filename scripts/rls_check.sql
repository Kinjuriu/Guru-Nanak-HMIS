-- GNRSH HMIS: row-level security check (README section 2, wireframe 06)
--
-- Signs in as one fictional staff member per role, plus anon (not signed in), and
-- tries to read and to edit every table. Each result is compared with the rules in
-- wireframe 06. Extra probes then check the "own shifts", "own ward" and audit log
-- rules that the grid cannot show.
--
-- Everything runs inside one transaction that is rolled back at the end, so the test
-- logins, the fixture rows and every probe write are thrown away.
--
-- Run (prints the report as notices):
--   scripts/.venv/bin/python -c "import sys, collections; sys.path.insert(0, 'scripts'); from db import connect, ROOT; c = connect(); c.autocommit = True; c.notices = collections.deque(); c.cursor().execute((ROOT / 'scripts/rls_check.sql').read_text()); print(''.join(n.removeprefix('NOTICE:  ') for n in c.notices))"
-- or with psql: psql "$SUPABASE_DB_URL" -f scripts/rls_check.sql
--
-- Grid codes: R = can read rows, W = can edit rows, - = nothing.
-- A cell ending in ! does not match wireframe 06.

begin;

-- ---------- Test logins ----------
-- One staff member per role, preferring the demo cast from the wireframes.

create temp table rls_who (role text primary key, staff_id uuid, user_id uuid not null default gen_random_uuid());

insert into rls_who (role, staff_id)
select r.name,
       (select s.id from staff s
        where s.role_id = r.id
        order by s.full_name in ('Wanjiru Kamau', 'Dr Daniel Otieno', 'Sr. Faith Chebet',
                                 'Sr. Agnes Mutiso', 'Sr. Harjit Kaur', 'Paramjit Singh') desc,
                 s.full_name
        limit 1)
from roles r;

insert into auth.users (id, email)
select user_id, role || '@rls-check.invalid' from rls_who;

update staff s set user_id = w.user_id from rls_who w where s.id = w.staff_id;

-- ---------- Fixtures ----------
-- cover_offers is empty in the seed, so add one offer per ward to have something to read.

create temp table rls_fix (name text primary key, id uuid);

insert into rls_fix values
  ('med_ward',    (select id from services where code = 'MED_WARD')),
  ('med_shift',   (select sh.id from shifts sh join services sv on sv.id = sh.service_id
                   where sv.code = 'MED_WARD' order by sh.starts_at limit 1)),
  ('mat_absent',  (select sh.id from shifts sh join services sv on sv.id = sh.service_id
                   where sv.code = 'MAT_WARD' and sh.status = 'absent' order by sh.starts_at limit 1)),
  ('other_staff', (select id from staff where id not in (select staff_id from rls_who) order by full_name limit 1)),
  ('gen',         (select id from services where code = 'GEN')),
  ('any_patient', (select id from patients order by hospital_number limit 1));

insert into cover_offers (shift_id, staff_id)
select f.id, (select staff_id from rls_who where role = 'nurse')
from rls_fix f where f.name in ('med_shift', 'mat_absent');

-- approve_note (006): a visit whose patient is not admitted, a draft and an approved
-- note on it, a free Medical ward bed, and a second bed someone else is in.
insert into rls_fix values
  ('note_visit', (select v.id from visits v
                  where not exists (select 1 from admissions a where a.patient_id = v.patient_id and a.discharged_at is null)
                  order by v.started_at desc limit 1));
with n as (insert into visit_notes (visit_id, source, draft, status)
           select id, 'typed', '{}'::jsonb, 'draft' from rls_fix where name = 'note_visit' returning id)
insert into rls_fix select 'draft_note', id from n;
with n as (insert into visit_notes (visit_id, source, final, status)
           select id, 'typed', '{}'::jsonb, 'approved' from rls_fix where name = 'note_visit' returning id)
insert into rls_fix select 'approved_note', id from n;
insert into rls_fix
select case row_number() over (order by b.label) when 1 then 'free_bed' else 'taken_bed' end, b.id
from beds b join services s on s.id = b.ward_id
where s.code = 'MED_WARD' and not exists (select 1 from admissions a where a.bed_id = b.id and a.discharged_at is null)
order by b.label limit 2;
insert into admissions (patient_id, ward_id, bed_id, admitted_by, reason)
select p.id, (select id from rls_fix where name = 'med_ward'), (select id from rls_fix where name = 'taken_bed'),
       (select id from rls_fix where name = 'other_staff'), 'rls_check fixture'
from patients p
where p.id <> (select patient_id from visits where id = (select id from rls_fix where name = 'note_visit'))
  and not exists (select 1 from admissions a where a.patient_id = p.id and a.discharged_at is null)
limit 1;

-- ---------- Expected access (wireframe 06) ----------
-- Role order: front_desk, doctor, nurse, nurse_in_charge, shift_manager, admin, anon.
-- "Contact details" covers patients, guardians and possible_duplicates.
-- Doctors and nurses read only their own shifts; the nurse in charge reads and edits
-- shifts and cover on her own ward. Other staff see only their own staff row.
-- audit_log: everyone signed in may add a row as themselves (W); only admin reads it.
-- appointments: doctors may update status and checked_in_at on their own (004), so W.

create temp table rls_expect (tbl text primary key, write_sql text not null, codes text[] not null);

insert into rls_expect values
  ('patients',            'update patients set id = id',            '{RW,R,R,R,-,R,-}'),
  ('guardians',           'update guardians set id = id',           '{RW,R,R,R,-,R,-}'),
  ('possible_duplicates', 'update possible_duplicates set id = id', '{RW,R,R,R,-,RW,-}'),
  ('appointments',        'update appointments set id = id',        '{RW,RW,R,R,R,R,-}'),
  ('booking_requests',    'update booking_requests set id = id',    '{RW,-,-,-,-,R,-}'),
  ('visits',              'update visits set id = id',              '{-,RW,RW,RW,-,-,-}'),
  ('visit_notes',         'update visit_notes set id = id',         '{-,RW,RW,RW,-,-,-}'),
  ('orders',              'update orders set id = id',              '{-,RW,RW,RW,-,-,-}'),
  ('results',             'update results set id = id',             '{-,RW,RW,RW,-,-,-}'),
  ('admissions',          'update admissions set id = id',          '{-,RW,RW,RW,-,-,-}'),
  ('shifts',              'update shifts set id = id',              '{-,R,R,RW,RW,R,-}'),
  ('cover_offers',        'update cover_offers set id = id',        '{-,-,-,RW,RW,R,-}'),
  ('availability',        'update availability set id = id',        '{-,-,-,R,RW,R,-}'),
  ('staff',               'update staff set id = id',               '{R,R,R,R,R,RW,-}'),
  ('audit_log',           'insert into audit_log (staff_id, action, table_name, detail) values ({me}, ''view'', ''rls_check'', ''probe'')',
                                                                    '{W,W,W,W,W,RW,-}'),
  ('settings',            'update settings set key = key',          '{R,R,R,R,R,RW,-}'),
  ('roles',               'update roles set id = id',               '{R,R,R,R,R,RW,-}'),
  ('services',            'update services set id = id',            '{R,R,R,R,R,RW,-}'),
  ('beds',                'update beds set id = id',                '{R,R,R,R,R,RW,-}');

-- ---------- Probes ----------

create temp table rls_probe (
  id     serial primary key,
  role   text not null,
  tbl    text not null,
  action text not null check (action in ('read', 'write')),
  label  text,              -- set for the extra probes only
  sql    text not null,
  expect text not null check (expect in ('allowed', 'blocked')),
  got    text,
  detail text
);

create temp table rls_roles as
select * from unnest(array['front_desk', 'doctor', 'nurse', 'nurse_in_charge',
                           'shift_manager', 'admin', 'anon']) with ordinality as r(role, ord);

insert into rls_probe (role, tbl, action, sql, expect)
select r.role, e.tbl, a.action,
       case a.action when 'read' then format('select count(*) from %I', e.tbl) else e.write_sql end,
       case when position(a.code in e.codes[r.ord]) > 0 then 'allowed' else 'blocked' end
from rls_expect e
cross join rls_roles r
cross join (values ('read', 'R'), ('write', 'W')) as a(action, code)
order by e.tbl, r.ord, a.action;

insert into rls_probe (role, tbl, action, label, sql, expect) values
  ('shift_manager',   'patients',         'read',  'read patient contact details',
     'select count(phone) from patients', 'blocked'),
  ('front_desk',      'visit_notes',      'read',  'read visit notes',
     'select count(*) from visit_notes', 'blocked'),
  ('doctor',          'shifts',           'read',  'read other staff''s shifts',
     'select count(*) from shifts where staff_id is distinct from {me} and covered_by is distinct from {me}', 'blocked'),
  ('nurse',           'shifts',           'read',  'read other staff''s shifts',
     'select count(*) from shifts where staff_id is distinct from {me} and covered_by is distinct from {me}', 'blocked'),
  ('nurse_in_charge', 'shifts',           'write', 'edit a shift on another ward',
     'update shifts set id = id where service_id <> {med_ward}', 'blocked'),
  ('nurse_in_charge', 'cover_offers',     'read',  'read cover offers on another ward',
     'select count(*) from cover_offers where shift_id <> {med_shift}', 'blocked'),
  ('front_desk',      'staff',            'read',  'read other staff records',
     'select count(*) from staff where id <> {me}', 'blocked'),
  ('doctor',          'staff',            'read',  'read other staff records',
     'select count(*) from staff where id <> {me}', 'blocked'),
  ('front_desk',      'staff_directory',  'read',  'read staff names for booking',
     'select count(*) from staff_directory', 'allowed'),
  ('front_desk',      'staff_directory',  'write', 'edit staff through the directory',
     'update staff_directory set full_name = full_name', 'blocked'),
  ('anon',            'staff_directory',  'read',  'read staff names when not signed in',
     'select count(*) from staff_directory', 'blocked'),
  ('doctor',          'appointments',     'write', 'update status on own appointment',
     'update appointments set status = ''checked_in'', checked_in_at = now() where staff_id = {me} and status = ''confirmed''', 'allowed'),
  ('doctor',          'appointments',     'write', 'move the time of own appointment',
     'update appointments set starts_at = starts_at + interval ''30 minutes'', ends_at = ends_at + interval ''30 minutes'' where staff_id = {me}', 'blocked'),
  ('doctor',          'appointments',     'write', 'update status on another doctor''s appointment',
     'update appointments set status = ''done'' where staff_id is distinct from {me}', 'blocked'),
  ('doctor',          'audit_log',        'write', 'add an audit row as someone else',
     'insert into audit_log (staff_id, action, table_name, detail) values ({other_staff}, ''view'', ''rls_check'', ''forged'')', 'blocked'),
  ('front_desk',      'cover_candidates', 'read',  'list cover candidates',
     'select count(*) from cover_candidates({mat_absent})', 'blocked'),
  ('shift_manager',   'cover_candidates', 'read',  'list cover for the maternity night shift',
     'select count(*) from cover_candidates({mat_absent})', 'allowed'),
  ('nurse_in_charge', 'cover_candidates', 'read',  'list cover on own ward',
     'select count(*) from cover_candidates({med_shift})', 'allowed'),
  ('nurse_in_charge', 'cover_candidates', 'read',  'list cover on another ward',
     'select count(*) from cover_candidates({mat_absent})', 'blocked'),
  -- Front desk booking (005): bookable_doctors() lists doctors' GEN shifts for
  -- front desk and admin only. Week of the demo day, 30 Nov 2026.
  ('front_desk',      'bookable_doctors', 'read',  'list doctors to book in GEN',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'')', 'allowed'),
  ('front_desk',      'bookable_doctors', 'read',  'list non-doctors through booking',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'') b join staff_directory d on d.id = b.staff_id where d.cadre not in (''doctor'', ''clinical_officer'')', 'blocked'),
  ('admin',           'bookable_doctors', 'read',  'list doctors to book in GEN',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'')', 'allowed'),
  ('doctor',          'bookable_doctors', 'read',  'list doctors to book in GEN',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'')', 'blocked'),
  ('shift_manager',   'bookable_doctors', 'read',  'list doctors to book in GEN',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'')', 'blocked'),
  ('anon',            'bookable_doctors', 'read',  'list doctors when not signed in',
     'select count(*) from bookable_doctors({gen}, ''2026-11-30 00:00+03'')', 'blocked'),
  ('front_desk',      'appointments',     'write', 'book a doctor from bookable_doctors',
     'insert into appointments (patient_id, service_id, staff_id, starts_at, ends_at, channel) select {any_patient}, {gen}, b.staff_id, b.starts_at, b.starts_at + interval ''15 minutes'', ''phone'' from bookable_doctors({gen}, ''2026-11-30 00:00+03'') b limit 1', 'allowed'),
  ('doctor',          'appointments',     'write', 'book an appointment',
     'insert into appointments (patient_id, service_id, staff_id, starts_at, ends_at, channel) values ({any_patient}, {gen}, {me}, ''2026-11-30 10:00+03'', ''2026-11-30 10:15+03'', ''phone'')', 'blocked'),
  -- Approve a note (006). Refusals inside approve_note() count as blocked.
  ('doctor',          'approve_note',     'read',  'approve a draft with a CT order and a free bed',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'', ''[{"kind": "imaging", "detail": "CT head"}]'', jsonb_build_object(''ward_id'', {med_ward}, ''bed_id'', {free_bed}, ''reason'', ''probe''))) x', 'allowed'),
  ('nurse',           'approve_note',     'read',  'approve a draft',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'')) x', 'allowed'),
  ('doctor',          'approve_note',     'read',  'type and approve a note with no draft',
     'select count(*) from (select approve_note({note_visit}, null, ''{"assessment": "probe"}'')) x', 'allowed'),
  ('doctor',          'approve_note',     'read',  'approve a note that is already approved',
     'select count(*) from (select approve_note({note_visit}, {approved_note}, ''{"assessment": "probe"}'')) x', 'blocked'),
  ('doctor',          'approve_note',     'read',  'admit to a bed someone is in',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'', ''[]'', jsonb_build_object(''ward_id'', {med_ward}, ''bed_id'', {taken_bed}, ''reason'', ''probe''))) x', 'blocked'),
  ('doctor',          'approve_note',     'read',  'order an admission without a bed',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'', ''[{"kind": "admission", "detail": "Medical ward"}]'')) x', 'blocked'),
  ('front_desk',      'approve_note',     'read',  'approve a draft',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'')) x', 'blocked'),
  ('shift_manager',   'approve_note',     'read',  'approve a draft',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'')) x', 'blocked'),
  ('anon',            'approve_note',     'read',  'approve a draft when not signed in',
     'select count(*) from (select approve_note({note_visit}, {draft_note}, ''{"assessment": "probe"}'')) x', 'blocked');

-- ---------- Run ----------
-- Each probe runs in its own subtransaction as the test login. The block always ends
-- in an exception, which rolls back the probe's write and resets the role.

do $$
declare
  p     record;
  w     record;
  f     record;
  n     bigint;
  v_sql text;
  v_got text;
  v_detail text;
begin
  for p in select * from rls_probe order by id loop
    select * into w from rls_who where role = p.role;
    v_sql := replace(p.sql, '{me}', quote_nullable(w.staff_id::text));
    for f in select * from rls_fix loop
      v_sql := replace(v_sql, '{' || f.name || '}', quote_nullable(f.id::text));
    end loop;
    v_detail := null;

    begin
      if p.role = 'anon' then
        perform set_config('request.jwt.claims', '', true);
        set local role anon;
      else
        perform set_config('request.jwt.claims',
          json_build_object('sub', w.user_id, 'role', 'authenticated')::text, true);
        set local role authenticated;
      end if;

      if p.action = 'read' then
        execute v_sql into n;
      else
        execute v_sql;
        get diagnostics n = row_count;
      end if;
      raise exception using errcode = 'RLSOK', message = n::text;
    exception
      when sqlstate 'RLSOK' then
        v_got := case when sqlerrm::bigint > 0 then 'allowed' else 'blocked' end;
        v_detail := sqlerrm || ' rows';
      when insufficient_privilege then
        v_got := 'blocked';
        v_detail := sqlerrm;
      when raise_exception then  -- a refusal raised by approve_note() (006)
        v_got := 'blocked';
        v_detail := sqlerrm;
      when others then
        v_got := 'error';
        v_detail := sqlerrm;
    end;

    update rls_probe set got = v_got, detail = v_detail where id = p.id;
  end loop;
end $$;

-- ---------- Report ----------

do $$
declare
  r      record;
  v_line text;
  v_ok   int;
  v_all  int;
begin
  raise notice '%', rpad('table', 21) || 'front_desk doctor  nurse   in_charge shift_mgr admin   anon';
  for r in
    select e.tbl,
           string_agg(rpad(
             (case when rd.got = 'allowed' then 'R' else '' end) ||
             (case when wr.got = 'allowed' then 'W' else '' end) ||
             (case when rd.got <> 'allowed' and wr.got <> 'allowed' then '-' else '' end) ||
             (case when rd.got <> rd.expect or wr.got <> wr.expect then '!' else '' end),
             case ro.role when 'front_desk' then 11 when 'nurse_in_charge' then 10
                          when 'shift_manager' then 10 else 8 end), '' order by ro.ord) as cells
    from rls_expect e
    cross join rls_roles ro
    join rls_probe rd on rd.label is null and rd.tbl = e.tbl and rd.role = ro.role and rd.action = 'read'
    join rls_probe wr on wr.label is null and wr.tbl = e.tbl and wr.role = ro.role and wr.action = 'write'
    group by e.tbl
    order by min(rd.id)
  loop
    raise notice '%', rpad(r.tbl, 21) || r.cells;
  end loop;

  raise notice ' ';
  raise notice 'Extra probes';
  for r in select * from rls_probe where label is not null order by id loop
    raise notice '  % %: % (expect %, got %)',
      case when r.got = r.expect then 'PASS' else 'FAIL' end, r.role, r.label, r.expect, r.got;
  end loop;

  raise notice ' ';
  raise notice 'Mismatches';
  for r in select * from rls_probe where got <> expect order by id loop
    raise notice '  % %: expect %, got % (%)', r.role, coalesce(r.label, r.action || ' ' || r.tbl),
      r.expect, r.got, r.detail;
  end loop;

  select count(*) filter (where got = expect), count(*) into v_ok, v_all from rls_probe;
  raise notice ' ';
  raise notice '% of % probes match wireframe 06', v_ok, v_all;
end $$;

rollback;
