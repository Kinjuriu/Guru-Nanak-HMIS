import type { SupabaseClient } from "@supabase/supabase-js";
import { nairobiDay } from "@/lib/front-desk/format";

type Names = { name_en: string; name_sw: string };
const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

interface AppointmentRow {
  id: string;
  status: "checked_in" | "in_service";
  starts_at: string;
  checked_in_at: string | null;
  patient_id: string;
  patients: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null;
  services: Names | Names[] | null;
  visits: { id: string }[] | null;
}

export interface QueueItem {
  appointmentId: string;
  status: "checked_in" | "in_service";
  name: string;
  service: Names | null;
  waitMinutes: number;
  visitId: string | null;
}

// Today's checked-in and in-service appointments for this doctor. Patients being seen
// come first, then the rest by check-in time, so the longest wait is at the top.
export async function loadQueue(supabase: SupabaseClient, staffId: string, now: Date): Promise<QueueItem[]> {
  const day = nairobiDay(now);
  const start = new Date(`${day}T00:00:00+03:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const { data, error } = await supabase
    .from("appointments")
    .select("id, status, starts_at, checked_in_at, patient_id, patients(first_name, last_name), services(name_en, name_sw), visits(id)")
    .eq("staff_id", staffId)
    .in("status", ["checked_in", "in_service"])
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString())
    .returns<AppointmentRow[]>();
  if (error) throw new Error("Could not load the queue");

  const arrived = (row: AppointmentRow) => new Date(row.checked_in_at ?? row.starts_at).getTime();
  return (data ?? [])
    .sort((a, b) => Number(b.status === "in_service") - Number(a.status === "in_service") || arrived(a) - arrived(b))
    .map((row) => {
      const patient = one(row.patients);
      return {
        appointmentId: row.id,
        status: row.status,
        name: patient ? `${patient.first_name} ${patient.last_name}` : "",
        service: one(row.services),
        waitMinutes: Math.max(0, Math.round((now.getTime() - arrived(row)) / 60000)),
        visitId: row.visits?.[0]?.id ?? null,
      };
    });
}

export interface PastVisit {
  id: string;
  startedAt: string;
  summary: string | null;
  service: Names | null;
  doctor: string | null;
}

interface PastVisitRow {
  id: string;
  started_at: string;
  staff_id: string;
  services: Names | Names[] | null;
  visit_notes: { status: string; final: { complaint?: string; assessment?: string } | null }[];
}

export interface VisitExtras {
  takenBy: string | null;
  takenAt: string | null;
  pastVisits: PastVisit[];
}

// What the F3 loaders leave out: who took the triage vitals, and the visit history
// of this record and any record linked to it as the same person (F1b).
export async function loadVisitExtras(supabase: SupabaseClient, visitId: string): Promise<VisitExtras> {
  const { data: visit, error } = await supabase
    .from("visits")
    .select("patient_id, started_at, vitals")
    .eq("id", visitId)
    .single<{ patient_id: string; started_at: string; vitals: Record<string, unknown> | null }>();
  if (error) throw new Error("Could not load the visit");

  const { data: pairs, error: pairsError } = await supabase
    .from("possible_duplicates")
    .select("patient_a, patient_b")
    .eq("status", "same_person")
    .or(`patient_a.eq.${visit.patient_id},patient_b.eq.${visit.patient_id}`);
  if (pairsError) throw new Error("Could not load linked records");
  const ids = [visit.patient_id, ...(pairs ?? []).map((p) => (p.patient_a === visit.patient_id ? p.patient_b : p.patient_a))];

  const { data: past, error: pastError } = await supabase
    .from("visits")
    .select("id, started_at, staff_id, services(name_en, name_sw), visit_notes(status, final)")
    .in("patient_id", ids)
    .lt("started_at", visit.started_at)
    .order("started_at", { ascending: false })
    .limit(5)
    .returns<PastVisitRow[]>();
  if (pastError) throw new Error("Could not load past visits");

  const staffIds = [...new Set((past ?? []).map((v) => v.staff_id))];
  const { data: staff, error: staffError } = staffIds.length
    ? await supabase.from("staff_directory").select("id, full_name").in("id", staffIds)
    : { data: [] as { id: string; full_name: string }[], error: null };
  if (staffError) throw new Error("Could not load staff names");
  const names = new Map((staff ?? []).map((s) => [s.id as string, s.full_name as string]));

  const text = (value: unknown) => (typeof value === "string" && value ? value : null);
  return {
    takenBy: text(visit.vitals?.taken_by),
    takenAt: text(visit.vitals?.taken_at),
    pastVisits: (past ?? []).map((v) => {
      const final = v.visit_notes.find((n) => n.status === "approved")?.final;
      const assessment = final?.assessment?.trim();
      return {
        id: v.id,
        startedAt: v.started_at,
        summary: assessment && assessment !== "Not stated by clinician." ? assessment : (final?.complaint ?? null),
        service: one(v.services),
        doctor: names.get(v.staff_id) ?? null,
      };
    }),
  };
}

export interface ApprovedNote {
  id: string;
  approvedAt: string | null;
  assessment: string;
  orders: { kind: string; detail: string }[];
  admission: { ward: Names | null; bed: string | null } | null;
}

interface AdmissionRow {
  services: Names | Names[] | null;
  beds: { label: string } | { label: string }[] | null;
}

// The approved note for this visit with the orders and admission it created, or null
// while the note is still to be written.
export async function loadApprovedNote(supabase: SupabaseClient, visitId: string): Promise<ApprovedNote | null> {
  const { data: note, error } = await supabase
    .from("visit_notes")
    .select("id, approved_at, final")
    .eq("visit_id", visitId)
    .eq("status", "approved")
    .order("approved_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string; approved_at: string | null; final: { assessment?: string } | null }>();
  if (error) throw new Error("Could not load the note");
  if (!note) return null;

  const [orders, admission] = await Promise.all([
    supabase.from("orders").select("kind, detail").eq("visit_id", visitId).neq("kind", "admission").order("ordered_at"),
    supabase
      .from("admissions")
      .select("services(name_en, name_sw), beds(label)")
      .eq("visit_id", visitId)
      .order("admitted_at", { ascending: false })
      .limit(1)
      .maybeSingle<AdmissionRow>(),
  ]);
  if (orders.error || admission.error) throw new Error("Could not load orders");

  return {
    id: note.id,
    approvedAt: note.approved_at,
    assessment: note.final?.assessment?.trim() ?? "",
    orders: (orders.data ?? []) as { kind: string; detail: string }[],
    admission: admission.data ? { ward: one(admission.data.services), bed: one(admission.data.beds)?.label ?? null } : null,
  };
}
