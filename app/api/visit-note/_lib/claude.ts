import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import type { ContentBlockParam } from "@anthropic-ai/sdk/resources/messages";

// Settings from lib/ai/prompts/visit-note.md and note-from-photo.md: this model,
// effort medium, no fallback model, no retry on another model.
const MODEL = "claude-opus-5-5";

export type OrderKind = "lab" | "imaging" | "prescription" | "admission" | "follow_up";

export interface DraftNote {
  complaint: string;
  history: string;
  examination: string;
  assessment: string;
  plan: string;
  orders: { kind: OrderKind; detail: string }[];
  gaps: string[];
  language_detected: "en" | "sw" | "mixed";
}

export type PromptFile = "visit-note.md" | "note-from-photo.md";

export class DraftFailure extends Error {
  constructor(public code: "declined" | "claudeDown") {
    super(code);
  }
}

const prompts = new Map<PromptFile, { system: string; schema: Record<string, unknown> }>();

// Split the prompt file on its headings, the same way scripts/test_prompts.py does.
function loadPrompt(name: PromptFile) {
  const cached = prompts.get(name);
  if (cached) return cached;
  const text = readFileSync(path.join(process.cwd(), "lib/ai/prompts", name), "utf8");
  const system = text.split("## System prompt")[1].split("## User message")[0].trim();
  const schemaBlock = text.split("## Output schema")[1].match(/```json\n([\s\S]*?)```/);
  if (!schemaBlock) throw new Error(`No output schema in ${name}`);
  const prompt = { system, schema: JSON.parse(schemaBlock[1]) };
  prompts.set(name, prompt);
  return prompt;
}

let client: Anthropic | null = null;

export async function draftNote(name: PromptFile, content: ContentBlockParam[]): Promise<DraftNote> {
  const { system, schema } = loadPrompt(name);
  client ??= new Anthropic();
  let response;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
    });
  } catch {
    throw new DraftFailure("claudeDown");
  }
  if (response.stop_reason === "refusal") throw new DraftFailure("declined");
  const text = response.content.find((block) => block.type === "text");
  if (response.stop_reason !== "end_turn" || !text) throw new DraftFailure("claudeDown");
  try {
    return JSON.parse(text.text) as DraftNote;
  } catch {
    throw new DraftFailure("claudeDown");
  }
}
