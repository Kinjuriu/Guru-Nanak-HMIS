import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { loadWard, type WardBed } from "@/app/nurse/ward";
import type { Handover, HandoverError } from "@/components/nurse/handover";
import { getStaffProfile } from "@/lib/auth/session";
import { demoNow } from "@/lib/demo-clock";
import { formatTime, nairobiDay } from "@/lib/front-desk/format";
import { createClient } from "@/lib/supabase/server";

// Settings from lib/ai/prompts/handover.md: this model, effort medium, no fallback
// model, no retry on another model.
const MODEL = "claude-opus-5-5";
const NURSES = ["nurse", "nurse_in_charge"];
const SECTIONS = ["complaint", "history", "examination", "assessment", "plan"] as const;

let prompt: { system: string; user: string; schema: Record<string, unknown> } | null = null;

// Split the prompt file on its headings, as scripts/test_prompts.py does.
function loadPrompt() {
  if (prompt) return prompt;
  const text = readFileSync(path.join(process.cwd(), "lib/ai/prompts/handover.md"), "utf8");
  const system = text.split("## System prompt")[1].split("## User message")[0].trim();
  const user = text.split("## User message")[1].match(/```\n([\s\S]*?)```/);
  const schema = text.split("## Output schema")[1].match(/```json\n([\s\S]*?)```/);
  if (!user || !schema) throw new Error("handover.md is missing a section");
  prompt = { system, user: user[1].trim(), schema: JSON.parse(schema[1]) };
  return prompt;
}

function fail(error: HandoverError, status: number) {
  return NextResponse.json({ error }, { status });
}

function noteText(final: Record<string, unknown>) {
  const parts = SECTIONS.map((s) => final[s]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
  const orders = Array.isArray(final.orders)
    ? (final.orders as { kind?: unknown; detail?: unknown }[])
        .filter((o) => typeof o?.detail === "string")
        .map((o) => `${o.kind}: ${o.detail}`)
    : [];
  return [...parts, ...(orders.length ? [`Orders: ${orders.join("; ")}`] : [])].join(" ");
}

function vitalsText(bed: WardBed) {
  if (!bed.lastVitals) return null;
  const values = Object.entries(bed.lastVitals.values)
    .filter(([k]) => k !== "taken_by" && k !== "taken_at")
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  const at = new Date(bed.lastVitals.at);
  return `${nairobiDay(at)} ${formatTime(at, "en")}: ${values}`;
}

// POST /api/handover
// Drafts a shift handover for the signed-in nurse's ward from today's approved notes
// with Claude and handover.md. Returns { handover } or { error }. Nothing is saved;
// the nurse checks the draft on screen. Draft notes are sent as a status only, never
// their text.
export async function POST() {
  const profile = await getStaffProfile();
  if (!profile) return fail("signIn", 401);
  if (!NURSES.includes(profile.role)) return fail("failed", 403);

  try {
    const supabase = await createClient();
    const now = demoNow();
    const ward = await loadWard(supabase, profile.department, now);
    const occupied = ward.beds.filter((b) => b.patient);
    if (!occupied.some((b) => b.approvedToday.length)) return fail("noNotes", 409);

    const beds = occupied.map((b) => ({
      bed: b.label,
      patient: b.patient!.name,
      age: b.patient!.age,
      sex: b.patient!.sex,
      day_of_admission: b.dayOfStay,
      admission_reason: b.reason,
      consent_recording: b.patient!.consentRecording,
      last_vitals: vitalsText(b),
      notes: [
        ...b.approvedToday.map((n) => ({
          time: formatTime(new Date(n.approvedAt), "en"),
          status: "approved",
          text: noteText(n.final),
        })),
        ...(b.status === "draft" ? [{ time: null, status: "draft", text: "Draft not yet approved; its content is not shared." }] : []),
      ],
    }));

    // Day shift 07:00 to 19:00, night shift 19:00 to 07:00 (scripts/seed.py).
    const hour = Number(formatTime(now, "en").slice(0, 2));
    const { system, user, schema } = loadPrompt();
    const message = user
      .replace("{ward_name}", ward.name.name_en)
      .replace("{shift_end}", hour >= 7 && hour < 19 ? "19:00" : "07:00")
      .replace("{beds_json}", JSON.stringify(beds, null, 2));

    let response;
    try {
      response = await new Anthropic().messages.create({
        model: MODEL,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: message }],
        output_config: { effort: "medium", format: { type: "json_schema", schema } },
      });
    } catch (error) {
      console.error("handover failed: Claude request error", error instanceof Anthropic.APIError ? error.status : "");
      return fail("claudeDown", 502);
    }
    if (response.stop_reason === "refusal") return fail("declined", 422);
    const text = response.content.find((block) => block.type === "text");
    if (response.stop_reason !== "end_turn" || !text) {
      console.error("handover failed: stop reason", response.stop_reason);
      return fail("claudeDown", 502);
    }
    return NextResponse.json({ handover: JSON.parse(text.text) as Handover });
  } catch (error) {
    // Log the failure kind only, never patient text.
    console.error("handover failed:", error instanceof SyntaxError ? "unreadable output" : error instanceof Error ? error.message : "unknown error");
    return fail("failed", 500);
  }
}
