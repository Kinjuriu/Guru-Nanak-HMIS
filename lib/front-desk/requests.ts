import { nairobiDay } from "./format";
import { nameSimilarity } from "./names";

export const SERVICE_CODES = ["GEN", "PAED", "MAT", "CAS", "LAB", "IMG", "PHARM", "UNKNOWN"] as const;
export const BOOKABLE_CODES = ["GEN", "PAED", "MAT", "CAS"] as const;
const FOR_WHOM = ["self", "child", "parent", "spouse", "other"] as const;
const LANGUAGES = ["en", "sw", "mixed"] as const;
const KEYS = ["service_code", "preferred_day", "preferred_time", "for_whom", "patient_name", "reason", "urgent", "language", "confidence"];

export interface Reading {
  service_code: (typeof SERVICE_CODES)[number];
  preferred_day: string | null;
  preferred_time: string;
  for_whom: (typeof FOR_WHOM)[number];
  patient_name: string | null;
  reason: string | null;
  urgent: boolean;
  language: (typeof LANGUAGES)[number];
  confidence: number;
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);
const textOrNull = (value: unknown) => value === null || typeof value === "string";

function validDay(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function validTime(value: unknown): boolean {
  return (
    typeof value === "string" &&
    (["morning", "afternoon", "evening", "any"].includes(value) || /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
  );
}

// A reading is only trusted when it has exactly the prompt file's output shape.
export function parseReading(value: unknown): Reading | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const keys = Object.keys(r);
  if (keys.length !== KEYS.length || !KEYS.every((k) => keys.includes(k))) return null;
  const ok =
    oneOf(SERVICE_CODES, r.service_code) &&
    validDay(r.preferred_day) &&
    validTime(r.preferred_time) &&
    oneOf(FOR_WHOM, r.for_whom) &&
    textOrNull(r.patient_name) &&
    textOrNull(r.reason) &&
    typeof r.urgent === "boolean" &&
    oneOf(LANGUAGES, r.language) &&
    typeof r.confidence === "number" &&
    r.confidence >= 0 &&
    r.confidence <= 1;
  return ok ? (r as unknown as Reading) : null;
}

export function bookableCode(reading: Reading): (typeof BOOKABLE_CODES)[number] | null {
  return oneOf(BOOKABLE_CODES, reading.service_code) ? reading.service_code : null;
}

export interface SlotOption {
  value: string;
  startsAt: Date;
}

function nairobiMinutes(d: Date): number {
  return ((d.getUTCHours() + 3) % 24) * 60 + d.getUTCMinutes();
}

function fitsTime(d: Date, preferredTime: string): boolean {
  const m = nairobiMinutes(d);
  if (preferredTime === "morning") return m < 12 * 60;
  if (preferredTime === "afternoon") return m >= 12 * 60 && m < 16 * 60;
  if (preferredTime === "evening") return m >= 16 * 60;
  const exact = /^(\d{2}):(\d{2})$/.exec(preferredTime);
  if (exact) return m >= Number(exact[1]) * 60 + Number(exact[2]);
  return true;
}

// Slots must already be free and in the future, sorted by start time.
export function suggestSlot(slots: SlotOption[], preferredDay: string | null, preferredTime: string): SlotOption | null {
  if (slots.length === 0) return null;
  if (preferredDay) {
    const onDay = slots.filter((s) => nairobiDay(s.startsAt) === preferredDay);
    if (onDay.length > 0) return onDay.find((s) => fitsTime(s.startsAt, preferredTime)) ?? onDay[0];
  }
  return slots.find((s) => fitsTime(s.startsAt, preferredTime)) ?? slots[0];
}

export interface PatientCandidate {
  id: string;
  name: string;
  isChild: boolean;
  ownPhone: boolean;
}

export function pickPatient(candidates: PatientCandidate[], reading: Reading): string | null {
  if (reading.patient_name) {
    const scored = candidates
      .map((c) => ({ id: c.id, score: nameSimilarity(c.name, reading.patient_name ?? "") }))
      .filter((c) => c.score >= 0.6)
      .sort((a, b) => b.score - a.score);
    if (scored.length === 1 || (scored.length > 1 && scored[0].score > scored[1].score)) return scored[0].id;
    return null;
  }
  const pool =
    reading.for_whom === "child"
      ? candidates.filter((c) => c.isChild)
      : reading.for_whom === "self"
        ? candidates.filter((c) => c.ownPhone && !c.isChild)
        : [];
  return pool.length === 1 ? pool[0].id : null;
}
