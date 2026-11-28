import type { SupabaseClient } from "@supabase/supabase-js";

export type PairStatus = "open" | "same_person" | "different_people" | "escalated";

export interface PairRow {
  id: string;
  patient_a: string;
  patient_b: string;
  score: number;
  reason: string;
  status: PairStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
}

export const PAIR_COLUMNS =
  "id, patient_a, patient_b, score, reason, status, decided_by, decided_at, decision_note";

export function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function pairKey(a: string, b: string): string {
  return canonicalPair(a, b).join("|");
}

export interface Finding {
  patientId: string;
  otherId: string;
  score: number;
  reason: string;
  row: PairRow | null;
}

interface Candidate {
  other_id: string;
  score: number | string;
  reason: string;
}

export async function candidatesFor(
  supabase: SupabaseClient,
  patientId: string,
  threshold: number
): Promise<Candidate[]> {
  const { data, error } = await supabase.rpc("find_possible_duplicates", {
    p_id: patientId,
    min_score: threshold,
  });
  if (error) throw new Error("Could not check for duplicates");
  return (data ?? []) as Candidate[];
}

export async function pairRows(supabase: SupabaseClient, ids: string[]): Promise<PairRow[]> {
  if (ids.length === 0) return [];
  const list = ids.join(",");
  const { data, error } = await supabase
    .from("possible_duplicates")
    .select(PAIR_COLUMNS)
    .or(`patient_a.in.(${list}),patient_b.in.(${list})`);
  if (error) throw new Error("Could not load duplicate decisions");
  return ((data ?? []) as PairRow[]).map((r) => ({ ...r, score: Number(r.score) }));
}

export async function findPairRow(supabase: SupabaseClient, a: string, b: string): Promise<PairRow | null> {
  const [first, second] = canonicalPair(a, b);
  const { data, error } = await supabase
    .from("possible_duplicates")
    .select(PAIR_COLUMNS)
    .eq("patient_a", first)
    .eq("patient_b", second)
    .maybeSingle();
  if (error) throw new Error("Could not load the duplicate decision");
  return data ? { ...(data as PairRow), score: Number((data as PairRow).score) } : null;
}

export async function findings(
  supabase: SupabaseClient,
  patientIds: string[],
  threshold: number
): Promise<{ findings: Finding[]; failed: boolean }> {
  let failed = false;
  const perPatient = await Promise.all(
    patientIds.map(async (patientId) => {
      try {
        return { patientId, candidates: await candidatesFor(supabase, patientId, threshold) };
      } catch {
        failed = true;
        return { patientId, candidates: [] as Candidate[] };
      }
    })
  );

  const byKey = new Map<string, Finding>();
  for (const { patientId, candidates } of perPatient) {
    for (const c of candidates) {
      const key = pairKey(patientId, c.other_id);
      const score = Number(c.score);
      const existing = byKey.get(key);
      if (!existing || score > existing.score) {
        byKey.set(key, { patientId, otherId: c.other_id, score, reason: c.reason, row: null });
      }
    }
  }

  const involved = [...new Set([...byKey.values()].flatMap((f) => [f.patientId, f.otherId]))];
  let rows: PairRow[] = [];
  try {
    rows = await pairRows(supabase, involved);
  } catch {
    failed = true;
  }
  const rowByKey = new Map(rows.map((r) => [pairKey(r.patient_a, r.patient_b), r]));
  return {
    findings: [...byKey.entries()].map(([key, f]) => ({ ...f, row: rowByKey.get(key) ?? null })),
    failed,
  };
}

export function isUndecided(f: Finding): boolean {
  return !f.row || f.row.status === "open" || f.row.status === "escalated";
}
