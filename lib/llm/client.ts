import "server-only";
import OpenAI from "openai";

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set. Copy .env.example to .env and add your key.");
    }
    client = new OpenAI({ apiKey });
  }
  return client;
}

/**
 * Triage is a single cheap classification, so it runs on the small model.
 * Planning does the reasoning that matters and runs on the mid tier. Both are
 * overridable so the app keeps working as the model lineup moves.
 *
 * Neither call sets `temperature` (or `top_p`). Both are reasoning-family
 * models, and the API rejects those parameters outright — verified directly
 * against `/v1/responses` — rather than clamping or ignoring them, so setting
 * either would 400 every run. These models have no user-facing sampling
 * knob; what would otherwise be "temperature 0" behaviour comes from
 * `reasoning.effort`, strict structured outputs, and instructions that
 * explicitly forbid stating anything not present in a retrieved record (see
 * prompts/campaign.md). That is enforced the same way regardless of
 * temperature, since the model is never the source of truth for a number or
 * an id — see lib/llm/assemble.ts.
 */
export const CLARIFY_MODEL = process.env.CLARIFY_MODEL ?? "gpt-5.6-luna";
export const PLANNING_MODEL = process.env.PLANNING_MODEL ?? "gpt-5.6-terra";
export const EMBEDDING_MODEL = "text-embedding-3-small";
