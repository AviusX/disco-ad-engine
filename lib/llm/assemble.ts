import type { CatalogRepository } from "@/lib/data/catalog";
import { computed, fromModel } from "@/lib/domain/explained";
import type {
  CampaignResult,
  Creative,
  ExcludedPublisher,
  RecommendedPublisher,
  SelectedPersona,
} from "@/lib/domain/campaign";
import type { RetrievalHit } from "@/lib/rag/types";
import type { RunArtifacts } from "./tools/tool";
import type { AgentDraft } from "./schemas";

/**
 * Merges what the model wrote with what the system computed, and drops anything
 * the model referred to that does not exist.
 *
 * This is the groundedness boundary. A hallucinated publisher id cannot reach
 * the UI because it has no catalog record to join against, and no number the
 * model produced survives — scores come from retrieval hits, money comes from
 * the planner.
 */
export function assembleResult(
  draft: AgentDraft,
  artifacts: RunArtifacts,
  catalog: CatalogRepository,
): CampaignResult {
  if (!artifacts.plan) {
    throw new Error("The planner never ran, so there are no campaign economics to report.");
  }

  const recommended: RecommendedPublisher[] = draft.recommended_publishers
    .filter((p) => catalog.publisher(p.publisher_id))
    .map((p, index) => ({
      publisher_id: p.publisher_id,
      rank: index + 1,
      fit_score: fitScore(artifacts.publisherHits.get(p.publisher_id)),
      rationale: p.rationale,
      matched_signals: p.matched_signals,
    }));

  const excluded: ExcludedPublisher[] = draft.excluded_publishers.filter(
    (p) => catalog.publisher(p.publisher_id) && !recommended.some((r) => r.publisher_id === p.publisher_id),
  );

  const personas: SelectedPersona[] = draft.personas
    .filter((p) => catalog.persona(p.persona_id))
    .map((p) => ({
      persona_id: p.persona_id,
      why_plausible: p.why_plausible,
      confidence: fromModel(
        p.confidence_pct,
        "How confident the model is that this shopper is a real buyer for this product, based on the persona's stated affinities.",
      ),
    }));

  const personaIds = new Set(personas.map((p) => p.persona_id));
  const creatives: Creative[] = draft.creatives
    .filter((c) => personaIds.has(c.persona_id))
    .map((c, index) => ({
      id: `creative_${index + 1}`,
      persona_id: c.persona_id,
      headline: c.headline,
      body: c.body,
      cta: c.cta,
      reasoning: c.reasoning,
      tone_notes: c.tone_notes,
      render: { format: "text" },
    }));

  return {
    brief_interpretation: {
      summary: draft.brief_interpretation.summary,
      inferred_category: draft.brief_interpretation.inferred_category,
      inferred_price_tier: draft.brief_interpretation.inferred_price_tier,
      confidence: fromModel(
        draft.brief_interpretation.confidence_pct,
        draft.brief_interpretation.confidence_rationale,
      ),
    },
    recommended_publishers: recommended,
    excluded_publishers: excluded,
    personas,
    creatives,
    plan: artifacts.plan,
    brand: draft.brand,
  };
}

/**
 * Retrieval evidence, not the model's opinion, so it is marked `computed` and
 * carries the two components that produced it. It deliberately does not drive
 * the ranking: search measures textual similarity, whereas the ordering is a
 * media-planning judgment weighing scale and order-value fit, so the two can
 * disagree and the rationale says so.
 */
function fitScore(hit: RetrievalHit | undefined) {
  if (!hit) {
    return computed(
      0,
      "This publisher was named without appearing in a retrieval result, so there is no search evidence to score.",
      "no retrieval hit",
      {},
    );
  }

  return computed(
    Math.round(hit.score * 100),
    `How strongly this publisher's catalog record matched the brief on search alone. Semantic similarity contributed ${Math.round(hit.dense * 100)} and keyword overlap ${Math.round(hit.lexical * 100)}, matched against the "${hit.matchedView}" view of the record. This measures textual similarity only — the ranking above also weighs reach and order-value fit, so the two can differ.`,
    "0.7 * semantic + 0.3 * keyword",
    {
      semantic: Number(hit.dense.toFixed(3)),
      keyword: Number(hit.lexical.toFixed(3)),
      matched_terms: hit.matchedTerms.join(", ") || "none",
    },
  );
}
