import { z } from "zod";

/**
 * What the model is asked to produce at the end of a planning run.
 *
 * Deliberately narrower than the `CampaignResult` the UI renders: it contains
 * no scores and no money. Fit scores come from the retriever and every figure
 * comes from the planner, both merged in during assembly. The model writes
 * prose and makes selections; it does not get a chance to restate a number.
 *
 * Strict mode requires every property to be present, so optionality is
 * expressed with `.nullable()` and never `.optional()`.
 */
export const agentDraftSchema = z.object({
  brief_interpretation: z.object({
    summary: z
      .string()
      .describe("One or two sentences restating what this business sells and to whom."),
    inferred_category: z.string().describe("A short product category label."),
    inferred_price_tier: z.enum(["value", "mid", "premium", "luxury"]),
    confidence_pct: z
      .number()
      .min(0)
      .max(100)
      .describe("How confident you are in this reading of the brief."),
    confidence_rationale: z.string().describe("What made the brief clear, or what stayed vague."),
  }),

  recommended_publishers: z
    .array(
      z.object({
        publisher_id: z.string(),
        rationale: z
          .string()
          .describe(
            "Why this publisher fits, citing concrete catalog facts: audience, AOV, category, or the notes field.",
          ),
        matched_signals: z
          .array(z.string())
          .min(1)
          .max(4)
          .describe("Short phrases naming the specific overlaps, e.g. 'subscription-heavy buyers'."),
      }),
    )
    .min(2)
    .max(6)
    .describe("Ranked best first. Must match the publishers you allocated budget to."),

  excluded_publishers: z
    .array(
      z.object({
        publisher_id: z.string(),
        reason: z
          .string()
          .describe("Why this near-miss was left out. Be specific about the mismatch."),
      }),
    )
    .min(2)
    .max(5)
    .describe("Publishers a reasonable person might have expected here, and why they are not."),

  personas: z
    .array(
      z.object({
        persona_id: z.string(),
        why_plausible: z
          .string()
          .describe("Why this shopper plausibly buys this product, grounded in the persona record."),
        confidence_pct: z.number().min(0).max(100),
      }),
    )
    .min(3)
    .max(5),

  creatives: z
    .array(
      z.object({
        persona_id: z.string().describe("Must be one of the personas above."),
        headline: z.string().describe("Under about 60 characters."),
        body: z.string().describe("One or two sentences, under about 160 characters."),
        cta: z.string().describe("Two or three words."),
        reasoning: z
          .string()
          .describe(
            "Why this copy suits this persona specifically, referencing their messaging preferences or what they dislike.",
          ),
        tone_notes: z.string().describe("The voice being used, in a few words."),
      }),
    )
    .min(3)
    .max(5)
    .describe("One variant per persona, in the same order as the personas above."),

  brand: z.object({
    tone: z.string().describe("The brand voice in a short phrase."),
    palette_hint: z.string().describe("A colour direction, e.g. 'warm earth tones, muted sage'."),
  }),
});

export type AgentDraft = z.infer<typeof agentDraftSchema>;
