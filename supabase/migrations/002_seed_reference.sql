-- GNRSH HMIS: reference data (services, roles, beds, settings)
-- Fictional data only. Safe to run more than once: existing rows are updated, not duplicated.
-- Run after 001_init.sql.

-- ---------- Services ----------
-- Outpatient services feed the booking screens (F1, F2). The two wards hold beds (F7, F8).

insert into services (code, name_en, name_sw, kind) values
  ('GEN',      'General consultation', 'Ushauri wa jumla',  'outpatient'),
  ('PAED',     'Paediatrics',          'Watoto',            'outpatient'),
  ('MAT',      'Maternity',            'Uzazi',             'outpatient'),
  ('CAS',      'Casualty',             'Dharura',           'outpatient'),
  ('LAB',      'Laboratory',           'Maabara',           'lab'),
  ('IMG',      'Imaging',              'Picha za mwili',    'imaging'),
  ('PHARM',    'Pharmacy',             'Duka la dawa',      'pharmacy'),
  ('MED_WARD', 'Medical ward',         'Wodi ya matibabu',  'inpatient'),
  ('MAT_WARD', 'Maternity ward',       'Wodi ya uzazi',     'inpatient')
on conflict (code) do update
  set name_en = excluded.name_en, name_sw = excluded.name_sw, kind = excluded.kind;

-- ---------- Roles (wireframe 06) ----------
-- permissions keys match the wireframe columns:
--   patients     = contact details
--   visit_notes  = visit notes
--   appointments = appointments
--   roster       = shifts and cover
--   staff        = staff records
-- Values: none, view, view_own, edit, edit_own_patients, edit_own_ward.
-- nurse_in_charge lists its full set (nurse plus roster edit) so the app never has to merge roles;
-- inherits is kept for the roles grid label "Nurse + roster edit".

insert into roles (name, inherits, permissions) values
  ('front_desk',      '{}',
     '{"patients":"edit","visit_notes":"none","appointments":"edit","roster":"none","staff":"none"}'),
  ('doctor',          '{}',
     '{"patients":"view","visit_notes":"edit_own_patients","appointments":"view","roster":"view_own","staff":"none"}'),
  ('nurse',           '{}',
     '{"patients":"view","visit_notes":"edit_own_ward","appointments":"view","roster":"view_own","staff":"none"}'),
  ('nurse_in_charge', '{nurse}',
     '{"patients":"view","visit_notes":"edit_own_ward","appointments":"view","roster":"edit_own_ward","staff":"none"}'),
  ('shift_manager',   '{}',
     '{"patients":"none","visit_notes":"none","appointments":"view","roster":"edit","staff":"view"}'),
  ('admin',           '{}',
     '{"patients":"view","visit_notes":"none","appointments":"view","roster":"view","staff":"edit"}')
on conflict (name) do update
  set inherits = excluded.inherits, permissions = excluded.permissions;

-- ---------- Beds ----------
-- Medical ward has 8 beds (wireframe 08: "7 of 8 beds occupied"). Maternity ward has 10.
-- beds has no unique key, so only insert labels that are missing.

insert into beds (ward_id, label)
select s.id, 'Bed ' || n
from services s
cross join lateral generate_series(1, case s.code when 'MED_WARD' then 8 else 10 end) as n
where s.code in ('MED_WARD', 'MAT_WARD')
  and not exists (select 1 from beds b where b.ward_id = s.id and b.label = 'Bed ' || n);

-- ---------- Settings (wireframe 10) ----------

insert into settings (key, value) values
  ('default_language',          '{"default":"en","available":["en","sw"]}'),
  ('outpatient_hours',          '{"days":["Mon","Tue","Wed","Thu","Fri","Sat"],"open":"08:00","close":"18:00"}'),
  ('appointment_minutes',       '30'),
  ('weekly_hours_limit',        '45'),
  ('ai_drafts_enabled',         'true'),
  ('sms_confirmations',         'true'),
  ('recording_without_asking',  'false'),
  ('duplicate_score_threshold', '0.6')
on conflict (key) do update set value = excluded.value;
