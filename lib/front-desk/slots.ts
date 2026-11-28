export interface ShiftWindow {
  staffId: string;
  startsAt: Date;
  endsAt: Date;
}

export interface BusyWindow {
  staffId: string;
  startsAt: Date;
  endsAt: Date;
}

export interface Slot {
  staffId: string;
  startsAt: Date;
  endsAt: Date;
}

interface Options {
  shifts: ShiftWindow[];
  busy: BusyWindow[];
  now: Date;
  minutes: number;
  horizonDays?: number;
  perDoctor?: number;
}

export function computeFreeSlots({
  shifts,
  busy,
  now,
  minutes,
  horizonDays = 7,
  perDoctor = Infinity,
}: Options): Map<string, Slot[]> {
  const step = minutes * 60_000;
  const horizon = now.getTime() + horizonDays * 86_400_000;
  const result = new Map<string, Slot[]>();

  for (const shift of shifts) {
    const start = shift.startsAt.getTime();
    const end = shift.endsAt.getTime();
    const firstIndex = Math.max(0, Math.ceil((now.getTime() - start) / step));
    for (let s = start + firstIndex * step; s + step <= end && s < horizon; s += step) {
      const e = s + step;
      const taken = busy.some(
        (b) => b.staffId === shift.staffId && b.startsAt.getTime() < e && b.endsAt.getTime() > s
      );
      if (taken) continue;
      const list = result.get(shift.staffId) ?? [];
      list.push({ staffId: shift.staffId, startsAt: new Date(s), endsAt: new Date(e) });
      result.set(shift.staffId, list);
    }
  }

  for (const [staffId, list] of result) {
    list.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const unique = list.filter((slot, i) => i === 0 || slot.startsAt.getTime() !== list[i - 1].startsAt.getTime());
    result.set(staffId, unique.slice(0, perDoctor));
  }
  return result;
}
