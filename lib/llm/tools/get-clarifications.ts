import { z } from "zod";
import type { Tool } from "./tool";

export const MAX_CLARIFICATIONS = 3;

const input = z.object({
  questions: z
    .array(
      z.object({
        question: z
          .string()
          .describe("One short question in plain language, as an account manager would ask it."),
        why_asked: z
          .string()
          .describe("What this answer would let you decide. Shown to the advertiser."),
        options: z
          .array(z.string())
          .min(3)
          .max(4)
          .describe("Three or four concrete, mutually distinct answers. Never 'other' — the UI always offers a free-text field."),
      }),
    )
    .min(1)
    .max(MAX_CLARIFICATIONS)
    .describe(
      `At most ${MAX_CLARIFICATIONS} questions. Ask only what genuinely changes the recommendation.`,
    ),
});

type Input = z.infer<typeof input>;

/**
 * Terminal tool for the triage phase. The cap is enforced twice — `maxItems` in
 * the schema the model sees, and a slice here — because a schema constraint is
 * a strong request, not a guarantee.
 */
export const getClarifications: Tool<Input, unknown> = {
  name: "get_clarifications",
  description:
    "Ask the advertiser up to three short questions before planning. Use this only when the brief is genuinely too thin to choose publishers or write copy — for example when the product, the buyer, or the price point is unknowable from what they wrote. Do not use it to confirm details you can reasonably infer.",
  input,

  async execute({ questions }, ctx) {
    const capped = questions.slice(0, MAX_CLARIFICATIONS).map((q, i) => ({
      id: `q${i + 1}`,
      question: q.question,
      why_asked: q.why_asked,
      options: q.options,
    }));

    ctx.artifacts.clarifications = capped;
    return { asked: capped.length };
  },
};
