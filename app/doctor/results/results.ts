import type { SupabaseClient } from "@supabase/supabase-js";

const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

export interface ResultPatient {
  first_name: string;
  last_name: string;
  hospital_number: string;
  sex: "F" | "M";
  date_of_birth: string;
}

// results.report shapes written by scripts/seed.py (see 001_init.sql).
export interface ImagingReport {
  exam?: string;
  reason?: string;
  technique?: string;
  comparison?: string;
  findings?: string;
  impression?: string;
}
export interface CultureReport {
  specimen?: string;
  status?: string;
  organism?: string;
  cfu?: string;
  sensitivities?: { drug: string; result: string }[];
}
export interface LabReport {
  test?: string;
  summary?: string;
  values?: { name: string; value: number | string; unit?: string; range?: string }[];
}
export type Report = ImagingReport & CultureReport & LabReport & { status?: string };

export type ResultKind = "imaging" | "culture" | "lab";

export interface ResultItem {
  id: string;
  kind: ResultKind;
  test: string;
  report: Report;
  abnormal: boolean;
  reportedBy: string | null;
  reportedAt: string;
  seen: boolean;
  patientId: string;
  patient: ResultPatient | null;
}

export interface PendingItem {
  orderId: string;
  kind: "lab" | "imaging";
  test: string;
  orderedAt: string;
  patientName: string;
}

interface ResultRow {
  id: string;
  report: Report;
  abnormal: boolean;
  reported_by: string | null;
  reported_at: string;
  seen_by: string | null;
  patient_id: string;
  patients: ResultPatient | ResultPatient[] | null;
  orders: { kind: string; detail: string } | { kind: string; detail: string }[] | null;
}

interface PendingRow {
  id: string;
  kind: "lab" | "imaging";
  detail: string;
  ordered_at: string;
  visits:
    | { patients: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null }
    | { patients: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null }[]
    | null;
}

const RESULT_COLUMNS =
  "id, report, abnormal, reported_by, reported_at, seen_by, patient_id, " +
  "patients(first_name, last_name, hospital_number, sex, date_of_birth), orders!inner(kind, detail, visits!inner(staff_id))";

function kindOf(orderKind: string | undefined, report: Report): ResultKind {
  if (orderKind === "imaging" || report.impression) return "imaging";
  if (report.sensitivities) return "culture";
  return "lab";
}

function toItem(row: ResultRow): ResultItem {
  const order = one(row.orders);
  const report = row.report ?? {};
  return {
    id: row.id,
    kind: kindOf(order?.kind, report),
    test: order?.detail ?? report.exam ?? report.test ?? "",
    report,
    abnormal: row.abnormal,
    reportedBy: row.reported_by,
    reportedAt: row.reported_at,
    seen: row.seen_by !== null,
    patientId: row.patient_id,
    patient: one(row.patients),
  };
}

// Results for orders on this doctor's visits. Unseen abnormal first, then unseen,
// then already seen; newest first within each group.
export async function loadResults(supabase: SupabaseClient, staffId: string): Promise<ResultItem[]> {
  const { data, error } = await supabase
    .from("results")
    .select(RESULT_COLUMNS)
    .eq("orders.visits.staff_id", staffId)
    .order("reported_at", { ascending: false })
    .limit(50)
    .returns<ResultRow[]>();
  if (error) throw new Error("Could not load results");

  const rank = (r: ResultItem) => (r.seen ? 2 : r.abnormal ? 0 : 1);
  return (data ?? []).map(toItem).sort((a, b) => rank(a) - rank(b));
}

// Lab and imaging orders on this doctor's visits that have no result yet.
export async function loadPending(supabase: SupabaseClient, staffId: string): Promise<PendingItem[]> {
  const { data, error } = await supabase
    .from("orders")
    .select("id, kind, detail, ordered_at, visits!inner(staff_id, patients(first_name, last_name))")
    .eq("visits.staff_id", staffId)
    .in("kind", ["lab", "imaging"])
    .in("status", ["ordered", "in_progress"])
    .order("ordered_at", { ascending: false })
    .returns<PendingRow[]>();
  if (error) throw new Error("Could not load pending orders");

  return (data ?? []).map((row) => {
    const patient = one(one(row.visits)?.patients ?? null);
    return {
      orderId: row.id,
      kind: row.kind,
      test: row.detail,
      orderedAt: row.ordered_at,
      patientName: patient ? `${patient.first_name} ${patient.last_name}` : "",
    };
  });
}

// Active prescriptions for the patient whose text names a drug the organism resists.
export async function resistedPrescriptions(
  supabase: SupabaseClient,
  patientId: string,
  report: CultureReport
): Promise<string[]> {
  const resisted = (report.sensitivities ?? []).filter((s) => s.result.toLowerCase() === "resistant").map((s) => s.drug);
  if (resisted.length === 0) return [];

  const { data, error } = await supabase
    .from("orders")
    .select("detail, visits!inner(patient_id)")
    .eq("kind", "prescription")
    .in("status", ["ordered", "in_progress"])
    .eq("visits.patient_id", patientId)
    .returns<{ detail: string }[]>();
  if (error) throw new Error("Could not load prescriptions");

  const prescribed = (data ?? []).map((o) => o.detail.toLowerCase());
  return resisted.filter((drug) => prescribed.some((detail) => detail.includes(drug.toLowerCase())));
}
