// Shape returned by POST /api/handover, from the output schema in lib/ai/prompts/handover.md.
export interface Handover {
  ward: string;
  beds: { bed: string; patient: string; summary: string; watch: string[]; pending: string[] }[];
  ward_alerts: string[];
}

export const HANDOVER_ERRORS = ["signIn", "noNotes", "declined", "claudeDown", "failed"] as const;
export type HandoverError = (typeof HANDOVER_ERRORS)[number];
