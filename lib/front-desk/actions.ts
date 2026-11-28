"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireRole, type StaffProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { demoNow } from "@/lib/demo-clock";
import { BookingUnavailable, loadAvailability } from "./availability";
import { candidatesFor, canonicalPair, findPairRow } from "./duplicates";
import { ageYears, nairobiDay } from "./format";
import { isUuid } from "./ids";
import { nameSimilarity, splitChildName } from "./names";
import { normalizePhone } from "./phone";
import { getSetting } from "./queries";
import { fullName, PATIENT_COLUMNS, type PatientRow } from "./types";

export type FormState = { error: string } | undefined;

export interface ChildMatch {
  id: string;
  name: string;
  hospitalNumber: string;
  dateOfBirth: string;
}

export interface RegisterValues {
  childName: string;
  dateOfBirth: string;
  sex: string;
  g1Name: string;
  g1Relationship: string;
  g1Phone: string;
  g1PatientId: string;
  g2Name: string;
  g2Relationship: string;
  g2Phone: string;
}

export type RegisterState =
  | { error: string; values: RegisterValues; matches?: ChildMatch[] }
  | undefined;

async function actor(): Promise<{ profile: StaffProfile; supabase: SupabaseClient }> {
  const profile = await requireRole(["front_desk"]);
  return { profile, supabase: await createClient() };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function audit(
  supabase: SupabaseClient,
  staffId: string,
  action: string,
  table: string,
  recordId: string,
  detail: string
): Promise<boolean> {
  const { error } = await supabase
    .from("audit_log")
    .insert({ staff_id: staffId, action, table_name: table, record_id: recordId, detail });
  return !error;
}

function frontDeskUrl(params: Record<string, string>): string {
  return `/front-desk?${new URLSearchParams(params).toString()}`;
}

function contextParams(formData: FormData, patientId: string): Record<string, string> {
  const phone = normalizePhone(text(formData, "phone"));
  return phone ? { phone, patient: patientId } : { patient: patientId };
}

async function appointmentMinutes(supabase: SupabaseClient): Promise<number> {
  const value = Number(await getSetting<number>(supabase, "appointment_minutes", 30));
  return Number.isFinite(value) && value > 0 ? value : 30;
}

async function hasConflict(
  supabase: SupabaseClient,
  staffId: string,
  start: Date,
  end: Date
): Promise<boolean> {
  const { data, error } = await supabase
    .from("appointments")
    .select("id")
    .eq("staff_id", staffId)
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString())
    .not("status", "in", "(cancelled,no_show)")
    .limit(1);
  if (error) throw new Error("Could not check for conflicts");
  return (data ?? []).length > 0;
}

async function outpatientService(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("services").select("id").eq("id", id).eq("kind", "outpatient").maybeSingle();
  if (error) throw new Error("Could not load the service");
  return Boolean(data);
}

async function patientExists(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("patients").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the patient");
  return Boolean(data);
}

function unexpected(error: unknown): FormState {
  if (error instanceof BookingUnavailable) return { error: "bookingUnavailable" };
  console.error("Front desk action failed:", error instanceof Error ? error.message : "unknown error");
  return { error: "unexpected" };
}

