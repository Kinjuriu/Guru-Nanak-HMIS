import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppointmentStatus, BoardAppointment, DoctorShift } from "./board";
import { shortName } from "./board";
import { nairobiDay } from "./format";
import { getSetting, staffNames } from "./queries";

export interface BoardService {
  id: string;
  label: string;
  kind: string;
}

export interface BoardData {
  day: string;
  services: BoardService[];
  filterId: string | null;
  open: string;
  close: string;
  minutes: number;
  appointments: BoardAppointment[];
  shifts: DoctorShift[];
  doctorNames: Map<string, string>;
  shiftsUnavailable: boolean;
}

interface AppointmentRow {
  id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  priority: string;
  channel: string;
  checked_in_at: string | null;
  staff_id: string | null;
  service_id: string;
  patients: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null;
}

const BOARD_KINDS = ["outpatient", "lab", "imaging"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function loadBoard(
  supabase: SupabaseClient,
  now: Date,
  requestedService: string | null,
  locale: string
): Promise<BoardData> {
  const day = nairobiDay(now);
  const dayStart = new Date(`${day}T00:00:00+03:00`);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);

  const [hours, minutesSetting, serviceResult] = await Promise.all([
    getSetting<{ open?: string; close?: string }>(supabase, "outpatient_hours", {}),
    getSetting<number>(supabase, "appointment_minutes", 30),
    supabase.from("services").select("id, kind, name_en, name_sw").in("kind", BOARD_KINDS).order("name_en"),
  ]);
  if (serviceResult.error) throw new Error("Could not load services");
  const open = typeof hours.open === "string" && TIME.test(hours.open) ? hours.open : "08:00";
  const close = typeof hours.close === "string" && TIME.test(hours.close) ? hours.close : "18:00";
  const raw = Number(minutesSetting);
  const minutes = Number.isInteger(raw) && raw >= 5 && raw <= 240 ? raw : 30;

  const services: BoardService[] = (serviceResult.data ?? []).map((s) => ({
    id: s.id as string,
    kind: s.kind as string,
    label: (locale === "sw" ? s.name_sw : s.name_en) as string,
  }));
  const serviceName = new Map(services.map((s) => [s.id, s.label]));
  const filterId = services.some((s) => s.id === requestedService) ? requestedService : null;
  const inScope = filterId ? services.filter((s) => s.id === filterId) : services;

  let query = supabase
    .from("appointments")
    .select("id, starts_at, ends_at, status, priority, channel, checked_in_at, staff_id, service_id, patients(first_name, last_name)")
    .gte("starts_at", dayStart.toISOString())
    .lt("starts_at", dayEnd.toISOString())
    .neq("status", "cancelled")
    .order("starts_at");
  if (filterId) query = query.eq("service_id", filterId);
  const { data: apptData, error: apptError } = await query;
  if (apptError) throw new Error("Could not load appointments");

  const appointments: BoardAppointment[] = ((apptData ?? []) as AppointmentRow[])
    .filter((a) => serviceName.has(a.service_id))
    .map((a) => {
      const p = Array.isArray(a.patients) ? a.patients[0] : a.patients;
      return {
        id: a.id,
        patientName: p ? shortName(p.first_name, p.last_name) : "",
        serviceId: a.service_id,
        serviceName: serviceName.get(a.service_id) ?? "",
        staffId: a.staff_id,
        startsAt: new Date(a.starts_at),
        endsAt: new Date(a.ends_at),
        status: a.status,
        emergency: a.priority === "emergency",
        walkIn: a.channel === "walk_in",
        checkedInAt: a.checked_in_at ? new Date(a.checked_in_at) : null,
      };
    });

  let shiftsUnavailable = false;
  const shiftLists = await Promise.all(
    inScope.map(async (service) => {
      const { data, error } = await supabase.rpc("bookable_doctors", {
        p_service: service.id,
        p_from: dayStart.toISOString(),
        p_days: 1,
      });
      if (error) {
        if (["PGRST202", "42883", "42501"].includes(error.code ?? "")) {
          shiftsUnavailable = true;
          return [];
        }
        throw new Error("Could not load doctors' shifts");
      }
      return ((data ?? []) as { staff_id: string; full_name: string; starts_at: string; ends_at: string }[]).map(
        (r): DoctorShift => ({
          staffId: r.staff_id,
          name: r.full_name,
          serviceId: service.id,
          serviceName: service.label,
          bookable: service.kind === "outpatient",
          startsAt: new Date(r.starts_at),
          endsAt: new Date(r.ends_at),
        })
      );
    })
  );
  const shifts = shiftLists.flat();

  const doctorNames = new Map(shifts.map((s) => [s.staffId, s.name]));
  const missing = [...new Set(appointments.map((a) => a.staffId).filter((id): id is string => !!id && !doctorNames.has(id)))];
  for (const [id, name] of await staffNames(supabase, missing)) doctorNames.set(id, name);

  return { day, services, filterId, open, close, minutes, appointments, shifts, doctorNames, shiftsUnavailable };
}
