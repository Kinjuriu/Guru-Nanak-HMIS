import { formatDate, formatTime, formatWeekday, nairobiDay } from "@/lib/front-desk/format";
import { fill, type Copy } from "./copy";

const DAY = 86_400_000;

// Whole Nairobi calendar days from `now` to `value` (negative in the past).
function dayOffset(value: Date, now: Date): number {
  return Math.round((Date.parse(nairobiDay(value)) - Date.parse(nairobiDay(now))) / DAY);
}

const nairobiHour = (value: Date) => Number(formatTime(value, "en").slice(0, 2));

export function dayLabel(value: Date, now: Date, locale: string, c: Copy): string {
  const offset = dayOffset(value, now);
  if (offset === 0) return nairobiHour(value) >= 17 ? c.tonight : c.today;
  if (offset === 1) return c.tomorrow;
  return `${formatWeekday(value, locale)} ${formatDate(value, locale)}`;
}

export function shiftWhen(startsAt: string, endsAt: string, now: Date, locale: string, c: Copy): string {
  const start = new Date(startsAt);
  return fill(c.timeRange, {
    day: dayLabel(start, now, locale, c),
    start: formatTime(start, locale),
    end: formatTime(new Date(endsAt), locale),
  });
}

export function pastLabel(value: string, now: Date, locale: string, c: Copy): string {
  const at = new Date(value);
  const offset = dayOffset(at, now);
  if (offset === 0) return `${c.today} ${formatTime(at, locale)}`;
  if (offset === -1) return `${c.yesterday} ${formatTime(at, locale)}`;
  return fill(c.daysAgo, { days: -offset });
}
