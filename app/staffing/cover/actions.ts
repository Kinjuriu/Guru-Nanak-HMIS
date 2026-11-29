"use server";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireRole, type StaffProfile } from "@/lib/auth/session";
import { formatDate, formatTime } from "@/lib/front-desk/format";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";
import { candidateIds, getShift, OPEN_STATUSES, staffNames } from "./queries";

export type CoverError = "failed" | "taken" | "notCandidate" | "noOffer" | "auditFailed";
export type CoverState = { error: CoverError } | undefined;

async function actor(): Promise<{ profile: StaffProfile; supabase: SupabaseClient }> {
  const profile = await requireRole(["shift_manager"]);
  return { profile, supabase: await createClient() };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function audit(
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

const shiftLabel = (startsAt: string) =>
  `${formatDate(startsAt, "en")} ${formatTime(new Date(startsAt), "en")}`;

const coverUrl = (params: Record<string, string>) => `/staffing/cover?${new URLSearchParams(params).toString()}`;

// Sends offers to the given people, or to every current candidate when staffId is empty.
async function sendOffers(formData: FormData, everyone: boolean): Promise<CoverState> {
  const shiftId = text(formData, "shift");
  const staffId = text(formData, "staff");
  if (!isUuid(shiftId) || (!everyone && !isUuid(staffId))) return { error: "failed" };

  const { profile, supabase } = await actor();
  const shift = await getShift(supabase, shiftId);
  if (!shift || !OPEN_STATUSES.includes(shift.status)) return { error: "taken" };

  // cover_candidates() is the rule; never offer a shift to someone it would not list.
  const allowed = await candidateIds(supabase, shiftId);
  const targets = everyone ? allowed : allowed.filter((id) => id === staffId);
  if (targets.length === 0) return { error: "notCandidate" };

  const { data: existing, error: existingError } = await supabase
    .from("cover_offers")
    .select("staff_id")
    .eq("shift_id", shiftId);
  if (existingError) return { error: "failed" };
  const already = new Set((existing ?? []).map((o) => o.staff_id as string));
  const fresh = targets.filter((id) => !already.has(id));

  if (fresh.length > 0) {
    const { data: inserted, error } = await supabase
      .from("cover_offers")
      .insert(fresh.map((id) => ({ shift_id: shiftId, staff_id: id })))
      .select("id, staff_id");
    if (error || !inserted) return { error: "failed" };

    const { error: statusError } = await supabase
      .from("shifts")
      .update({ status: "offered" })
      .eq("id", shiftId)
      .eq("status", "absent");
    if (statusError) return { error: "failed" };

    const names = await staffNames(supabase, fresh);
    const service = shift.serviceEn;
    const results = await Promise.all(
      inserted.map((o) =>
        audit(
          supabase,
          profile.staffId,
          "offer_cover",
          "cover_offers",
          o.id as string,
          `${everyone ? "Offered to all" : "Asked"}: ${names.get(o.staff_id as string) ?? "staff"} to cover ${service} shift ${shiftLabel(shift.starts_at)} (simulated SMS)`
        )
      )
    );
    if (results.includes(false)) return { error: "auditFailed" };
  }

  redirect(coverUrl({ shift: shiftId }));
}

export async function askToCover(_prev: CoverState, formData: FormData): Promise<CoverState> {
  return sendOffers(formData, false);
}

export async function offerToAll(_prev: CoverState, formData: FormData): Promise<CoverState> {
  return sendOffers(formData, true);
}

export async function confirmCover(_prev: CoverState, formData: FormData): Promise<CoverState> {
  const shiftId = text(formData, "shift");
  const staffId = text(formData, "staff");
  if (!isUuid(shiftId) || !isUuid(staffId)) return { error: "failed" };

  const { profile, supabase } = await actor();
  const shift = await getShift(supabase, shiftId);
  if (!shift || !OPEN_STATUSES.includes(shift.status)) return { error: "taken" };

  const { data: offer, error: offerError } = await supabase
    .from("cover_offers")
    .select("id, response")
    .eq("shift_id", shiftId)
    .eq("staff_id", staffId)
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (offerError) return { error: "failed" };
  if (!offer || offer.response === "declined") return { error: "noOffer" };

  if (!(await candidateIds(supabase, shiftId)).includes(staffId)) return { error: "notCandidate" };

  // The status filter makes a second confirm (or a race) update nothing instead of overwriting.
  // approved_by is the signed-in manager: profile.staffId is my_staff_id() for this session.
  const { data: updated, error } = await supabase
    .from("shifts")
    .update({ status: "covered", covered_by: staffId, approved_by: profile.staffId })
    .eq("id", shiftId)
    .in("status", OPEN_STATUSES)
    .select("id");
  if (error) return { error: "failed" };
  if (!updated || updated.length === 0) return { error: "taken" };

  const now = new Date().toISOString();
  const { error: acceptError } = await supabase
    .from("cover_offers")
    .update({ response: "accepted", responded_at: now })
    .eq("id", offer.id as string);

  const name = (await staffNames(supabase, [staffId])).get(staffId) ?? "staff";
  const audited = await audit(
    supabase,
    profile.staffId,
    "confirm_cover",
    "shifts",
    shiftId,
    `${name} covers ${shift.serviceEn} shift ${shiftLabel(shift.starts_at)}${shift.absentName ? ` for ${shift.absentName}` : ""}`
  );
  if (acceptError || !audited) return { error: "auditFailed" };

  redirect(coverUrl({ covered: shiftId }));
}
