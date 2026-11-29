import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStaffProfile } from "@/lib/auth/session";
import type { ServerDraftError } from "@/components/notes/RecordPanel";
import type { DraftNote } from "./claude";

const CLINICAL = ["doctor", "nurse", "nurse_in_charge"];

export function fail(error: ServerDraftError | "signIn", status: number) {
  return NextResponse.json({ error }, { status });
}

// Null when the caller is a signed-in clinician; otherwise the response to send.
export async function refuseNonClinician() {
  const profile = await getStaffProfile();
  if (!profile) return fail("signIn", 401);
  if (!CLINICAL.includes(profile.role)) return fail("failed", 403);
  return null;
}

// Save the draft. Nothing reaches the patient's record until approve_note().
export async function saveDraft(
  supabase: SupabaseClient,
  visitId: string,
  source: "audio" | "photo",
  transcript: string | null,
  draft: DraftNote
) {
  const { data, error } = await supabase
    .from("visit_notes")
    .insert({ visit_id: visitId, source, transcript, draft, status: "draft" })
    .select("id")
    .single<{ id: string }>();
  if (error) throw new Error("Could not save the draft");
  return NextResponse.json({ noteId: data.id });
}

// Log the failure kind only: never transcripts, photos or patient details.
export function logFailure(route: string, error: unknown) {
  console.error(`visit-note/${route} failed:`, error instanceof Error ? error.message : "unknown error");
}
