export type AppointmentStatus =
  | "requested"
  | "confirmed"
  | "checked_in"
  | "in_service"
  | "done"
  | "no_show"
  | "cancelled";

export interface BoardAppointment {
  id: string;
  patientName: string;
  serviceId: string;
  serviceName: string;
  staffId: string | null;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  emergency: boolean;
  walkIn: boolean;
  checkedInAt: Date | null;
}

export interface DoctorShift {
  staffId: string;
  name: string;
  serviceId: string;
  serviceName: string;
  bookable: boolean;
  startsAt: Date;
  endsAt: Date;
}

export interface Column {
  key: string;
  kind: "doctor" | "service";
  serviceId: string;
  serviceName: string;
  staffId: string | null;
  doctorName: string | null;
}

export type Cell =
  | { kind: "appointments"; items: BoardAppointment[] }
  | { kind: "busy" }
  | { kind: "free"; bookable: boolean; slot: string; serviceId: string }
  | { kind: "off" };

const MINUTE = 60_000;
const HIDDEN: AppointmentStatus[] = ["cancelled"];
const NOT_BLOCKING: AppointmentStatus[] = ["cancelled", "no_show"];

export function shortName(first: string, last: string): string {
  const initial = first.trim().charAt(0);
  return initial ? `${initial}. ${last.trim()}` : last.trim();
}

// Rows run from opening to closing time on the given Nairobi day (UTC+3, no DST).
export function slotRows(day: string, open: string, close: string, minutes: number): Date[] {
  const start = new Date(`${day}T${open}:00+03:00`).getTime();
  const end = new Date(`${day}T${close}:00+03:00`).getTime();
  const rows: Date[] = [];
  for (let t = start; t + minutes * MINUTE <= end; t += minutes * MINUTE) rows.push(new Date(t));
  return rows;
}

function rowIndex(rows: Date[], at: Date, minutes: number): number {
  if (rows.length === 0) return -1;
  const first = rows[0].getTime();
  const index = Math.floor((at.getTime() - first) / (minutes * MINUTE));
  return Math.min(Math.max(index, 0), rows.length - 1);
}

export function buildGrid({
  rows,
  minutes,
  appointments,
  shifts,
  doctorNames,
  now,
}: {
  rows: Date[];
  minutes: number;
  appointments: BoardAppointment[];
  shifts: DoctorShift[];
  doctorNames: Map<string, string>;
  now: Date;
}): { columns: Column[]; cells: Cell[][] } {
  const visible = appointments.filter((a) => !HIDDEN.includes(a.status));
  const columns: Column[] = [];
  const seenDoctors = new Set<string>();
  for (const s of [...shifts].sort((a, b) => a.serviceName.localeCompare(b.serviceName) || a.name.localeCompare(b.name))) {
    if (seenDoctors.has(s.staffId)) continue;
    seenDoctors.add(s.staffId);
    columns.push({ key: `d:${s.staffId}`, kind: "doctor", serviceId: s.serviceId, serviceName: s.serviceName, staffId: s.staffId, doctorName: s.name });
  }
  for (const a of visible) {
    if (a.staffId && !seenDoctors.has(a.staffId)) {
      seenDoctors.add(a.staffId);
      columns.push({ key: `d:${a.staffId}`, kind: "doctor", serviceId: a.serviceId, serviceName: a.serviceName, staffId: a.staffId, doctorName: doctorNames.get(a.staffId) ?? null });
    }
  }
  const unassignedServices = new Map<string, string>();
  for (const a of visible) if (!a.staffId) unassignedServices.set(a.serviceId, a.serviceName);
  for (const [serviceId, serviceName] of [...unassignedServices].sort((a, b) => a[1].localeCompare(b[1]))) {
    columns.push({ key: `s:${serviceId}`, kind: "service", serviceId, serviceName, staffId: null, doctorName: null });
  }

  const cells: Cell[][] = rows.map(() => columns.map(() => ({ kind: "off" }) as Cell));
  const placed = rows.map(() => columns.map(() => [] as BoardAppointment[]));
  for (const a of visible) {
    const col = columns.findIndex((c) => (a.staffId ? c.staffId === a.staffId : c.kind === "service" && c.serviceId === a.serviceId));
    const row = rowIndex(rows, a.startsAt, minutes);
    if (col >= 0 && row >= 0) placed[row][col].push(a);
  }

  rows.forEach((rowStart, r) => {
    const start = rowStart.getTime();
    const end = start + minutes * MINUTE;
    columns.forEach((column, c) => {
      const items = placed[r][c].sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime());
      if (items.length > 0) {
        cells[r][c] = { kind: "appointments", items };
        return;
      }
      if (column.kind !== "doctor" || !column.staffId) return;
      const shift = shifts.find((s) => s.staffId === column.staffId && s.startsAt.getTime() <= start && s.endsAt.getTime() >= end);
      if (!shift) return;
      const busy = visible.some(
        (a) => a.staffId === column.staffId && !NOT_BLOCKING.includes(a.status) && a.startsAt.getTime() < end && a.endsAt.getTime() > start
      );
      cells[r][c] = busy
        ? { kind: "busy" }
        : {
            kind: "free",
            bookable: shift.bookable && start >= now.getTime(),
            slot: `${column.staffId}|${rowStart.toISOString()}`,
            serviceId: shift.serviceId,
          };
    });
  });
  return { columns, cells };
}

