import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Prompts live in `prompts/` as markdown rather than inline strings: they are
 * the part of the system most likely to be edited by someone who is not
 * reading the TypeScript, and keeping them as files makes every instruction the
 * model receives reviewable in one place.
 */
export type PromptName = "clarify" | "campaign" | "creative";

const cache = new Map<PromptName, string>();

export function loadPrompt(name: PromptName): string {
  const cached = cache.get(name);
  if (cached) return cached;

  const text = readFileSync(join(process.cwd(), "prompts", `${name}.md`), "utf-8").trim();
  cache.set(name, text);
  return text;
}

/** Fills `{{placeholder}}` slots. Unmatched placeholders are left visible on purpose. */
export function fillPrompt(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}
