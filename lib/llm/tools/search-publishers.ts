import { z } from "zod";
import type { Tool } from "./tool";

const input = z.object({
  query: z
    .string()
    .describe(
      "A descriptive phrase to match against the publisher catalog. Describe the product, the shopper, or the context — not the publisher name.",
    ),
  k: z.number().int().min(3).max(12).describe("How many publishers to return, ranked by fit."),
});

type Input = z.infer<typeof input>;

/**
 * Returns a compact digest. Full hits, including score components, are stashed
 * in artifacts so the UI can show real retrieval evidence rather than whatever
 * the model remembers.
 */
export const searchPublishers: Tool<Input, unknown> = {
  name: "search_publishers",
  description:
    "Search the publisher catalog for placements that fit an advertiser. Call this two or three times with different framings — once for the product category, once for the target shopper, once for the buying context — to widen coverage before deciding.",
  input,

  async execute({ query, k }, ctx) {
    ctx.emit({ type: "tool", name: "search_publishers", status: "start", detail: query });

    const hits = await ctx.retriever.search(query, "publisher", k);
    for (const hit of hits) {
      const existing = ctx.artifacts.publisherHits.get(hit.parentId);
      if (!existing || hit.score > existing.score) {
        ctx.artifacts.publisherHits.set(hit.parentId, hit);
      }
    }

    ctx.emit({
      type: "evidence",
      kind: "publisher",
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
    ctx.emit({ type: "tool", name: "search_publishers", status: "done" });

    return hits.map((hit) => {
      const p = ctx.catalog.publisher(hit.parentId);
      return {
        publisher_id: hit.parentId,
        name: hit.parentName,
        fit_score: Number(hit.score.toFixed(3)),
        matched_terms: hit.matchedTerms,
        category: p?.category,
        subcategories: p?.subcategories,
        avg_order_value_usd: p?.avg_order_value_usd,
        monthly_impressions: p?.monthly_impressions,
        audience: p?.audience,
        notes: p?.notes,
      };
    });
  },
};