export async function bookAppointment(_previous: FormState, formData: FormData): Promise<FormState> {
  const { profile, supabase } = await actor();
  const patientId = text(formData, "patient");
  const serviceId = text(formData, "service");
  const [doctorId, startIso] = text(formData, "slot").split("|");
  const start = new Date(startIso ?? "");
  if (!isUuid(patientId) || !isUuid(serviceId)) return { error: "invalid" };
  if (!doctorId && !startIso) return { error: "selectSlot" };
  if (!isUuid(doctorId) || Number.isNaN(start.getTime())) return { error: "invalid" };

  let appointmentId: string;
  try {
    if (!(await outpatientService(supabase, serviceId)) || !(await patientExists(supabase, patientId))) {
      return { error: "invalid" };
    }
    const minutes = await appointmentMinutes(supabase);
    const end = new Date(start.getTime() + minutes * 60_000);
    const free = await loadAvailability(supabase, serviceId, demoNow(), minutes, Infinity);
    const stillFree = (free.slots.get(doctorId) ?? []).some((s) => s.startsAt.getTime() === start.getTime());
    if (!stillFree || (await hasConflict(supabase, doctorId, start, end))) return { error: "slotTaken" };

    const { data, error } = await supabase
      .from("appointments")
      .insert({
        patient_id: patientId,
        service_id: serviceId,
        staff_id: doctorId,
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        status: "confirmed",
        channel: "phone",
        priority: "normal",
      })
      .select("id")
      .single();
    if (error || !data) throw new Error("Could not create the appointment");
    appointmentId = data.id as string;
    if (!(await audit(supabase, profile.staffId, "create", "appointments", appointmentId, "booked by front desk; sms simulated"))) {
      throw new Error("Could not write the audit entry");
    }
  } catch (error) {
    return unexpected(error);
  }
  redirect(frontDeskUrl({ ...contextParams(formData, patientId), booked: appointmentId }));
}

export async function checkInWalkIn(_previous: FormState, formData: FormData): Promise<FormState> {
  const { profile, supabase } = await actor();
  const patientId = text(formData, "patient");
  const serviceId = text(formData, "service");
  const doctorId = text(formData, "doctor");
  if (!isUuid(patientId) || !isUuid(serviceId) || (doctorId && !isUuid(doctorId))) return { error: "invalid" };

  let appointmentId: string;
  try {
    if (!(await outpatientService(supabase, serviceId)) || !(await patientExists(supabase, patientId))) {
      return { error: "invalid" };
    }
    if (doctorId) {
      const bookable = await loadAvailability(supabase, serviceId, demoNow(), await appointmentMinutes(supabase), 1);
      if (!bookable.doctors.some((d) => d.id === doctorId)) return { error: "invalid" };
    }
    const now = demoNow();
    const minutes = await appointmentMinutes(supabase);
    const { data, error } = await supabase
      .from("appointments")
      .insert({
        patient_id: patientId,
        service_id: serviceId,
        staff_id: doctorId || null,
        starts_at: now.toISOString(),
        ends_at: new Date(now.getTime() + minutes * 60_000).toISOString(),
        status: "checked_in",
        channel: "walk_in",
        priority: "normal",
        checked_in_at: now.toISOString(),
      })
      .select("id")
      .single();
    if (error || !data) throw new Error("Could not create the check-in");
    appointmentId = data.id as string;
    if (!(await audit(supabase, profile.staffId, "create", "appointments", appointmentId, "walk-in check-in"))) {
      throw new Error("Could not write the audit entry");
    }
  } catch (error) {
    return unexpected(error);
  }
  redirect(frontDeskUrl({ ...contextParams(formData, patientId), checkedIn: appointmentId }));
}

const DECISIONS = ["same_person", "different_people", "escalated"] as const;
type Decision = (typeof DECISIONS)[number];

export async function decideDuplicate(_previous: FormState, formData: FormData): Promise<FormState> {
  const { profile, supabase } = await actor();
  const patientId = text(formData, "patient");
  const otherId = text(formData, "other");
  const decision = text(formData, "decision");
  const note = text(formData, "note");
  if (!isUuid(patientId) || !isUuid(otherId) || patientId === otherId) return { error: "invalid" };
  if (!(DECISIONS as readonly string[]).includes(decision)) return { error: "invalid" };
  if (note.length < 1 || note.length > 500) return { error: "noteRequired" };

  try {
    const existing = await findPairRow(supabase, patientId, otherId);
    if (existing && (existing.status === "same_person" || existing.status === "different_people")) {
      return { error: "alreadyDecided" };
    }
    const threshold = Number(await getSetting<number>(supabase, "duplicate_score_threshold", 0.6));
    const candidate = (await candidatesFor(supabase, patientId, threshold)).find((c) => c.other_id === otherId);
    if (!candidate && !existing) return { error: "notCandidate" };

    const decided = {
      status: decision as Decision,
      decided_by: profile.staffId,
      decided_at: new Date().toISOString(),
      decision_note: note,
    };
    let rowId: string;
    if (existing) {
      const { error } = await supabase.from("possible_duplicates").update(decided).eq("id", existing.id);
      if (error) throw new Error("Could not save the decision");
      rowId = existing.id;
    } else {
      const [a, b] = canonicalPair(patientId, otherId);
      const { data, error } = await supabase
        .from("possible_duplicates")
        .insert({
          patient_a: a,
          patient_b: b,
          score: Number(candidate!.score),
          reason: candidate!.reason,
          ...decided,
        })
        .select("id")
        .single();
      if (error || !data) throw new Error("Could not save the decision");
      rowId = data.id as string;
    }
    const action = decision === "same_person" ? "link_duplicate" : "update";
    if (!(await audit(supabase, profile.staffId, action, "possible_duplicates", rowId, `${decision}; confirmed: ${note}`))) {
      throw new Error("Could not write the audit entry");
    }
  } catch (error) {
    return unexpected(error);
  }
  redirect(`/front-desk/duplicates?${new URLSearchParams({ patient: patientId, other: otherId }).toString()}`);
}

