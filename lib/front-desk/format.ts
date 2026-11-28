import { NAIROBI_TZ } from "../demo-clock";

export function localeTag(locale: string): string {
  return locale === "sw" ? "sw-KE" : "en-GB";
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

export function formatDate(value: string | Date, locale: string): string {
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: dateOnly ? "UTC" : NAIROBI_TZ,
  }).format(typeof value === "string" ? (dateOnly ? parseDateOnly(value) : new Date(value)) : value);
}

export function formatTime(value: Date, locale: string): string {
  return new Intl.DateTimeFormat(localeTag(locale), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: NAIROBI_TZ,
  }).format(value);
}

export function formatWeekday(value: Date, locale: string): string {
  return new Intl.DateTimeFormat(localeTag(locale), { weekday: "short", timeZone: NAIROBI_TZ }).format(value);
}

export function nairobiDay(value: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: NAIROBI_TZ }).format(value);
}

export function ageYears(dateOfBirth: string, now: Date): number {
  const dob = parseDateOnly(dateOfBirth);
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function maskNationalId(value: string | null): string | null {
  if (!value) return null;
  return value.length <= 4 ? "****" : `${value.slice(0, 4)}****`;
}
