// Shapes shared by the F4 screen and POST /api/visit-note/approve.
export const SECTIONS = ["complaint", "history", "examination", "assessment", "plan"] as const;
export type Section = (typeof SECTIONS)[number];

export const APPROVE_REFUSALS = ["note_not_draft", "bad_input", "bed_taken", "already_admitted"] as const;
export type ApproveError = (typeof APPROVE_REFUSALS)[number] | "failed";

export interface ApproveBody {
  visitId: string;
  noteId: string | null;
  final: Record<Section, string>;
  orders: { kind: string; detail: string }[];
  admission: { wardId: string; bedId: string; reason: string } | null;
}
