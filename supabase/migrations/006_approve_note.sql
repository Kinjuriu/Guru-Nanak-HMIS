-- GNRSH HMIS: approve a visit note in one step (F4)
-- Run after 005_front_desk_booking.sql. Safe to run more than once.
-- No new tables or columns.
--
-- approve_note() saves the clinician's final note, the orders they ticked, the
-- admission and the audit rows in one transaction, so a failure leaves nothing half
-- saved. It runs as the caller (security invoker): row-level security on visit_notes,
-- orders, admissions and audit_log still decides who may do this, which today is
-- doctor, nurse and nurse in charge.
--
-- Refusals raise SQLSTATE P0001 with one of these messages, for the app to show:
--   note_not_draft    the note does not exist, belongs to another visit, is already
--                     approved, or the caller cannot edit it
--   bad_input         final is not an object, or an order or the admission is malformed
--   bed_taken         the bed is not on that ward, or someone is already in it
--   already_admitted  the patient already has an open admission
--
-- p_note_id null means the clinician typed the note (no draft): a typed note is
-- created already approved.
-- p_orders:    [{"kind": "lab" | "imaging" | "prescription" | "follow_up", "detail": "..."}]
-- p_admission: {"ward_id": uuid, "bed_id": uuid, "reason": "..."} or null

create or replace function approve_note(
  p_visit_id  uuid,
  p_note_id   uuid,
  p_final     jsonb,
  p_orders    jsonb default '[]'::jsonb,
  p_admission jsonb default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_me       uuid := my_staff_id();
  v_patient  uuid;
  v_note     uuid;
  v_order    jsonb;
  v_order_id uuid;
  v_ward     uuid;
  v_bed      uuid;
  v_place    text;
  v_adm_id   uuid;
begin
  if v_me is null then
    raise exception 'note_not_draft';
  end if;
  if jsonb_typeof(p_final) is distinct from 'object'
     or jsonb_typeof(coalesce(p_orders, '[]'::jsonb)) <> 'array'
     or (p_admission is not null and jsonb_typeof(p_admission) <> 'object') then
    raise exception 'bad_input';
  end if;

  select patient_id into v_patient from visits where id = p_visit_id;
  if v_patient is null then
    raise exception 'note_not_draft';
  end if;

  -- The final note. Only a draft can be approved, and only once.
  if p_note_id is null then
    insert into visit_notes (visit_id, source, final, status, approved_by, approved_at)
    values (p_visit_id, 'typed', p_final, 'approved', v_me, now())
    returning id into v_note;
  else
    update visit_notes
       set final = p_final, status = 'approved', approved_by = v_me, approved_at = now()
     where id = p_note_id and visit_id = p_visit_id and status = 'draft'
    returning id into v_note;
    if v_note is null then
      raise exception 'note_not_draft';
    end if;
  end if;
  insert into audit_log (staff_id, action, table_name, record_id, detail)
  values (v_me, 'approve_note', 'visit_notes', v_note, null);

  -- Orders the clinician ticked. Admission is handled below, with its bed.
  for v_order in select * from jsonb_array_elements(coalesce(p_orders, '[]'::jsonb)) loop
    if coalesce(v_order->>'kind', '') not in ('lab', 'imaging', 'prescription', 'follow_up')
       or coalesce(btrim(v_order->>'detail'), '') = '' then
      raise exception 'bad_input';
    end if;
    insert into orders (visit_id, kind, detail)
    values (p_visit_id, v_order->>'kind', btrim(v_order->>'detail'))
    returning id into v_order_id;
    insert into audit_log (staff_id, action, table_name, record_id, detail)
    values (v_me, 'create', 'orders', v_order_id, v_order->>'kind');
  end loop;

  if p_admission is not null then
    begin
      v_ward := (p_admission->>'ward_id')::uuid;
      v_bed  := (p_admission->>'bed_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'bad_input';
    end;
    if v_ward is null or v_bed is null or coalesce(btrim(p_admission->>'reason'), '') = '' then
      raise exception 'bad_input';
    end if;

    -- One admission per bed and per patient. The lock stops two clinicians taking the
    -- same bed at the same moment.
    perform pg_advisory_xact_lock(hashtext('bed:' || v_bed::text));
    select sv.name_en || ', ' || b.label into v_place
      from beds b join services sv on sv.id = b.ward_id
     where b.id = v_bed and b.ward_id = v_ward;
    if v_place is null
       or exists (select 1 from admissions where bed_id = v_bed and discharged_at is null) then
      raise exception 'bed_taken';
    end if;
    if exists (select 1 from admissions where patient_id = v_patient and discharged_at is null) then
      raise exception 'already_admitted';
    end if;

    insert into orders (visit_id, kind, detail, status)
    values (p_visit_id, 'admission', v_place, 'done')
    returning id into v_order_id;
    insert into audit_log (staff_id, action, table_name, record_id, detail)
    values (v_me, 'create', 'orders', v_order_id, 'admission');

    insert into admissions (patient_id, visit_id, ward_id, bed_id, admitted_by, reason)
    values (v_patient, p_visit_id, v_ward, v_bed, v_me, btrim(p_admission->>'reason'))
    returning id into v_adm_id;
    insert into audit_log (staff_id, action, table_name, record_id, detail)
    values (v_me, 'create', 'admissions', v_adm_id, v_place);
  end if;

  return v_note;
end
$$;

revoke all on function approve_note(uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function approve_note(uuid, uuid, jsonb, jsonb, jsonb) to authenticated;
