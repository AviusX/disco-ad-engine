import { z } from "zod";
import type { Tool } from "./tool";

const input = z.object({
  query: z
    .string()
    .describe(
      "A description of the kind of shopper you are looking for — their motivations, what they buy, or how they want to be spoken to.",
    ),
  k: z.number().int().min(2).max(8).describe("How many personas to return, ranked by fit."),
});

type Input = z.infer<typeof input>;

export const searchPersonas: Tool<Input, unknown> = {
  name: "search_personas",
  description:
    "Search the shopper persona library for audiences plausibly reachable by this advertiser. Each creative variant you write must be tuned to one of these personas, so search before writing copy.",
  input,

  async execute({ query, k }, ctx) {
    ctx.emit({ type: "tool", name: "search_personas", status: "start", detail: query });

    const hits = await ctx.retriever.search(query, "persona", k);
    for (const hit of hits) {
      const existing = ctx.artifacts.personaHits.get(hit.parentId);
      if (!existing || hit.score > existing.score) {
        ctx.artifacts.personaHits.set(hit.parentId, hit);
      }
    }

    ctx.emit({
      type: "evidence",
      kind: "persona",
      query,
      items: hits.map((h) => ({
        id: h.parentId,
        name: h.parentName,
        score: h.score,
        dense: h.dense,
        lexical: h.lexical,
        matchedTerms: h.matchedTerms,
      })),
    });
    ctx.emit({ type: "tool", name: "search_personas", status: "done" });

    return hits.map((hit) => {
      const p = ctx.catalog.persona(hit.parentId);
      return {
        persona_id: hit.parentId,
        name: hit.parentName,
        fit_score: Number(hit.score.toFixed(3)),
        age_range: p?.age_range,
        description: p?.description,
        category_affinities: p?.category_affinities,
        price_sensitivity: p?.price_sensitivity,
        messaging_preferences: p?.messaging_preferences,
        disinterested_in: p?.disinterested_in,
        typical_aov_usd: p?.typical_aov_usd,
      };
    });
  },
};
