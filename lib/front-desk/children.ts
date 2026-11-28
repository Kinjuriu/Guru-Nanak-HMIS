import type { SupabaseClient } from "@supabase/supabase-js";
import { fullName, PATIENT_COLUMNS, type LastVisit, type PatientRow } from "./types";
import { lastVisits } from "./queries";

export interface GuardianInfo {
  childId: string;
  fullName: string;
  relationship: string;
  position: number;
  phone: string;
  patientId: string | null;
}

export interface ChildResult {
  child: PatientRow;
  guardians: GuardianInfo[];
  lastVisit: LastVisit | null;
}

export interface GuardianPrefill {
  name: string;
  relationship: string;
  phone: string;
  patientId: string | null;
}

interface GuardianDb {
  child_id: string;
  full_name: string;
  relationship: string;
  position: number;
  phone: string;
  guardian_patient_id: string | null;
}

const GUARDIAN_COLUMNS = "child_id, full_name, relationship, position, phone, guardian_patient_id";

function toInfo(g: GuardianDb): GuardianInfo {
  return {
    childId: g.child_id,
    fullName: g.full_name,
    relationship: g.relationship,
    position: g.position,
    phone: g.phone,
    patientId: g.guardian_patient_id,
  };
}

export async function guardiansOf(supabase: SupabaseClient, childIds: string[]): Promise<GuardianInfo[]> {
  if (childIds.length === 0) return [];
  const { data, error } = await supabase
    .from("guardians")
    .select(GUARDIAN_COLUMNS)
    .in("child_id", childIds)
    .order("position");
  if (error) throw new Error("Could not load guardians");
  return ((data ?? []) as GuardianDb[]).map(toInfo);
}

export async function findChildrenByGuardianPhone(
  supabase: SupabaseClient,
  phone: string,
  now: Date
): Promise<{ owners: { name: string; relationship: string }[]; children: ChildResult[]; prefill: GuardianPrefill | null }> {
  const { data: matched, error } = await supabase
    .from("guardians")
    .select(GUARDIAN_COLUMNS)
    .eq("phone", phone);
  if (error) throw new Error("Could not search guardians");
  const rows = ((matched ?? []) as GuardianDb[]).map(toInfo);

  const owners = [...new Map(rows.map((g) => [`${g.fullName}|${g.relationship}`, g])).values()].map((g) => ({
    name: g.fullName,
    relationship: g.relationship,
  }));

  const childIds = [...new Set(rows.map((g) => g.childId))];
  let children: ChildResult[] = [];
  if (childIds.length > 0) {
    const [{ data: childData, error: childError }, allGuardians, visits] = await Promise.all([
      supabase.from("patients").select(PATIENT_COLUMNS).in("id", childIds).order("date_of_birth"),
      guardiansOf(supabase, childIds),
      lastVisits(supabase, childIds, now),
    ]);
    if (childError) throw new Error("Could not load children");
    children = ((childData ?? []) as PatientRow[]).map((child) => ({
      child,
      guardians: allGuardians.filter((g) => g.childId === child.id),
      lastVisit: visits.get(child.id) ?? null,
    }));
  }

  let prefill: GuardianPrefill | null = null;
  if (owners.length === 1) {
    const g = rows[0];
    prefill = { name: g.fullName, relationship: g.relationship, phone, patientId: g.patientId };
  } else if (owners.length === 0) {
    const { data: own, error: ownError } = await supabase.from("patients").select(PATIENT_COLUMNS).eq("phone", phone).limit(2);
    if (ownError) throw new Error("Could not search patients");
    const people = (own ?? []) as PatientRow[];
    if (people.length === 1) {
      prefill = { name: fullName(people[0]), relationship: "", phone, patientId: people[0].id };
    }
  }
  return { owners, children, prefill };
}
