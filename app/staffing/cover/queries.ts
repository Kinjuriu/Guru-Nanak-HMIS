import type { SupabaseClient } from "@supabase/supabase-js";

// Shift manager reads shifts, staff, availability and cover_offers directly (003).
// cover_candidates() decides who can cover; the app only explains who it left out.

export const OPEN_STATUSES = ["absent", "offered"];

export interface ShiftRow {
  id: string;
  staff_id: string | null;
  required_cadre: string;
  required_qualification: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  absent_reason: string | null;
  covered_by: string | null;
  serviceEn: string;
  serviceSw: string;
  absentName: string | null;
}

export interface Candidate {
  staffId: string;
  fullName: string;
  employmentType: "regular" | "locum";
  hoursThisWeek: number;
  maxHours: number;
  qualifications: string[];
  licenceExpiry: string | null;
  phone: string | null;
  lastShiftEnded: string | null;
}

export type HiddenReason = "onShift" | "hours" | "licence" | "locum" | "other";

export interface Hidden {
  fullName: string;
  reason: HiddenReason;
}

export interface Offer {
  id: string;
  staffId: string;
  sentAt: string;
  response: string | null;
}

interface RawShift {
  id: string;
  staff_id: string | null;
  required_cadre: string;
  required_qualification: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  absent_reason: string | null;
  covered_by: string | null;
  services: { name_en: string; name_sw: string } | { name_en: string; name_sw: string }[] | null;
}

interface StaffRow {
  id: string;
  full_name: string;
  qualifications: string[];
  licence_expiry: string | null;
  employment_type: "regular" | "locum";
  max_hours_week: number;
  phone: string | null;
}

interface WorkedShift {
  staff_id: string | null;
  covered_by: string | null;
  starts_at: string;
  ends_at: string;
}

const SHIFT_COLUMNS =
  "id, staff_id, required_cadre, required_qualification, starts_at, ends_at, status, absent_reason, covered_by, services(name_en, name_sw)";
const HOUR = 3_600_000;

async function withNames(supabase: SupabaseClient, rows: RawShift[]): Promise<ShiftRow[]> {
  const ids = [...new Set(rows.map((r) => r.staff_id).filter((id): id is string => Boolean(id)))];
  const names = await staffNames(supabase, ids);
  return rows.map(({ services, ...r }) => {
    const service = Array.isArray(services) ? services[0] : services;
    return {
      ...r,
      serviceEn: service?.name_en ?? "",
      serviceSw: service?.name_sw ?? "",
      absentName: r.staff_id ? (names.get(r.staff_id) ?? null) : null,
    };
  });
}

export async function staffNames(supabase: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const { data, error } = await supabase.from("staff_directory").select("id, full_name").in("id", ids);
  if (error) throw new Error("Could not load staff names");
  for (const row of (data ?? []) as { id: string; full_name: string }[]) names.set(row.id, row.full_name);
  return names;
}

// Shifts that still need someone and have not ended, soonest first.
export async function uncoveredShifts(supabase: SupabaseClient, now: Date): Promise<ShiftRow[]> {
  const { data, error } = await supabase
    .from("shifts")
    .select(SHIFT_COLUMNS)
    .in("status", OPEN_STATUSES)
    .gt("ends_at", now.toISOString())
    .order("starts_at");
  if (error) throw new Error("Could not load uncovered shifts");
  return withNames(supabase, (data ?? []) as unknown as RawShift[]);
}

