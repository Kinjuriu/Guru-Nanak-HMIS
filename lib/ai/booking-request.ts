import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { parseReading, type Reading } from "../front-desk/requests";

// Call rules from lib/ai/prompts/booking-request.md: this model, effort medium,
// and no fallback model (no `fallbacks`, no fallback beta header, no retry on
// another model).
const MODEL = "claude-opus-5-5";

export class BookingReadFailure extends Error {
  code: "declined" | "failed";
  constructor(code: "declined" | "failed") {
    super(code);
    this.code = code;
  }
}

let prompt: { system: string; schema: Record<string, unknown> } | null = null;

// Split the prompt file on its headings, as app/api/visit-note/_lib/claude.ts does.
function loadPrompt() {
  if (prompt) return prompt;
  const text = readFileSync(path.join(process.cwd(), "lib/ai/prompts/booking-request.md"), "utf8");
  const system = text.split("## System prompt")[1].split("## User message")[0].trim();
  const schemaBlock = text.split("## Output schema")[1].match(/```json\n([\s\S]*?)```/);
  if (!schemaBlock) throw new Error("No output schema in booking-request.md");
  prompt = { system, schema: JSON.parse(schemaBlock[1]) };
  return prompt;
}

let client: Anthropic | null = null;

export function bookingRequestMessage(today: { weekday: string; date: string }, channel: string, rawText: string): string {
  return `Today is ${today.weekday} ${today.date} (Nairobi). Channel: ${channel}.\nMessage:\n${rawText}`;
}

export async function readBookingRequest(userMessage: string): Promise<Reading> {
  const { system, schema } = loadPrompt();
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
  let response;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: userMessage }],
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
    });
  } catch {
    throw new BookingReadFailure("failed");
  }
  if (response.stop_reason === "refusal") throw new BookingReadFailure("declined");
  const text = response.content.find((block) => block.type === "text");
  if (response.stop_reason !== "end_turn" || !text) throw new BookingReadFailure("failed");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.text);
  } catch {
    throw new BookingReadFailure("failed");
  }
  const reading = parseReading(parsed);
  if (!reading) throw new BookingReadFailure("failed");
  return reading;
}
