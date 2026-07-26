import { z } from "zod";
import { buildPlan } from "@/lib/campaign/planner";
import type { PlanRequest } from "@/lib/domain/campaign";
import type { Tool } from "./tool";

const input = z.object({
  total_budget_usd: z
    .number()
    .min(500)
    .max(1_000_000)
    .describe(
      "Total spend across the whole flight. Use the advertiser's stated budget if they gave one; otherwise propose a sensible test budget and say so in budget_rationale.",
    ),
  flight_days: z.number().int().min(7).max(90).describe("Length of the campaign in days."),
  objective: z
    .enum(["awareness", "consideration", "conversion"])
    .describe("Drives the assumed click-through rate and the bid strategy."),
  allocations: z
    .array(
      z.object({
        publisher_id: z.string().describe("Must be an id returned by search_publishers."),
        weight: z
          .number()
          .min(0)
          .max(100)
          .describe("Relative emphasis. Any positive scale; these are normalised for you."),
        rationale: z
          .string()
          .describe("Why this publisher gets this much of the budget, in one sentence."),
      }),
    )
    .min(2)
    .max(6)
    .describe("The publishers to run on, with their relative emphasis."),
  assumed_conversion_rate: z
    .number()
    .min(0.01)
    .max(0.2)
    .describe(
      "Share of clicks expected to become orders. These publishers are retail environments where the shopper is already in a buying context, so conversion runs far higher than open-web display: typically 5-12 percent. Use 0.08 unless the brief suggests the purchase needs unusual consideration, in which case go lower.",
    ),
  advertiser_aov_usd: z
    .number()
    .nullable()
    .describe(
      "The advertiser's own average order value if their brief implies a price point. Pass null to fall back to each publisher's catalog AOV.",
    ),
  budget_rationale: z
    .string()
    .describe("Why this budget, flight length and objective suit this advertiser."),
});

type Input = z.infer<typeof input>;

/**
 * The arithmetic boundary of the system. The model supplies judgment — which
 * publishers, relative emphasis, what to assume — and every resulting number is
 * computed here by a pure function. The model receives only a rounded digest to
 * quote from; the authoritative plan goes into artifacts and is merged into the
 * response server-side.
 */
export const buildCampaignPlan: Tool<Input, unknown> = {
  name: "build_campaign_plan",
  description:
    "Compute the campaign economics. You supply the publishers, their relative weights and your assumptions; this returns exact budget allocation, CPM, impressions, CPA, ROAS, bid strategy and any unit-economics warnings. Never calculate these numbers yourself — call this tool. Call it once you have settled on your publisher shortlist.",
  input,

  async execute(raw, ctx) {
    ctx.emit({ type: "phase", phase: "planning" });
    ctx.emit({ type: "tool", name: "build_campaign_plan", status: "start" });

    const known = raw.allocations.filter((a) => ctx.catalog.publisher(a.publisher_id));
    if (known.length < 2) {
      return {
        error:
          "At least two allocations must reference publisher ids returned by search_publishers.",
        received: raw.allocations.map((a) => a.publisher_id),
      };
    }

    const request: PlanRequest = { ...raw, allocations: known };
    const plan = buildPlan(request, ctx.catalog.publishers());

    ctx.artifacts.plan = plan;
    ctx.artifacts.planRequest = request;
    ctx.emit({ type: "tool", name: "build_campaign_plan", status: "done" });

    return {
      totals: {
        budget_usd: plan.totals.budget_usd.value,
        impressions: plan.totals.impressions.value,
        orders: plan.totals.orders.value,
        blended_cpa_usd: plan.totals.blended_cpa_usd.value,
        blended_roas: plan.totals.blended_roas.value,
      },
      daily_budget_usd: plan.daily_budget_usd.value,
      bid_strategy: {
        type: plan.bid_strategy.type.value,
        target_cpc_usd: plan.bid_strategy.target_cpc_usd.value,
      },
      allocations: plan.allocations.map((row) => ({
        publisher_id: row.publisher_id,
        name: row.publisher_name,
        budget_usd: row.budget_usd.value,
        cpm_usd: row.cpm_usd.value,
        impressions: row.impressions.value,
        est_cpa_usd: row.est_cpa_usd.value,
        est_roas: row.est_roas.value,
      })),
      guardrails: plan.guardrails.map((g) => `[${g.severity}] ${g.message}`),
    };
  },
};
