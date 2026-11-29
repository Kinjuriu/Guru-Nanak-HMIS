import type { SupabaseClient } from "@supabase/supabase-js";
import { ageYears } from "@/lib/front-desk/format";
import { isUuid } from "@/lib/front-desk/ids";

interface VisitRow {
  id: string;
  patient_id: string;
  started_at: string;
  vitals: Record<string, unknown> | null;
  patients: { sex: "F" | "M"; date_of_birth: string; allergies: string[]; consent_recording: boolean } | null;
}

export interface PatientContext {
  age: number;
  sex: "F" | "M";
  allergies: string[];
  current_medicines: string[];
  conditions: string[];
  triage_vitals: Record<string, unknown> | null;
}

export interface VisitForNote {
  visitId: string;
  consentRecording: boolean;
  context: PatientContext;
}

// What the prompt files call patient context, read as the signed-in clinician so
// row-level security applies. Linked records are pairs marked same_person (F1b).
export async function loadVisitForNote(supabase: SupabaseClient, visitId: unknown): Promise<VisitForNote | null> {
  if (typeof visitId !== "string" || !isUuid(visitId)) return null;
  const { data: visit, error } = await supabase
    .from("visits")
    .select("id, patient_id, started_at, vitals, patients(sex, date_of_birth, allergies, consent_recording)")
    .eq("id", visitId)
    .maybeSingle<VisitRow>();
  if (error) throw new Error("Could not load the visit");
  if (!visit?.patients) return null;
  const patientId = visit.patient_id;

  const { data: pairs, error: pairsError } = await supabase
    .from("possible_duplicates")
    .select("patient_a, patient_b")
    .eq("status", "same_person")
    .or(`patient_a.eq.${patientId},patient_b.eq.${patientId}`);
  if (pairsError) throw new Error("Could not load linked records");
  const linkedIds = (pairs ?? []).map((p) => (p.patient_a === patientId ? p.patient_b : p.patient_a));
  const allIds = [patientId, ...linkedIds];

  const [linked, medicines, notes] = await Promise.all([
    linkedIds.length
      ? supabase.from("patients").select("allergies").in("id", linkedIds)
      : Promise.resolve({ data: [] as { allergies: string[] }[], error: null }),
    supabase
      .from("orders")
      .select("detail, visits!inner(patient_id)")
      .eq("kind", "prescription")
      .in("status", ["ordered", "in_progress"])
      .in("visits.patient_id", allIds),
    supabase
      .from("visit_notes")
      .select("final, visits!inner(patient_id, started_at)")
      .eq("status", "approved")
      .in("visits.patient_id", allIds),
  ]);
  if (linked.error || medicines.error || notes.error) throw new Error("Could not load the patient history");

  const allergies = [...visit.patients.allergies];
  const known = new Set(allergies.map((a) => a.toLowerCase()));
  for (const row of linked.data ?? []) {
    for (const allergy of row.allergies) {
      if (!known.has(allergy.toLowerCase())) {
        known.add(allergy.toLowerCase());
        allergies.push(`${allergy} (from linked record)`);
      }
    }
  }

  const conditions = [
    ...new Set(
      (notes.data ?? [])
        .map((n) => (n.final as { assessment?: string } | null)?.assessment?.trim())
        .filter((a): a is string => Boolean(a) && a !== "Not stated by clinician.")
    ),
  ];

  // Only clinical readings go to Claude; who took them stays in the database.
  const vitals = visit.vitals ? { ...visit.vitals } : null;
  if (vitals) delete vitals.taken_by;

  return {
    visitId: visit.id,
    consentRecording: visit.patients.consent_recording,
    context: {
      age: ageYears(visit.patients.date_of_birth, new Date(visit.started_at)),
      sex: visit.patients.sex,
      allergies,
      current_medicines: [...new Set((medicines.data ?? []).map((m) => m.detail))],
      conditions,
      triage_vitals: vitals,
    },
  };
}