export interface StripItem {
  id: string;
  name: string;
  serviceName: string;
  state: "emergency" | "waiting" | "inService";
  minutes: number | null;
}

export function stripStats(appointments: BoardAppointment[], now: Date) {
  const present = appointments.filter((a) => a.status === "checked_in" || a.status === "in_service");
  const waiting = present.filter((a) => a.status === "checked_in");
  const waitMinutes = (a: BoardAppointment) =>
    a.checkedInAt && a.checkedInAt.getTime() <= now.getTime() ? Math.floor((now.getTime() - a.checkedInAt.getTime()) / MINUTE) : null;
  const measured = waiting.map(waitMinutes).filter((m): m is number => m !== null);
  const avgWait = measured.length > 0 ? Math.round(measured.reduce((s, m) => s + m, 0) / measured.length) : null;

  const item = (a: BoardAppointment): StripItem => ({
    id: a.id,
    name: a.patientName,
    serviceName: a.serviceName,
    state: a.emergency ? "emergency" : a.status === "checked_in" ? "waiting" : "inService",
    minutes: a.status === "checked_in" ? waitMinutes(a) : null,
  });
  const order = { emergency: 0, waiting: 1, inService: 2 };
  const list = present
    .map(item)
    .sort((x, y) => order[x.state] - order[y.state] || (y.minutes ?? -1) - (x.minutes ?? -1));
  return { active: present.length, waiting: waiting.length, avgWait, list };
}

export interface Arrival {
  id: string;
  name: string;
  startsAt: Date;
  where: string;
  arrived: boolean;
}

export function nextArrivals(appointments: BoardAppointment[], doctorNames: Map<string, string>, now: Date, windowMinutes = 60): Arrival[] {
  const from = now.getTime();
  const to = from + windowMinutes * MINUTE;
  return appointments
    .filter((a) => ["confirmed", "checked_in", "in_service"].includes(a.status))
    .filter((a) => a.startsAt.getTime() >= from && a.startsAt.getTime() < to)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((a) => ({
      id: a.id,
      name: a.patientName,
      startsAt: a.startsAt,
      where: (a.staffId && doctorNames.get(a.staffId)) || a.serviceName,
      arrived: a.status !== "confirmed",
    }));
}

export function doctorsFreeNow(shifts: DoctorShift[], appointments: BoardAppointment[], now: Date): string[] {
  const t = now.getTime();
  const busy = new Set(appointments.filter((a) => a.status === "in_service" && a.staffId).map((a) => a.staffId));
  const names = new Map<string, string>();
  for (const s of shifts) {
    if (s.startsAt.getTime() <= t && s.endsAt.getTime() > t && !busy.has(s.staffId)) names.set(s.staffId, s.name);
  }
  return [...names.values()].sort();
}

export function waitingWalkIns(appointments: BoardAppointment[]): number {
  return appointments.filter((a) => a.status === "checked_in" && a.walkIn && !a.staffId).length;
}