function readValues(formData: FormData): RegisterValues {
  return {
    childName: text(formData, "childName"),
    dateOfBirth: text(formData, "dateOfBirth"),
    sex: text(formData, "sex"),
    g1Name: text(formData, "g1Name"),
    g1Relationship: text(formData, "g1Relationship"),
    g1Phone: text(formData, "g1Phone"),
    g1PatientId: text(formData, "g1PatientId"),
    g2Name: text(formData, "g2Name"),
    g2Relationship: text(formData, "g2Relationship"),
    g2Phone: text(formData, "g2Phone"),
  };
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function nextHospitalNumber(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase
    .from("patients")
    .select("hospital_number")
    .like("hospital_number", "GN-%")
    .order("hospital_number", { ascending: false })
    .limit(1);
  if (error) throw new Error("Could not read hospital numbers");
  const match = /^GN-(\d{6})$/.exec(data?.[0]?.hospital_number ?? "");
  return `GN-${String((match ? Number(match[1]) : 0) + 1).padStart(6, "0")}`;
}

export async function registerChild(_previous: RegisterState, formData: FormData): Promise<RegisterState> {
  const { profile, supabase } = await actor();
  const values = readValues(formData);
  const fail = (error: string, matches?: ChildMatch[]): RegisterState => ({ error, values, matches });
  const now = demoNow();

  const name = splitChildName(values.childName);
  if (!name || values.childName.length > 200 || name.first.length > 100 || name.last.length > 100) {
    return fail("nameInvalid");
  }
  if (!validDate(values.dateOfBirth) || values.dateOfBirth > nairobiDay(now)) return fail("dobInvalid");
  if (ageYears(values.dateOfBirth, now) >= 18) return fail("dobAdult");
  if (values.sex !== "F" && values.sex !== "M") return fail("sexRequired");

  const g1Phone = normalizePhone(values.g1Phone);
  if (!values.g1Name || values.g1Name.length > 100 || !values.g1Relationship || values.g1Relationship.length > 40 || !g1Phone) {
    return fail("guardianInvalid");
  }
  const g2Any = Boolean(values.g2Name || values.g2Relationship || values.g2Phone);
  const g2Phone = normalizePhone(values.g2Phone);
  if (g2Any) {
    if (!values.g2Name || !values.g2Relationship || !values.g2Phone) return fail("guardian2Partial");
    if (values.g2Name.length > 100 || values.g2Relationship.length > 40 || !g2Phone) return fail("guardian2Invalid");
  }

  const override = text(formData, "override") === "1";
  const overrideNote = text(formData, "overrideNote");
  let target: string;

  try {
    const phones = [g1Phone, ...(g2Any && g2Phone ? [g2Phone] : [])];
    const { data: linked, error: linkedError } = await supabase.from("guardians").select("child_id").in("phone", phones);
    if (linkedError) throw new Error("Could not check existing children");
    const siblingIds = [...new Set((linked ?? []).map((g) => g.child_id as string))];
    let matches: (ChildMatch & { similarity: number })[] = [];
    if (siblingIds.length > 0) {
      const { data: siblings, error } = await supabase
        .from("patients")
        .select(PATIENT_COLUMNS)
        .in("id", siblingIds)
        .eq("date_of_birth", values.dateOfBirth);
      if (error) throw new Error("Could not check existing children");
      matches = ((siblings ?? []) as PatientRow[])
        .map((p) => ({
          id: p.id,
          name: fullName(p),
          hospitalNumber: p.hospital_number,
          dateOfBirth: p.date_of_birth,
          similarity: nameSimilarity(values.childName, fullName(p)),
        }))
        .filter((m) => m.similarity >= 0.6);
    }
    const shown: ChildMatch[] = matches.map((m) => ({
      id: m.id,
      name: m.name,
      hospitalNumber: m.hospitalNumber,
      dateOfBirth: m.dateOfBirth,
    }));
    if (matches.length > 0 && !override) return fail("duplicateFound", shown);
    if (matches.length > 0 && (overrideNote.length < 1 || overrideNote.length > 500)) {
      return fail("noteRequired", shown);
    }

    let g1Linked: PatientRow | null = null;
    if (isUuid(values.g1PatientId)) {
      const { data, error } = await supabase
        .from("patients")
        .select(PATIENT_COLUMNS)
        .eq("id", values.g1PatientId)
        .eq("phone", g1Phone)
        .maybeSingle();
      if (error) throw new Error("Could not verify the guardian");
      g1Linked = (data as PatientRow | null) ?? null;
    }
    const language = g1Linked?.preferred_language ?? ((await getLocale()) === "sw" ? "sw" : "en");

    let child: { id: string } | null = null;
    for (let attempt = 0; attempt < 3 && !child; attempt++) {
      const { data, error } = await supabase
        .from("patients")
        .insert({
          hospital_number: await nextHospitalNumber(supabase),
          first_name: name.first,
          last_name: name.last,
          sex: values.sex,
          date_of_birth: values.dateOfBirth,
          preferred_language: language,
          source: "new",
          consent_recording: false,
        })
        .select("id")
        .single();
      if (!error && data) child = data as { id: string };
      else if (error?.code !== "23505") throw new Error("Could not register the child");
    }
    if (!child) throw new Error("Could not allocate a hospital number");

    const guardianRows = [
      {
        child_id: child.id,
        guardian_patient_id: g1Linked?.id ?? null,
        full_name: values.g1Name,
        relationship: values.g1Relationship,
        phone: g1Phone,
        position: 1,
      },
      ...(g2Any && g2Phone
        ? [{ child_id: child.id, guardian_patient_id: null, full_name: values.g2Name, relationship: values.g2Relationship, phone: g2Phone, position: 2 }]
        : []),
    ];
    const { error: guardianError } = await supabase.from("guardians").insert(guardianRows);
    if (guardianError) {
      await supabase.from("patients").delete().eq("id", child.id);
      throw new Error("Could not save the guardians");
    }

    if (matches.length > 0) {
      const top = matches.reduce((best, m) => (m.similarity > best.similarity ? m : best));
      const [a, b] = canonicalPair(child.id, top.id);
      const { error } = await supabase.from("possible_duplicates").insert({
        patient_a: a,
        patient_b: b,
        score: Math.round((top.similarity * 0.6 + 0.25) * 1000) / 1000,
        reason: `same date of birth, names ${Math.round(top.similarity * 100)}% similar, same guardian`,
        status: "different_people",
        decided_by: profile.staffId,
        decided_at: new Date().toISOString(),
        decision_note: overrideNote,
      });
      if (error) console.error("Front desk action failed: could not record the duplicate check");
    }
    const detail = matches.length > 0 ? `child registered; confirmed different child: ${overrideNote}` : "child registered";
    if (!(await audit(supabase, profile.staffId, "create", "patients", child.id, detail))) {
      throw new Error("Could not write the audit entry");
    }
    target = frontDeskUrl({ phone: g1Phone, patient: child.id });
  } catch (error) {
    console.error("Front desk action failed:", error instanceof Error ? error.message : "unknown error");
    return fail("unexpected");
  }
  redirect(target);
}
