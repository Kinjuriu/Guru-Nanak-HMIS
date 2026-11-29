"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { isUuid } from "@/lib/front-desk/ids";
import { createClient } from "@/lib/supabase/server";

// "Call in": the doctor moves a checked-in patient to in service. Row-level security
// (migration 004) allows this only on the doctor's own appointments, and only the
// status column is sent.
export async function callIn(formData: FormData) {
  const profile = await requireRole(["doctor"]);
  const appointmentId = formData.get("appointmentId");
  if (typeof appointmentId !== "string" || !isUuid(appointmentId)) redirect("/doctor?error=callIn");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: "in_service" })
    .eq("id", appointmentId)
    .eq("staff_id", profile.staffId)
    .eq("status", "checked_in")
    .select("id");
  if (error || !data?.length) redirect(`/doctor?error=callIn`);

  revalidatePath("/doctor");
  redirect(`/doctor?appointment=${appointmentId}`);
}
