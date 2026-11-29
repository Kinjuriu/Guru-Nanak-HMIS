import type { SupabaseClient } from "@supabase/supabase-js";
import { BookingUnavailable, loadAvailability } from "./availability";
import { appointmentMinutes } from "./booking";
import { ageYears, formatTime, formatWeekday, nairobiDay } from "./format";
import { searchByPhone } from "./queries";
import { bookableCode, parseReading, pickPatient, suggestSlot, type PatientCandidate, type Reading, type SlotOption } from "./requests";
import { fullName } from "./types";

export interface Candidate extends PatientCandidate {
  hospitalNumber: string;
  relationship: string | null;
}

export interface SlotChoiceGroup {
  doctorId: string;
  name: string;
  slots: { value: string; label: string }[];
}

export interface InboxRequest {
  id: string;
  receivedAt: string;
  channel: string;
  language: "en" | "sw";
  rawText: string;
  fromPhone: string | null;
  reading: Reading | null;
  candidates: Candidate[];
  preselectPatient: string | null;
  serviceId: string | null;
  slotGroups: SlotChoiceGroup[];
  suggested: string | null;
  bookingNote: "notBookable" | "noSlots" | "unavailable" | null;
}

interface RequestRow {
  id: string;
  received_at: string;
  channel: string;
  language: "en" | "sw";
  raw_text: string;
  from_phone: string | null;
  parsed: unknown;
}

export async function phoneCandidates(supabase: SupabaseClient, phone: string | null, now: Date): Promise<Candidate[]> {
  if (!phone) return [];
  const { rows } = await searchByPhone(supabase, phone, now);
  return rows.map((r) => ({
    id: r.patient.id,
    name: fullName(r.patient),
    hospitalNumber: r.patient.hospital_number,
    isChild: ageYears(r.patient.date_of_birth, now) < 18,
    ownPhone: r.link.kind === "own",
    relationship: r.link.kind === "guardian" ? r.link.relationship : null,
  }));
}

export async function loadInbox(supabase: SupabaseClient, now: Date, locale: string, todayWord: string): Promise<InboxRequest[]> {
  const { data, error } = await supabase
    .from("booking_requests")
    .select("id, received_at, channel, language, raw_text, from_phone, parsed")
    .eq("status", "new")
    .order("received_at");
  if (error) throw new Error("Could not load booking requests");

  const { data: services, error: serviceError } = await supabase.from("services").select("id, code").eq("kind", "outpatient");
  if (serviceError) throw new Error("Could not load services");
  const serviceByCode = new Map((services ?? []).map((s) => [s.code as string, s.id as string]));
  const minutes = await appointmentMinutes(supabase);
  type Loaded = { slots: SlotOption[]; names: Map<string, string> } | "unavailable";
  const availability = new Map<string, Promise<Loaded>>();
  const loadFor = (serviceId: string): Promise<Loaded> => {
    if (!availability.has(serviceId)) {
      availability.set(
        serviceId,
        loadAvailability(supabase, serviceId, now, minutes, Infinity)
          .then((a) => ({
            names: new Map(a.doctors.map((d) => [d.id, d.name])),
            slots: [...a.slots.entries()]
              .flatMap(([doctorId, list]) => list.map((s) => ({ value: `${doctorId}|${s.startsAt.toISOString()}`, startsAt: s.startsAt })))
              .sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime()),
          }))
          .catch((e) => {
            if (e instanceof BookingUnavailable) return "unavailable" as const;
            throw e;
          })
      );
    }
    return availability.get(serviceId)!;
  };

  const items = await Promise.all(
    ((data ?? []) as RequestRow[]).map(async (row): Promise<InboxRequest> => {
      const reading = parseReading(row.parsed);
      const candidates = await phoneCandidates(supabase, row.from_phone, now);
      const base: InboxRequest = {
        id: row.id,
        receivedAt: row.received_at,
        channel: row.channel,
        language: row.language,
        rawText: row.raw_text,
        fromPhone: row.from_phone,
        reading,
        candidates,
        preselectPatient: reading ? pickPatient(candidates, reading) : null,
        serviceId: null,
        slotGroups: [],
        suggested: null,
        bookingNote: null,
      };
      if (!reading) return base;
      const code = bookableCode(reading);
      const serviceId = code ? serviceByCode.get(code) ?? null : null;
      if (!serviceId) return { ...base, bookingNote: "notBookable" };
      const loaded = await loadFor(serviceId);
      if (loaded === "unavailable") return { ...base, serviceId, bookingNote: "unavailable" };
      const suggestion = suggestSlot(loaded.slots, reading.preferred_day, reading.preferred_time);
      if (!suggestion) return { ...base, serviceId, bookingNote: "noSlots" };

      const day = nairobiDay(suggestion.startsAt);
      const today = nairobiDay(now);
      const byDoctor = new Map<string, { value: string; label: string }[]>();
      for (const s of loaded.slots) {
        if (nairobiDay(s.startsAt) !== day) continue;
        const doctorId = s.value.split("|")[0];
        const list = byDoctor.get(doctorId) ?? [];
        if (list.length < 4 || s.value === suggestion.value) {
          list.push({ value: s.value, label: `${day === today ? todayWord : formatWeekday(s.startsAt, locale)} ${formatTime(s.startsAt, locale)}` });
        }
        byDoctor.set(doctorId, list);
      }
      const slotGroups = [...byDoctor.entries()].map(([doctorId, list]) => ({ doctorId, name: loaded.names.get(doctorId) ?? "", slots: list }));
      return { ...base, serviceId, slotGroups, suggested: suggestion.value };
    })
  );
  return items.sort((a, b) => Number(b.reading?.urgent ?? false) - Number(a.reading?.urgent ?? false));
}
