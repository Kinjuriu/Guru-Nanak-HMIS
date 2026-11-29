import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "@/lib/front-desk/ids";

type Names = { name_en: string; name_sw: string };
const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

interface VisitRow {
  id: string;
  patient_id: string;
  started_at: string;
  services: Names | Names[] | null;
  patients:
    | {
        first_name: string;
        last_name: string;
        sex: "F" | "M";
        date_of_birth: string;
        hospital_number: string;
        consent_recording: boolean;
        consent_at: string | null;
      }
    | null;
}

interface EarlierVisitRow {
  started_at: string;
  services: Names | Names[] | null;
  visit_notes: { status: string; final: { assessment?: string } | null }[];
}

export interface VisitSummary {
  id: string;
  startedAt: string;
  service: Names | null;
  patient: NonNullable<VisitRow["patients"]> & { id: string };
  lastVisit: { startedAt: string; service: Names | null; assessment: string | null } | null;
}

// The visit, its patient and the patient's previous visit, read as the signed-in
// clinician (row-level security applies). Null if the visit does not exist or is hidden.
export async function loadVisit(supabase: SupabaseClient, visitId: string): Promise<VisitSummary | null> {
  if (!isUuid(visitId)) return null;
  const { data: visit, error } = await supabase
    .from("visits")
    .select(
      "id, patient_id, started_at, services(name_en, name_sw), patients(first_name, last_name, sex, date_of_birth, hospital_number, consent_recording, consent_at)"
    )
    .eq("id", visitId)
    .maybeSingle<VisitRow>();
  if (error) throw new Error("Could not load the visit");
  if (!visit?.patients) return null;

  const { data: earlier, error: earlierError } = await supabase
    .from("visits")
    .select("started_at, services(name_en, name_sw), visit_notes(status, final)")
    .eq("patient_id", visit.patient_id)
    .lt("started_at", visit.started_at)
    .order("started_at", { ascending: false })
    .limit(1)
    .returns<EarlierVisitRow[]>();
  if (earlierError) throw new Error("Could not load earlier visits");

  const last = earlier?.[0];
  const approved = last?.visit_notes.find((n) => n.status === "approved");
  return {
    id: visit.id,
    startedAt: visit.started_at,
    service: one(visit.services),
    patient: { ...visit.patients, id: visit.patient_id },
    lastVisit: last
      ? {
          startedAt: last.started_at,
          service: one(last.services),
          assessment: approved?.final?.assessment ?? null,
        }
      : null,
  };
}
