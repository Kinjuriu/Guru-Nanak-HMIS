import type { SupabaseClient } from "@supabase/supabase-js";
import { computeFreeSlots, type BusyWindow, type ShiftWindow, type Slot } from "./slots";

export interface Doctor {
  id: string;
  name: string;
}

export interface Availability {
  doctors: Doctor[];
  slots: Map<string, Slot[]>;
}

// Thrown when the database does not (yet) let the front desk read doctors' shifts.
export class BookingUnavailable extends Error {}

interface BookableRow {
  staff_id: string;
  full_name: string;
  starts_at: string;
  ends_at: string;
}

const MISSING_OR_DENIED = ["PGRST202", "42883", "42501"];

export async function loadAvailability(
  supabase: SupabaseClient,
  serviceId: string,
  now: Date,
  minutes: number,
  perDoctor: number
): Promise<Availability> {
  const days = 7;
  const horizon = new Date(now.getTime() + days * 86_400_000);
  const { data, error } = await supabase.rpc("bookable_doctors", {
    p_service: serviceId,
    p_from: now.toISOString(),
    p_days: days,
  });
  if (error) {
    if (error.code && MISSING_OR_DENIED.includes(error.code)) throw new BookingUnavailable();
    throw new Error("Could not load doctors' shifts");
  }
  const rows = (data ?? []) as BookableRow[];
  if (rows.length === 0) return { doctors: [], slots: new Map() };

  const doctors = [...new Map(rows.map((r) => [r.staff_id, { id: r.staff_id, name: r.full_name }])).values()].sort(
    (a, b) => a.name.localeCompare(b.name)
  );

  const { data: busyData, error: busyError } = await supabase
    .from("appointments")
    .select("staff_id, starts_at, ends_at")
    .in("staff_id", doctors.map((d) => d.id))
    .lt("starts_at", horizon.toISOString())
    .gt("ends_at", now.toISOString())
    .not("status", "in", "(cancelled,no_show)");
  if (busyError) throw new Error("Could not load appointments");

  const shifts: ShiftWindow[] = rows.map((r) => ({
    staffId: r.staff_id,
    startsAt: new Date(r.starts_at),
    endsAt: new Date(r.ends_at),
  }));
  const busy: BusyWindow[] = ((busyData ?? []) as { staff_id: string; starts_at: string; ends_at: string }[]).map(
    (b) => ({ staffId: b.staff_id, startsAt: new Date(b.starts_at), endsAt: new Date(b.ends_at) })
  );
  return { doctors, slots: computeFreeSlots({ shifts, busy, now, minutes, perDoctor }) };
}
