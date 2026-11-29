"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";

// "Mark as seen": row-level security (clinical_results, 001) lets any doctor update
// results, so the app also checks the result belongs to one of this doctor's visits.
// Only unseen results are updated, so the first doctor to see it stays recorded.
export async function markSeen(formData: FormData) {
  const profile = await requireRole(["doctor"]);
  const resultId = formData.get("resultId");
  if (typeof resultId !== "string" || !isUuid(resultId)) redirect("/doctor/results?error=seen");

  const supabase = await createClient();
  const { data: mine } = await supabase
    .from("results")
    .select("id, orders!inner(visits!inner(staff_id))")
    .eq("id", resultId)
    .eq("orders.visits.staff_id", profile.staffId)
    .maybeSingle();
  if (!mine) redirect(`/doctor/results?result=${resultId}&error=seen`);

  const { data, error } = await supabase
    .from("results")
    .update({ seen_by: profile.staffId, seen_at: new Date().toISOString() })
    .eq("id", resultId)
    .is("seen_by", null)
    .select("id");
  if (error || !data?.length) redirect(`/doctor/results?result=${resultId}&error=seen`);

  revalidatePath("/doctor/results");
  redirect(`/doctor/results?result=${resultId}`);
}
