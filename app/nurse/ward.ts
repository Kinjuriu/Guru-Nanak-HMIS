import type { SupabaseClient } from "@supabase/supabase-js";
import { ageYears, nairobiDay } from "@/lib/front-desk/format";

type Names = { name_en: string; name_sw: string };
const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

const DEFAULT_WARD = "MED_WARD";
const DAY_MS = 24 * 60 * 60 * 1000;

export type RoundStatus = "seen" | "draft" | "notSeen";

export interface WardNote {
  approvedAt: string;
  final: Record<string, unknown>;
}

export interface WardBed {
  bedId: string;
  label: string;
  patient: {
    name: string;
    sex: "F" | "M";
    age: number;
    consentRecording: boolean;
    preferredLanguage: "en" | "sw";
  } | null;
  admittedAt: string | null;
  dayOfStay: number | null;
  isNew: boolean;
  reason: string | null;
  visitId: string | null;
  status: RoundStatus | null;
  seenAt: string | null;
  lastVitals: { at: string; values: Record<string, unknown> } | null;
  approvedToday: WardNote[];
}

export interface Ward {
  id: string;
  code: string;
  name: Names;
  beds: WardBed[];
}

interface BedRow {
  id: string;
  label: string;
}

interface AdmissionRow {
  patient_id: string;
  visit_id: string | null;
  bed_id: string | null;
  admitted_at: string;
  reason: string;
  patients: {
    first_name: string;
    last_name: string;
    sex: "F" | "M";
    date_of_birth: string;
    consent_recording: boolean;
    preferred_language: "en" | "sw";
  } | null;
}

interface VisitRow {
  id: string;
  patient_id: string;
  service_id: string;
  started_at: string;
  vitals: Record<string, unknown> | null;
  visit_notes: { status: "draft" | "approved"; approved_at: string | null; final: Record<string, unknown> | null }[];
}

// "Bed 2" before "Bed 10".
const bedOrder = (a: BedRow, b: BedRow) => a.label.localeCompare(b.label, "en", { numeric: true });

// The nurse's ward from their department ("Medical ward"), else the medical ward.
async function findWard(supabase: SupabaseClient, department: string | null) {
  const { data, error } = await supabase
    .from("services")
    .select("id, code, name_en, name_sw")
    .eq("kind", "inpatient")
    .returns<{ id: string; code: string; name_en: string; name_sw: string }[]>();
  if (error) throw new Error("Could not load wards");
  const wards = data ?? [];
  const ward =
    wards.find((w) => department && w.name_en.toLowerCase() === department.trim().toLowerCase()) ??
    wards.find((w) => w.code === DEFAULT_WARD);
  if (!ward) throw new Error("No medical ward");
  return ward;
}

// Every bed on the nurse's ward with its current admission, and what the ward round has
// recorded today. Notes count for a bed when they sit on the admission's visit or on a
// visit to this ward from the admission day on; a note approved before admission (the
// doctor's admitting note) does not mark the patient as seen on the ward.
export async function loadWard(supabase: SupabaseClient, department: string | null, now: Date): Promise<Ward> {
  const ward = await findWard(supabase, department);
  const today = nairobiDay(now);

  const [beds, admissions] = await Promise.all([
    supabase.from("beds").select("id, label").eq("ward_id", ward.id).returns<BedRow[]>(),
    supabase
      .from("admissions")
      .select(
        "patient_id, visit_id, bed_id, admitted_at, reason, patients(first_name, last_name, sex, date_of_birth, consent_recording, preferred_language)"
      )
      .eq("ward_id", ward.id)
      .is("discharged_at", null)
      .returns<AdmissionRow[]>(),
  ]);
  if (beds.error || admissions.error) throw new Error("Could not load the ward");

  const active = admissions.data ?? [];
  const patientIds = [...new Set(active.map((a) => a.patient_id))];
  const { data: visits, error: visitsError } = patientIds.length
    ? await supabase
        .from("visits")
        .select("id, patient_id, service_id, started_at, vitals, visit_notes(status, approved_at, final)")
        .in("patient_id", patientIds)
        .returns<VisitRow[]>()
    : { data: [] as VisitRow[], error: null };
  if (visitsError) throw new Error("Could not load ward visits");

  const byBed = new Map(active.filter((a) => a.bed_id).map((a) => [a.bed_id as string, a]));

  return {
    id: ward.id,
    code: ward.code,
    name: { name_en: ward.name_en, name_sw: ward.name_sw },
    beds: (beds.data ?? []).sort(bedOrder).map((bed): WardBed => {
      const admission = byBed.get(bed.id);
      const patient = admission ? one(admission.patients) : null;
      if (!admission || !patient) {
        return {
          bedId: bed.id,
          label: bed.label,
          patient: null,
          admittedAt: null,
          dayOfStay: null,
          isNew: false,
          reason: null,
          visitId: null,
          status: null,
          seenAt: null,
          lastVitals: null,
          approvedToday: [],
        };
      }

      const admitted = new Date(admission.admitted_at);
      const admittedDay = nairobiDay(admitted);
      const stayVisits = (visits ?? []).filter(
        (v) =>
          v.patient_id === admission.patient_id &&
          (v.id === admission.visit_id || (v.service_id === ward.id && nairobiDay(new Date(v.started_at)) >= admittedDay))
      );
      const notes = stayVisits.flatMap((v) => v.visit_notes);
      const approvedToday = notes
        .filter((n) => n.status === "approved" && n.approved_at && nairobiDay(new Date(n.approved_at)) === today && n.final)
        .sort((a, b) => a.approved_at!.localeCompare(b.approved_at!));
      const seenToday = approvedToday.filter((n) => new Date(n.approved_at!) >= admitted);
      const hasDraft = notes.some((n) => n.status === "draft");
      const vitals = stayVisits
        .filter((v) => v.vitals && Object.keys(v.vitals).some((k) => k !== "taken_by" && k !== "taken_at"))
        .map((v) => ({
          at: typeof v.vitals!.taken_at === "string" ? v.vitals!.taken_at : v.started_at,
          values: v.vitals!,
        }))
        .sort((a, b) => b.at.localeCompare(a.at))[0];

      return {
        bedId: bed.id,
        label: bed.label,
        patient: {
          name: `${patient.first_name} ${patient.last_name}`,
          sex: patient.sex,
          age: ageYears(patient.date_of_birth, now),
          consentRecording: patient.consent_recording,
          preferredLanguage: patient.preferred_language,
        },
        admittedAt: admission.admitted_at,
        dayOfStay:
          Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${admittedDay}T00:00:00Z`)) / DAY_MS) + 1,
        isNew: admittedDay === today,
        reason: admission.reason,
        visitId: admission.visit_id,
        status: seenToday.length ? "seen" : hasDraft ? "draft" : "notSeen",
        seenAt: seenToday.at(-1)?.approved_at ?? null,
        lastVitals: vitals ?? null,
        approvedToday: approvedToday.map((n) => ({ approvedAt: n.approved_at!, final: n.final! })),
      };
    }),
  };
}
