import { createClient } from "@/lib/supabase/server";
import { DraftFailure, draftNote } from "../_lib/claude";
import { loadVisitForNote } from "../_lib/context";
import { fail, logFailure, refuseNonClinician, saveDraft } from "../_lib/route-helpers";

export const maxDuration = 120;

// Claude's limit for one base64 image is 5 MB; the screen shrinks photos well below it.
const MAX_PHOTO_BYTES = 3.5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type PhotoType = (typeof PHOTO_TYPES)[number];

// POST /api/visit-note/from-photo  multipart: visitId, file (photo of handwritten notes)
// Returns { noteId } for a visit_notes row with status 'draft', or { error }.
// The photo is only sent to Claude; it is never stored.
export async function POST(request: Request) {
  const refused = await refuseNonClinician();
  if (refused) return refused;

  try {
    const form = await request.formData();
    const photo = form.get("file");
    if (
      !(photo instanceof File) ||
      photo.size === 0 ||
      photo.size > MAX_PHOTO_BYTES ||
      !PHOTO_TYPES.includes(photo.type as PhotoType)
    ) {
      return fail("badPhoto", 400);
    }

    const supabase = await createClient();
    const visit = await loadVisitForNote(supabase, form.get("visitId"));
    if (!visit) return fail("failed", 404);

    const draft = await draftNote("note-from-photo.md", [
      {
        type: "image",
        source: {
          type: "base64",
          media_type: photo.type as PhotoType,
          data: Buffer.from(await photo.arrayBuffer()).toString("base64"),
        },
      },
      {
        type: "text",
        text: `Patient context:\n${JSON.stringify(visit.context)}\n\nDraft a visit note from the handwritten notes in this photo.`,
      },
    ]);
    return await saveDraft(supabase, visit.visitId, "photo", null, draft);
  } catch (error) {
    if (error instanceof DraftFailure) return fail(error.code, error.code === "declined" ? 422 : 503);
    logFailure("from-photo", error);
    return fail("failed", 500);
  }
}
