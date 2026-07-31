import "server-only";
import type { ClarifyOutcome } from "@/lib/domain/campaign";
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
 *
 * It is also the app's scope gate: `flag_out_of_scope` runs here, before any
 * retrieval or planning work starts, so a prompt that isn't an ad brief never
 * reaches the tools that assume it is one.
 */
export async function runClarify(brief: string): Promise<ClarifyOutcome> {
  const ctx = createRunContext();

  await runAgent(
    {
      model: CLARIFY_MODEL,
      instructions: loadPrompt("clarify"),
      input: [{ role: "user", content: brief }],
      tools: toolsFor(CLARIFY_TOOLS),
      // Medium rather than low: this call is now also the scope gate, and a
      // wrong "ready" here means an out-of-scope prompt reaches the planner.
      // Triage is still one short call on the small model, so the extra
      // reasoning costs little.
      reasoningEffort: "medium",
      maxTurns: 2,
    },
    ctx,
  );

  if (ctx.artifacts.outOfScope) {
    return { status: "out_of_scope", message: ctx.artifacts.outOfScope.message };
  }
  if (ctx.artifacts.clarifications?.length) {
    return { status: "clarify", questions: ctx.artifacts.clarifications };
  }
  return { status: "ready" };
}
