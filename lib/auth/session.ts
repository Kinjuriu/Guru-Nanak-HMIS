import { cache } from "react";
import { redirect } from "next/navigation";
import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { isDemoEnabled } from "@/lib/demo-role";
import { supabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { homeForRole, isRoleName, type RoleName } from "./roles";

export interface StaffProfile {
  userId: string;
  staffId: string;
  fullName: string;
  department: string | null;
  role: RoleName;
}

interface StaffRow {
  id: string;
  full_name: string;
  department: string | null;
  active: boolean;
  roles: { name: string } | { name: string }[] | null;
}

export async function fetchStaffProfile(
  supabase: SupabaseClient,
  userId: string
): Promise<StaffProfile | null> {
  const { data: row, error } = await supabase
    .from("staff")
    .select("id, full_name, department, active, roles(name)")
    .eq("user_id", userId)
    .maybeSingle<StaffRow>();
  if (error) throw new Error("Could not load the staff profile");
  if (!row || !row.active) return null;

  const roleRow = Array.isArray(row.roles) ? row.roles[0] : row.roles;
  if (!isRoleName(roleRow?.name)) return null;

  return {
    userId,
    staffId: row.id,
    fullName: row.full_name,
    department: row.department,
    role: roleRow.name,
  };
}

export const getStaffProfile = cache(async (): Promise<StaffProfile | null> => {
  // Demo mode must work before Supabase is configured; otherwise a missing
  // configuration is a real error and createClient throws.
  if (!supabaseConfigured() && isDemoEnabled()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && isAuthRetryableFetchError(error)) {
    throw new Error("Could not reach the sign-in service");
  }
  if (error || !data.user) return null;
  return fetchStaffProfile(supabase, data.user.id);
});

export async function requireRole(allowed: readonly RoleName[]): Promise<StaffProfile> {
  const profile = await getStaffProfile();
  if (!profile) redirect("/login");
  if (!allowed.includes(profile.role)) redirect(homeForRole(profile.role));
  return profile;
}
