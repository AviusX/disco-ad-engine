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
 */
export const CLARIFY_MODEL = process.env.CLARIFY_MODEL ?? "gpt-5.6-luna";
export const PLANNING_MODEL = process.env.PLANNING_MODEL ?? "gpt-5.6-terra";
export const EMBEDDING_MODEL = "text-embedding-3-small";
