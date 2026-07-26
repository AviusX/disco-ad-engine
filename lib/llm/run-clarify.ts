import "server-only";
import type { ClarificationQuestion } from "@/lib/domain/campaign";
import { runAgent } from "./agent";
import { CLARIFY_MODEL } from "./client";
import { loadPrompt } from "./prompts";
import { createRunContext } from "./runtime";
import { CLARIFY_TOOLS, toolsFor } from "./tools/registry";

/**
 * Triage runs as its own cheap phase rather than as a branch inside the main
 * agent loop. It maps onto a distinct screen in the product, it needs none of
 * the retrieval machinery, and keeping it separate means the planning loop
 * never has to reason about whether it is allowed to stop and ask.
 */
export async function runClarify(brief: string): Promise<ClarificationQuestion[] | null> {
  const ctx = createRunContext();

  await runAgent(
    {
      model: CLARIFY_MODEL,
      instructions: loadPrompt("clarify"),
      input: [{ role: "user", content: brief }],
      tools: toolsFor(CLARIFY_TOOLS),
      reasoningEffort: "low",
      maxTurns: 2,
    },
    ctx,
  );

  return ctx.artifacts.clarifications;
}
