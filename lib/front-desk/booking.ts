import type { SupabaseClient } from "@supabase/supabase-js";
import { demoNow } from "@/lib/demo-clock";
import { loadAvailability } from "./availability";
import { getSetting } from "./queries";

// Server-only helpers shared by the F1 booking action and the request inbox.
// Not a "use server" module: nothing here is callable from the browser, so
// every caller must check the role first.

export async function audit(
  supabase: SupabaseClient,
  staffId: string,
  action: string,
  table: string,
  recordId: string,
  detail: string
): Promise<boolean> {
  const { error } = await supabase
    .from("audit_log")
    .insert({ staff_id: staffId, action, table_name: table, record_id: recordId, detail });
  return !error;
}

export async function appointmentMinutes(supabase: SupabaseClient): Promise<number> {
  const value = Number(await getSetting<number>(supabase, "appointment_minutes", 30));
  return Number.isFinite(value) && value > 0 ? value : 30;
}

export async function hasConflict(
  supabase: SupabaseClient,
  staffId: string,
  start: Date,
  end: Date
): Promise<boolean> {
  const { data, error } = await supabase
    .from("appointments")
    .select("id")
    .eq("staff_id", staffId)
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString())
    .not("status", "in", "(cancelled,no_show)")
    .limit(1);
  if (error) throw new Error("Could not check for conflicts");
  return (data ?? []).length > 0;
}

export async function outpatientService(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("services").select("id").eq("id", id).eq("kind", "outpatient").maybeSingle();
  if (error) throw new Error("Could not load the service");
  return Boolean(data);
}

export async function patientExists(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("patients").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the patient");
  return Boolean(data);
}

export type CreateResult = { id: string } | { error: "invalid" | "slotTaken" };

export async function createAppointmentForSlot(
  supabase: SupabaseClient,
  input: { patientId: string; serviceId: string; doctorId: string; start: Date; channel: "phone" | "whatsapp" | "online" }
): Promise<CreateResult> {
  if (!(await outpatientService(supabase, input.serviceId)) || !(await patientExists(supabase, input.patientId))) {
    return { error: "invalid" };
  }
  const minutes = await appointmentMinutes(supabase);
  const end = new Date(input.start.getTime() + minutes * 60_000);
  const free = await loadAvailability(supabase, input.serviceId, demoNow(), minutes, Infinity);
  const stillFree = (free.slots.get(input.doctorId) ?? []).some((s) => s.startsAt.getTime() === input.start.getTime());
  if (!stillFree || (await hasConflict(supabase, input.doctorId, input.start, end))) return { error: "slotTaken" };

  const { data, error } = await supabase
    .from("appointments")
    .insert({
      patient_id: input.patientId,
      service_id: input.serviceId,
      staff_id: input.doctorId,
      starts_at: input.start.toISOString(),
      ends_at: end.toISOString(),
      status: "confirmed",
      channel: input.channel,
      priority: "normal",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Could not create the appointment");
  return { id: data.id as string };
}
