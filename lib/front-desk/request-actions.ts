"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { BookingReadFailure, bookingRequestMessage, readBookingRequest as readWithClaude } from "@/lib/ai/booking-request";
import { createClient } from "@/lib/supabase/server";
import { NAIROBI_TZ, demoNow } from "@/lib/demo-clock";
import { BookingUnavailable } from "./availability";
import { audit, createAppointmentForSlot } from "./booking";
import { nairobiDay } from "./format";
import { isUuid } from "./ids";
import { phoneCandidates } from "./requests-data";
import { bookableCode, parseReading } from "./requests";

export type InboxState = { error: string } | undefined;

const BOARD = "/front-desk/appointments";
const CHANNELS = ["phone", "whatsapp", "online"] as const;

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function failed(error: unknown): InboxState {
  if (error instanceof BookingUnavailable) return { error: "notBookable" };
  console.error("Inbox action failed:", error instanceof Error ? error.message : "unknown error");
  return { error: "unexpected" };
}

export async function readBookingRequest(_previous: InboxState, formData: FormData): Promise<InboxState> {
  await requireRole(["front_desk"]);
  const supabase = await createClient();
  const id = text(formData, "request");
  if (!isUuid(id)) return { error: "invalid" };
  try {
    const { data: request, error } = await supabase
      .from("booking_requests")
      .select("id, status, channel, raw_text")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error("Could not load the request");
    if (!request || request.status !== "new") return { error: "alreadyHandled" };
    const now = demoNow();
    const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: NAIROBI_TZ }).format(now);
    let reading;
    try {
      reading = await readWithClaude(bookingRequestMessage({ weekday, date: nairobiDay(now) }, request.channel as string, request.raw_text as string));
    } catch (e) {
      if (e instanceof BookingReadFailure) return { error: e.code === "declined" ? "declined" : "claudeFailed" };
      throw e;
    }
    const { error: saveError } = await supabase.from("booking_requests").update({ parsed: reading }).eq("id", id).eq("status", "new");
    if (saveError) throw new Error("Could not save the reading");
  } catch (error) {
    return failed(error);
  }
  revalidatePath(BOARD);
  return undefined;
}

export async function confirmBookingRequest(_previous: InboxState, formData: FormData): Promise<InboxState> {
  const profile = await requireRole(["front_desk"]);
  const supabase = await createClient();
  const id = text(formData, "request");
  const patientId = text(formData, "patient");
  const slot = text(formData, "slot");
  if (!isUuid(id)) return { error: "invalid" };
  if (!patientId) return { error: "selectPatient" };
  if (!slot) return { error: "selectSlot" };
  const [doctorId, startIso] = slot.split("|");
  const start = new Date(startIso ?? "");
  if (!isUuid(patientId) || !isUuid(doctorId) || Number.isNaN(start.getTime())) return { error: "invalid" };

  try {
    const { data: request, error } = await supabase
      .from("booking_requests")
      .select("id, status, channel, from_phone, parsed")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error("Could not load the request");
    if (!request || request.status !== "new") return { error: "alreadyHandled" };
    const reading = parseReading(request.parsed);
    const code = reading ? bookableCode(reading) : null;
    if (!code) return { error: "notBookable" };
    const { data: service, error: serviceError } = await supabase.from("services").select("id").eq("code", code).maybeSingle();
    if (serviceError || !service) throw new Error("Could not load the service");

    const linked = await phoneCandidates(supabase, request.from_phone as string | null, demoNow());
    if (!linked.some((c) => c.id === patientId)) return { error: "notLinked" };
    const channel = CHANNELS.find((c) => c === request.channel) ?? "phone";

    const created = await createAppointmentForSlot(supabase, { patientId, serviceId: service.id as string, doctorId, start, channel });
    if ("error" in created) return { error: created.error };

    const { data: claimed, error: claimError } = await supabase
      .from("booking_requests")
      .update({
        status: "confirmed",
        handled_by: profile.staffId,
        appointment_id: created.id,
        matched_patient: patientId,
        suggested_slot: start.toISOString(),
      })
      .eq("id", id)
      .eq("status", "new")
      .select("id");
    if (claimError || !claimed || claimed.length === 0) {
      // Someone else handled the request meanwhile: undo this booking.
      await supabase.from("appointments").delete().eq("id", created.id);
      if (claimError) throw new Error("Could not update the request");
      return { error: "alreadyHandled" };
    }
    const ok =
      (await audit(supabase, profile.staffId, "create", "appointments", created.id, `booked from ${channel} request; sms simulated`)) &&
      (await audit(supabase, profile.staffId, "update", "booking_requests", id, "confirmed"));
    if (!ok) throw new Error("Could not write the audit entry");
  } catch (error) {
    return failed(error);
  }
  redirect(`${BOARD}?${new URLSearchParams({ confirmed: id }).toString()}`);
}

export async function closeBookingRequest(_previous: InboxState, formData: FormData): Promise<InboxState> {
  const profile = await requireRole(["front_desk"]);
  const supabase = await createClient();
  const id = text(formData, "request");
  if (!isUuid(id)) return { error: "invalid" };
  if (text(formData, "sure") !== "yes") return { error: "confirmRequired" };
  try {
    const { data, error } = await supabase
      .from("booking_requests")
      .update({ status: "rejected", handled_by: profile.staffId })
      .eq("id", id)
      .eq("status", "new")
      .select("id");
    if (error) throw new Error("Could not close the request");
    if (!data || data.length === 0) return { error: "alreadyHandled" };
    if (!(await audit(supabase, profile.staffId, "update", "booking_requests", id, "closed without booking"))) {
      throw new Error("Could not write the audit entry");
    }
  } catch (error) {
    return failed(error);
  }
  revalidatePath(BOARD);
  return undefined;
}
