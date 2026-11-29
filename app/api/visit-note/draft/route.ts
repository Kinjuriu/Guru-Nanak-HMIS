import { createClient } from "@/lib/supabase/server";
import { DraftFailure, draftNote } from "../_lib/claude";
import { loadVisitForNote } from "../_lib/context";
import { fail, logFailure, refuseNonClinician, saveDraft } from "../_lib/route-helpers";

export const maxDuration = 120;

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

class WhisperFailure extends Error {
  constructor(public code: "whisperDown" | "notHeard") {
    super(code);
  }
}

// The audio goes to Whisper from memory and is never written to disk or the database.
async function transcribe(audio: File): Promise<string> {
  const endpoint = process.env.WHISPER_ENDPOINT;
  if (!endpoint) throw new WhisperFailure("whisperDown");
  const body = new FormData();
  body.append("file", audio, audio.name || "visit.webm");
  let res: Response;
  try {
    res = await fetch(endpoint, { method: "POST", body, signal: AbortSignal.timeout(90_000) });
  } catch {
    throw new WhisperFailure("whisperDown");
  }
  if (res.status === 400) throw new WhisperFailure("notHeard");
  if (!res.ok) throw new WhisperFailure("whisperDown");
  const { text } = (await res.json()) as { text?: string };
  if (!text?.trim()) throw new WhisperFailure("notHeard");
  return text.trim();
}

// POST /api/visit-note/draft  multipart: visitId, file (MediaRecorder audio)
// Returns { noteId } for a visit_notes row with status 'draft', or { error }.
export async function POST(request: Request) {
  const refused = await refuseNonClinician();
  if (refused) return refused;

  try {
    const form = await request.formData();
    const audio = form.get("file");
    if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) return fail("notHeard", 400);

    const supabase = await createClient();
    const visit = await loadVisitForNote(supabase, form.get("visitId"));
    if (!visit) return fail("failed", 404);
    if (!visit.consentRecording) return fail("noConsent", 403);

    const transcript = await transcribe(audio);
    const draft = await draftNote("visit-note.md", [
      {
        type: "text",
        text: `Patient context:\n${JSON.stringify(visit.context)}\n\nTranscript:\n${transcript}`,
      },
    ]);
    return await saveDraft(supabase, visit.visitId, "audio", transcript, draft);
  } catch (error) {
    if (error instanceof WhisperFailure) return fail(error.code, error.code === "notHeard" ? 422 : 503);
    if (error instanceof DraftFailure) return fail(error.code, error.code === "declined" ? 422 : 503);
    logFailure("draft", error);
    return fail("failed", 500);
  }
}
