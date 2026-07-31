import type { z } from "zod";
import type { CatalogRepository } from "@/lib/data/catalog";
import type { Retriever, RetrievalHit } from "@/lib/rag/types";
import type { CampaignPlan, ClarificationQuestion, PlanRequest } from "@/lib/domain/campaign";
import type { RunEvent } from "@/lib/llm/events";
import { toStrictJsonSchema } from "@/lib/llm/json-schema";

/**
 * Ground truth produced by tools during a run.
 *
 * Tools return only a compact digest to the model and stash the authoritative
 * data here. The final result is then assembled server-side from these
 * artifacts, so retrieval scores and campaign arithmetic reach the UI exactly
 * as computed — they are never round-tripped through the model, which is the
 * only way to guarantee it cannot alter them.
 */
export type RunArtifacts = {
  publisherHits: Map<string, RetrievalHit>;
  personaHits: Map<string, RetrievalHit>;
  plan: CampaignPlan | null;
  planRequest: PlanRequest | null;
  clarifications: ClarificationQuestion[] | null;
  /** Set when triage decides the prompt isn't an ad brief at all. */
  outOfScope: { message: string } | null;
};

export function createArtifacts(): RunArtifacts {
  return {
    publisherHits: new Map(),
    personaHits: new Map(),
    plan: null,
    planRequest: null,
    clarifications: null,
    outOfScope: null,
  };
}

/** Capabilities a tool may use. Injected once at the composition root. */
export type RunContext = {
  catalog: CatalogRepository;
  retriever: Retriever;
  artifacts: RunArtifacts;
  /** Surfaces real progress to the client. Never affects model input. */
  emit: (event: RunEvent) => void;
};

/**
 * One tool is one file with one job. The agent runner knows only this
 * interface, which is why adding a capability never touches the loop.
 */
export interface Tool<TIn = unknown, TOut = unknown> {
  name: string;
  /** The only text the model reads about this tool. Keep it operational. */
  description: string;
  input: z.ZodType<TIn>;
  execute(input: TIn, ctx: RunContext): Promise<TOut>;
}

/**
 * A tool with its input type erased. TypeScript has no existential types, so a
 * heterogeneous collection of tools cannot be typed precisely; the input is
 * validated at the boundary by each tool's own Zod schema instead.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTool = Tool<any, unknown>;

/** Responses API tool definitions are flat: no nested `function` object. */
export function toResponsesTool(tool: AnyTool) {
  return {
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    strict: true,
    parameters: toStrictJsonSchema(tool.input),
  };
}