export async function getShift(supabase: SupabaseClient, id: string): Promise<ShiftRow | null> {
  const { data, error } = await supabase.from("shifts").select(SHIFT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the shift");
  return data ? (await withNames(supabase, [data as unknown as RawShift]))[0] : null;
}

export async function candidateIds(supabase: SupabaseClient, shiftId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("cover_candidates", { p_shift: shiftId });
  if (error) throw new Error("Could not load cover candidates");
  return ((data ?? []) as { staff_id: string }[]).map((r) => r.staff_id);
}

// Monday 00:00 UTC, as date_trunc('week', ...) gives in the database session.
function weekStart(value: Date): Date {
  const day = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day;
}

export async function loadCandidates(
  supabase: SupabaseClient,
  shift: ShiftRow,
  now: Date
): Promise<{ candidates: Candidate[]; hidden: Hidden[] }> {
  const { data: rpcRows, error: rpcError } = await supabase.rpc("cover_candidates", { p_shift: shift.id });
  if (rpcError) throw new Error("Could not load cover candidates");
  const ranked = (rpcRows ?? []) as { staff_id: string; full_name: string; employment_type: string; hours_this_week: number }[];

  // Everyone with the right cadre and qualification, to explain who was left out.
  const { data: staffData, error: staffError } = await supabase
    .from("staff")
    .select("id, full_name, qualifications, licence_expiry, employment_type, max_hours_week, phone")
    .eq("active", true)
    .eq("cadre", shift.required_cadre);
  if (staffError) throw new Error("Could not load staff");
  const qualified = ((staffData ?? []) as StaffRow[]).filter(
    (s) =>
      s.id !== shift.staff_id &&
      (!shift.required_qualification || s.qualifications.includes(shift.required_qualification))
  );
  const ids = qualified.map((s) => s.id);
  if (ids.length === 0) return { candidates: [], hidden: [] };

  const start = new Date(shift.starts_at);
  const end = new Date(shift.ends_at);
  const week = weekStart(start);
  const weekEnd = new Date(week.getTime() + 7 * 24 * HOUR);
  const lookback = new Date(Math.min(week.getTime(), now.getTime()) - 14 * 24 * HOUR);
  const list = ids.join(",");
  const [worked, avail] = await Promise.all([
    supabase
      .from("shifts")
      .select("staff_id, covered_by, starts_at, ends_at")
      .neq("status", "absent")
      .or(`staff_id.in.(${list}),covered_by.in.(${list})`)
      .gte("starts_at", lookback.toISOString())
      .lt("starts_at", new Date(Math.max(weekEnd.getTime(), end.getTime())).toISOString()),
    supabase.from("availability").select("staff_id, starts_at, ends_at").in("staff_id", ids),
  ]);
  if (worked.error || avail.error) throw new Error("Could not load the roster");

  const shiftsOf = (id: string) =>
    ((worked.data ?? []) as WorkedShift[]).filter((w) => w.staff_id === id || w.covered_by === id);
  const lastEnded = (id: string) =>
    shiftsOf(id)
      .map((w) => w.ends_at)
      .filter((e) => new Date(e) <= now)
      .sort()
      .at(-1) ?? null;

  const byId = new Map(qualified.map((s) => [s.id, s]));
  const candidates: Candidate[] = ranked.map((r) => {
    const s = byId.get(r.staff_id);
    return {
      staffId: r.staff_id,
      fullName: r.full_name,
      employmentType: r.employment_type === "locum" ? "locum" : "regular",
      hoursThisWeek: Math.round(Number(r.hours_this_week)),
      maxHours: s?.max_hours_week ?? 45,
      qualifications: s?.qualifications ?? [],
      licenceExpiry: s?.licence_expiry ?? null,
      phone: s?.phone ?? null,
      lastShiftEnded: lastEnded(r.staff_id),
    };
  });

  // Same checks as cover_candidates(), in the same order, for the people it left out.
  const shown = new Set(ranked.map((r) => r.staff_id));
  const shiftHours = (end.getTime() - start.getTime()) / HOUR;
  const hidden: Hidden[] = qualified
    .filter((s) => !shown.has(s.id))
    .map((s) => {
      const mine = shiftsOf(s.id);
      let reason: HiddenReason = "other";
      if (s.licence_expiry && s.licence_expiry < shift.ends_at.slice(0, 10)) reason = "licence";
      else if (mine.some((w) => new Date(w.starts_at) < end && new Date(w.ends_at) > start)) reason = "onShift";
      else if (
        s.employment_type === "locum" &&
        !((avail.data ?? []) as WorkedShift[]).some(
          (a) => a.staff_id === s.id && new Date(a.starts_at) <= start && new Date(a.ends_at) >= end
        )
      )
        reason = "locum";
      else {
        const hours = mine
          .filter((w) => new Date(w.starts_at) >= week && new Date(w.starts_at) < weekEnd)
          .reduce((sum, w) => sum + (new Date(w.ends_at).getTime() - new Date(w.starts_at).getTime()) / HOUR, 0);
        if (hours + shiftHours > s.max_hours_week) reason = "hours";
      }
      return { fullName: s.full_name, reason };
    });

  return { candidates, hidden };
}

export async function offersFor(supabase: SupabaseClient, shiftId: string): Promise<Offer[]> {
  const { data, error } = await supabase
    .from("cover_offers")
    .select("id, staff_id, sent_at, response")
    .eq("shift_id", shiftId)
    .order("sent_at");
  if (error) throw new Error("Could not load cover offers");
  return ((data ?? []) as { id: string; staff_id: string; sent_at: string; response: string | null }[]).map((o) => ({
    id: o.id,
    staffId: o.staff_id,
    sentAt: o.sent_at,
    response: o.response,
  }));
}
