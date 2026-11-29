import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PATIENT_COLUMNS,
  PATIENT_DETAIL_COLUMNS,
  type LastVisit,
  type PatientDetailRow,
  type PatientRow,
  type ResultRow,
} from "./types";

const ATTENDED = ["done", "checked_in", "in_service"];

export async function getSetting<T>(supabase: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data, error } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error("Could not read settings");
  return (data?.value as T | undefined) ?? fallback;
}

export async function getPatients(supabase: SupabaseClient, ids: string[]): Promise<PatientRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("patients").select(PATIENT_COLUMNS).in("id", ids);
  if (error) throw new Error("Could not load patients");
  return (data ?? []) as PatientRow[];
}

export async function getPatient(supabase: SupabaseClient, id: string): Promise<PatientRow | null> {
  return (await getPatients(supabase, [id]))[0] ?? null;
}

export async function getPatientDetail(supabase: SupabaseClient, id: string): Promise<PatientDetailRow | null> {
  const { data, error } = await supabase.from("patients").select(PATIENT_DETAIL_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the patient");
  return (data as PatientDetailRow | null) ?? null;
}

export async function completedVisits(supabase: SupabaseClient, patientId: string): Promise<number> {
  const { count, error } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("patient_id", patientId)
    .eq("status", "done");
  if (error) throw new Error("Could not count visits");
  return count ?? 0;
}

interface VisitRow {
  patient_id: string;
  starts_at: string;
  services: { name_en: string; name_sw: string } | { name_en: string; name_sw: string }[] | null;
}

export async function lastVisits(
  supabase: SupabaseClient,
  patientIds: string[],
  now: Date
): Promise<Map<string, LastVisit>> {
  const result = new Map<string, LastVisit>();
  if (patientIds.length === 0) return result;
  const { data, error } = await supabase
    .from("appointments")
    .select("patient_id, starts_at, services(name_en, name_sw)")
    .in("patient_id", patientIds)
    .in("status", ATTENDED)
    .lte("starts_at", now.toISOString())
    .order("starts_at", { ascending: false });
  if (error) throw new Error("Could not load last visits");
  for (const row of (data ?? []) as VisitRow[]) {
    if (result.has(row.patient_id)) continue;
    const service = Array.isArray(row.services) ? row.services[0] : row.services;
    result.set(row.patient_id, {
      startsAt: row.starts_at,
      serviceEn: service?.name_en ?? "",
      serviceSw: service?.name_sw ?? "",
    });
  }
  return result;
}

interface GuardianJoin {
  relationship: string;
  child: PatientRow | PatientRow[] | null;
}

export const RESULT_LIMIT = 20;

export async function searchByPhone(
  supabase: SupabaseClient,
  phone: string,
  now: Date
): Promise<{ rows: ResultRow[]; truncated: boolean }> {
  const [own, guardians] = await Promise.all([
    supabase.from("patients").select(PATIENT_COLUMNS).eq("phone", phone).order("last_name").limit(RESULT_LIMIT + 1),
    supabase
      .from("guardians")
      .select(`relationship, child:patients!guardians_child_id_fkey(${PATIENT_COLUMNS})`)
      .eq("phone", phone)
      .limit(RESULT_LIMIT + 1),
  ]);
  if (own.error || guardians.error) throw new Error("Could not search patients");

  const rows: Omit<ResultRow, "lastVisit">[] = [];
  const seen = new Set<string>();
  for (const patient of (own.data ?? []) as PatientRow[]) {
    seen.add(patient.id);
    rows.push({ patient, link: { kind: "own" } });
  }
  for (const g of (guardians.data ?? []) as GuardianJoin[]) {
    const child = Array.isArray(g.child) ? g.child[0] : g.child;
    if (!child || seen.has(child.id)) continue;
    seen.add(child.id);
    rows.push({ patient: child, link: { kind: "guardian", relationship: g.relationship } });
  }

  const truncated = rows.length > RESULT_LIMIT;
  const shown = rows.slice(0, RESULT_LIMIT);
  const visits = await lastVisits(supabase, shown.map((r) => r.patient.id), now);
  return { rows: shown.map((r) => ({ ...r, lastVisit: visits.get(r.patient.id) ?? null })), truncated };
}

// The front desk cannot read the staff table; staff_directory (migration 003)
// exposes id and name to every signed-in role. A failure only costs the name.
export async function staffNames(supabase: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const { data, error } = await supabase.from("staff_directory").select("id, full_name").in("id", ids);
  if (error) return names;
  for (const row of (data ?? []) as { id: string; full_name: string }[]) names.set(row.id, row.full_name);
  return names;
}
