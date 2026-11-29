import type { SupabaseClient } from "@supabase/supabase-js";

// Admin reads staff, roles, settings and audit_log directly (001 and 003 policies).

export const PERMISSION_KEYS = ["patients", "visit_notes", "appointments", "roster", "staff"] as const;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const SLOT_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export const AUDIT_LIMIT = 50;

export interface Role {
  id: string;
  name: string;
  inherits: string[];
  permissions: Record<string, string>;
}

export interface StaffUser {
  id: string;
  fullName: string;
  roleId: string;
  department: string | null;
  employmentType: "regular" | "locum";
  active: boolean;
}

export interface Settings {
  language: "en" | "sw";
  days: string[];
  open: string;
  close: string;
  appointmentMinutes: number;
  weeklyHoursLimit: number;
  aiDrafts: boolean;
  sms: boolean;
  recordingWithoutAsking: boolean;
}

export interface AuditEntry {
  id: number;
  at: string;
  staffName: string | null;
  action: string;
  detail: string | null;
  table: string;
}

// The order of roles in the wireframe grid.
const ROLE_ORDER = ["front_desk", "doctor", "nurse", "nurse_in_charge", "shift_manager", "admin"];

export async function loadRoles(supabase: SupabaseClient): Promise<Role[]> {
  const { data, error } = await supabase.from("roles").select("id, name, inherits, permissions");
  if (error) throw new Error("Could not load roles");
  const rank = (name: string) => (ROLE_ORDER.includes(name) ? ROLE_ORDER.indexOf(name) : ROLE_ORDER.length);
  return ((data ?? []) as Role[])
    .map((r) => ({ ...r, inherits: r.inherits ?? [], permissions: r.permissions ?? {} }))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

export async function loadUsers(supabase: SupabaseClient): Promise<StaffUser[]> {
  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name, role_id, department, employment_type, active")
    .order("active", { ascending: false })
    .order("full_name");
  if (error) throw new Error("Could not load staff");
  return (
    (data ?? []) as {
      id: string;
      full_name: string;
      role_id: string;
      department: string | null;
      employment_type: "regular" | "locum";
      active: boolean;
    }[]
  ).map((s) => ({
    id: s.id,
    fullName: s.full_name,
    roleId: s.role_id,
    department: s.department,
    employmentType: s.employment_type,
    active: s.active,
  }));
}

// Same JSON shapes as 002_seed_reference.sql, which the front desk screens also read.
export async function loadSettings(supabase: SupabaseClient): Promise<Settings> {
  const { data, error } = await supabase.from("settings").select("key, value");
  if (error) throw new Error("Could not read settings");
  const v = new Map(((data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
  const lang = v.get("default_language") as { default?: string } | undefined;
  const hours = v.get("outpatient_hours") as { days?: string[]; open?: string; close?: string } | undefined;
  return {
    language: lang?.default === "sw" ? "sw" : "en",
    days: hours?.days ?? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    open: hours?.open ?? "08:00",
    close: hours?.close ?? "18:00",
    appointmentMinutes: Number(v.get("appointment_minutes") ?? 30) || 30,
    weeklyHoursLimit: Number(v.get("weekly_hours_limit") ?? 45) || 45,
    aiDrafts: v.get("ai_drafts_enabled") !== false,
    sms: v.get("sms_confirmations") !== false,
    recordingWithoutAsking: v.get("recording_without_asking") === true,
  };
}

export function settingRows(s: Settings): { key: string; value: unknown }[] {
  return [
    { key: "default_language", value: { default: s.language, available: ["en", "sw"] } },
    { key: "outpatient_hours", value: { days: s.days, open: s.open, close: s.close } },
    { key: "appointment_minutes", value: s.appointmentMinutes },
    { key: "weekly_hours_limit", value: s.weeklyHoursLimit },
    { key: "ai_drafts_enabled", value: s.aiDrafts },
    { key: "sms_confirmations", value: s.sms },
    { key: "recording_without_asking", value: s.recordingWithoutAsking },
  ];
}

export async function loadAudit(supabase: SupabaseClient): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, at, staff_id, action, table_name, detail")
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(AUDIT_LIMIT);
  if (error) throw new Error("Could not load the audit log");
  const rows = (data ?? []) as {
    id: number;
    at: string;
    staff_id: string | null;
    action: string;
    table_name: string;
    detail: string | null;
  }[];
  const ids = [...new Set(rows.map((r) => r.staff_id).filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: people, error: namesError } = await supabase
      .from("staff_directory")
      .select("id, full_name")
      .in("id", ids);
    if (namesError) throw new Error("Could not load staff names");
    for (const p of (people ?? []) as { id: string; full_name: string }[]) names.set(p.id, p.full_name);
  }
  return rows.map((r) => ({
    id: r.id,
    at: r.at,
    staffName: r.staff_id ? (names.get(r.staff_id) ?? null) : null,
    action: r.action,
    detail: r.detail,
    table: r.table_name,
  }));
}
