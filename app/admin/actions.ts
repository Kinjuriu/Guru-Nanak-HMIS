"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";
import { loadRoles, loadSettings, settingRows, SLOT_MINUTES, WEEKDAYS, type Settings } from "./queries";

export type AdminError = "failed" | "invalid" | "ownRole" | "auditFailed";
export type AdminState = { error: AdminError } | { ok: "saved" | "unchanged" } | undefined;

const ROLE_LABELS: Record<string, string> = {
  front_desk: "Front desk",
  doctor: "Doctor",
  nurse: "Nurse",
  nurse_in_charge: "Nurse in charge",
  shift_manager: "Shift manager",
  admin: "Admin",
};
const roleLabel = (name: string | undefined) => (name ? (ROLE_LABELS[name] ?? name) : "no role");

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function changeRole(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const staffId = text(formData, "staff");
  const roleId = text(formData, "role");
  if (!isUuid(staffId) || !isUuid(roleId)) return { error: "failed" };

  const profile = await requireRole(["admin"]);
  // Changing your own role could lock the last admin out of this screen.
  if (staffId === profile.staffId) return { error: "ownRole" };

  const supabase = await createClient();
  const roles = await loadRoles(supabase);
  const next = roles.find((r) => r.id === roleId);
  if (!next) return { error: "failed" };

  const { data: current, error: readError } = await supabase
    .from("staff")
    .select("full_name, role_id")
    .eq("id", staffId)
    .maybeSingle<{ full_name: string; role_id: string }>();
  if (readError || !current) return { error: "failed" };
  if (current.role_id === roleId) return { ok: "unchanged" };

  const { data: updated, error } = await supabase
    .from("staff")
    .update({ role_id: roleId })
    .eq("id", staffId)
    .select("id");
  if (error || !updated || updated.length === 0) return { error: "failed" };

  const previous = roles.find((r) => r.id === current.role_id);
  // staff_id must be my_staff_id() (003); profile.staffId is that for this session.
  const { error: auditError } = await supabase.from("audit_log").insert({
    staff_id: profile.staffId,
    action: "update",
    table_name: "staff",
    record_id: staffId,
    detail: `Changed role of ${current.full_name} from ${roleLabel(previous?.name)} to ${roleLabel(next.name)}`,
  });

  revalidatePath("/admin", "layout");
  return auditError ? { error: "auditFailed" } : { ok: "saved" };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseSettings(formData: FormData): Settings | null {
  const language = text(formData, "language");
  const days = WEEKDAYS.filter((d) => formData.getAll("days").includes(d));
  const open = text(formData, "open");
  const close = text(formData, "close");
  const minutes = Number(text(formData, "appointmentMinutes"));
  const weekly = Number(text(formData, "weeklyHoursLimit"));
  if (language !== "en" && language !== "sw") return null;
  if (days.length === 0 || !TIME.test(open) || !TIME.test(close) || close <= open) return null;
  if (!(SLOT_MINUTES as readonly number[]).includes(minutes)) return null;
  if (!Number.isInteger(weekly) || weekly < 1 || weekly > 80) return null;
  return {
    language,
    days: [...days],
    open,
    close,
    appointmentMinutes: minutes,
    weeklyHoursLimit: weekly,
    aiDrafts: formData.get("aiDrafts") === "on",
    sms: formData.get("sms") === "on",
    recordingWithoutAsking: formData.get("recording") === "on",
  };
}

const onOff = (value: boolean) => (value ? "on" : "off");

function describeChanges(before: Settings, after: Settings): string[] {
  const changes: string[] = [];
  if (before.language !== after.language) changes.push(`default language ${before.language} to ${after.language}`);
  const hours = (s: Settings) => `${s.days.join(" ")} ${s.open} to ${s.close}`;
  if (hours(before) !== hours(after)) changes.push(`outpatient hours ${hours(before)} to ${hours(after)}`);
  if (before.appointmentMinutes !== after.appointmentMinutes)
    changes.push(`appointment length ${before.appointmentMinutes} to ${after.appointmentMinutes} minutes`);
  if (before.weeklyHoursLimit !== after.weeklyHoursLimit)
    changes.push(`weekly hours limit ${before.weeklyHoursLimit} to ${after.weeklyHoursLimit}`);
  if (before.aiDrafts !== after.aiDrafts) changes.push(`AI drafts ${onOff(before.aiDrafts)} to ${onOff(after.aiDrafts)}`);
  if (before.sms !== after.sms) changes.push(`SMS confirmations ${onOff(before.sms)} to ${onOff(after.sms)}`);
  if (before.recordingWithoutAsking !== after.recordingWithoutAsking)
    changes.push(
      `recording without asking ${onOff(before.recordingWithoutAsking)} to ${onOff(after.recordingWithoutAsking)}`
    );
  return changes;
}

export async function saveSettings(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const next = parseSettings(formData);
  if (!next) return { error: "invalid" };

  const profile = await requireRole(["admin"]);
  const supabase = await createClient();
  const before = await loadSettings(supabase);
  const changes = describeChanges(before, next);
  if (changes.length === 0) return { ok: "unchanged" };

  const beforeRows = new Map(settingRows(before).map((r) => [r.key, JSON.stringify(r.value)]));
  const changed = settingRows(next).filter((r) => beforeRows.get(r.key) !== JSON.stringify(r.value));
  const { error } = await supabase.from("settings").upsert(changed);
  if (error) return { error: "failed" };

  const { error: auditError } = await supabase.from("audit_log").insert({
    staff_id: profile.staffId,
    action: "update",
    table_name: "settings",
    detail: `Changed settings: ${changes.join("; ")}`,
  });

  revalidatePath("/", "layout");
  return auditError ? { error: "auditFailed" } : { ok: "saved" };
}
