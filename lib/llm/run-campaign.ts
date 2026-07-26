import "server-only";
import type { CampaignResult, ClarificationAnswer } from "@/lib/domain/campaign";
import { runAgent } from "./agent";
import { PLANNING_MODEL } from "./client";
import { assembleResult } from "./assemble";
import type { RunEvent } from "./events";
import { toStrictJsonSchema } from "./json-schema";
import { fillPrompt, loadPrompt } from "./prompts";
import { createRunContext } from "./runtime";
import { agentDraftSchema, type AgentDraft } from "./schemas";
import { PLANNING_TOOLS, toolsFor } from "./tools/registry";

export type CampaignInput = {
  brief: string;
  answers: ClarificationAnswer[];
};

/**
 * Runs in two stages: a tool loop that gathers evidence and computes the
 * economics, then a single constrained turn that writes the prose.
 *
 * They are separate because asking a model to satisfy an output schema while it
 * is still deciding whether to call tools makes it likelier to answer early
 * with a half-formed plan. Splitting them means the schema only applies once
 * there is something real to describe.
 */
export async function runCampaign(
  { brief, answers }: CampaignInput,
  emit: (event: RunEvent) => void,
): Promise<CampaignResult> {
  const ctx = createRunContext(emit);

  const instructions = [
    fillPrompt(loadPrompt("campaign"), { roster: ctx.catalog.roster() }),
    loadPrompt("creative"),
  ].join("\n\n---\n\n");

  emit({ type: "phase", phase: "reading" });

  const gathering = await runAgent(
    {
      model: PLANNING_MODEL,
      instructions,
      input: [{ role: "user", content: describeBrief(brief, answers) }],
      tools: toolsFor(PLANNING_TOOLS),
      reasoningEffort: "medium",
      maxTurns: 8,
    },
    ctx,
  );

  if (!ctx.artifacts.plan) {
    throw new Error(
      "The planner produced no campaign economics. This usually means the model stopped before calling build_campaign_plan.",
    );
  }

  emit({ type: "phase", phase: "writing" });

  const final = await runAgent(
    {
      model: PLANNING_MODEL,
      instructions,
      input: [
        ...gathering.transcript,
        {
          role: "user",
          content:
            "Now write the final campaign as the required JSON object. Use only publisher and persona ids you retrieved, and do not restate any monetary figure or score.",
        },
      ],
      tools: [],
      // Every decision is already made; this turn only writes it up, so the
      // reasoning budget goes to the stage that actually needed it.
      reasoningEffort: "low",
      maxTurns: 1,
      textFormat: { name: "campaign_draft", schema: toStrictJsonSchema(agentDraftSchema) },
    },
    ctx,
  );

  const draft: AgentDraft = agentDraftSchema.parse(JSON.parse(final.outputText));
  return assembleResult(draft, ctx.artifacts, ctx.catalog);
}

function describeBrief(brief: string, answers: ClarificationAnswer[]): string {
  if (answers.length === 0) return `Advertiser brief:\n${brief}`;

  const clarifications = answers
    .filter((a) => a.answer.trim().length > 0)
    .map((a) => `- ${a.question}\n  ${a.answer}`)
    .join("\n");

  return `Advertiser brief:\n${brief}\n\nThey also answered these clarifying questions:\n${clarifications}`;
}
