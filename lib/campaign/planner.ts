/**
 * The deterministic economics engine. Every dollar figure the advertiser
 * sees is computed here from an LLM's judgment call (which publishers, what
 * relative emphasis, what to assume) — never emitted by the model itself.
 *
 * Pure and isomorphic: no `node:*`, no `lib/data/*`, publishers are passed
 * in as an argument. The UI re-runs `buildPlan` client-side on every
 * assumption-slider drag with zero LLM calls, so nothing here may touch the
 * filesystem, `process`, or any other host-specific API.
 */
import { assumed, computed, explained, fromModel } from "@/lib/domain/explained";
import type { Publisher } from "@/lib/domain/catalog";
import { usd } from "@/lib/domain/format";
import type {
  AllocationRow,
  AssumptionKnob,
  BidStrategy,
  CampaignPlan,
  Objective,
  PlanRequest,
} from "@/lib/domain/campaign";
import { evaluateGuardrails } from "@/lib/campaign/guardrails";
import { CTR_BY_OBJECTIVE, estimateCpm, medianAov } from "@/lib/campaign/rate-card";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundCount(value: number): number {
  return Math.round(value);
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Splits `totalBudgetUsd` across `weights` so the result sums to exactly
 * `totalBudgetUsd` to the cent. Naive per-row rounding (round each share
 * independently) leaves the total off by a cent or two whenever the shares
 * don't happen to round in opposite directions — with N publishers that
 * error compounds every time a slider moves. The largest-remainder method
 * fixes this: floor every share to whole cents (so the sum is always <= the
 * total), then hand out the leftover cents one at a time to the rows whose
 * fractional part was closest to rounding up. That keeps each row's
 * individual rounding error minimal while guaranteeing the sum is exact.
 */
export function allocateBudgetByLargestRemainder(
  weights: number[],
  totalBudgetUsd: number,
): number[] {
  const n = weights.length;
  if (n === 0) return [];

  const totalCents = Math.round(totalBudgetUsd * 100);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  // Degenerate input (all weights zero, or an empty emphasis signal): fall
  // back to an even split rather than dividing by zero. This keeps the
  // total exact and avoids NaN propagating into every downstream figure.
  const shares =
    totalWeight > 0 ? weights.map((w) => w / totalWeight) : weights.map(() => 1 / n);

  const exactCents = shares.map((share) => share * totalCents);
  const flooredCents = exactCents.map((cents) => Math.floor(cents));
  const remainders = exactCents.map((cents, i) => cents - flooredCents[i]);

  const allocatedCents = flooredCents.reduce((sum, c) => sum + c, 0);
  const leftoverCents = totalCents - allocatedCents;

  const byRemainderDesc = remainders
    .map((remainder, index) => ({ remainder, index }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  const resultCents = [...flooredCents];
  for (let i = 0; i < leftoverCents; i++) {
    resultCents[byRemainderDesc[i % n].index] += 1;
  }

  return resultCents.map((cents) => cents / 100);
}

function buildAllocationRow(
  allocation: PlanRequest["allocations"][number],
  publisher: Publisher,
  budgetUsd: number,
  totalWeight: number,
  request: PlanRequest,
  medianAovUsd: number,
): AllocationRow {
  const ctr = CTR_BY_OBJECTIVE[request.objective];

  const budget_usd = computed(
    roundCurrency(budgetUsd),
    `Weight ${allocation.weight} of ${totalWeight} total weight across this plan's ` +
      `publishers, applied to the ${usd(request.total_budget_usd)} total budget and ` +
      `rounded to the nearest cent using largest-remainder allocation, so every row sums ` +
      `exactly to the total budget.`,
    "budget_usd = weight / total_weight * total_budget_usd (largest-remainder rounded)",
    { weight: allocation.weight, total_weight: totalWeight, total_budget_usd: request.total_budget_usd },
  );

  const cpm_usd = estimateCpm(publisher, medianAovUsd);

  const impressionsRaw = (budget_usd.value / cpm_usd.value) * 1000;
  const impressions = computed(
    roundCount(impressionsRaw),
    `${usd(budget_usd.value)} at an estimated ${usd(cpm_usd.value)} CPM buys ` +
      `this many thousand-impression blocks on ${publisher.name}.`,
    "impressions = budget_usd / cpm_usd * 1000",
    { budget_usd: budget_usd.value, cpm_usd: cpm_usd.value },
  );

  const inventoryOverFlight = publisher.monthly_impressions * (request.flight_days / 30);
  const share_of_voice = computed(
    roundTo(impressions.value / inventoryOverFlight, 4),
    `${publisher.name} serves about ${(publisher.monthly_impressions / 1e6).toFixed(1)}M ` +
      `impressions a month; over a ${request.flight_days}-day flight that is roughly ` +
      `${Math.round(inventoryOverFlight).toLocaleString()} impressions of available inventory, ` +
      `of which this plan would buy the share shown.`,
    "share_of_voice = impressions / (monthly_impressions * flight_days / 30)",
    {
      impressions: impressions.value,
      monthly_impressions: publisher.monthly_impressions,
      flight_days: request.flight_days,
    },
  );

  const clicksRaw = impressions.value * ctr;
  const clicks = computed(
    roundCount(clicksRaw),
    `A ${(ctr * 100).toFixed(2)}% click-through rate is assumed for ${request.objective} ` +
      `creative on commerce/retail-media display.`,
    "clicks = impressions * ctr_for_objective",
    { impressions: impressions.value, ctr },
  );

  const ordersRaw = clicks.value * request.assumed_conversion_rate;
  const orders = computed(
    roundCount(ordersRaw),
    `${(request.assumed_conversion_rate * 100).toFixed(2)}% of clicks are assumed to convert ` +
      `into an order, per the assumed conversion rate knob.`,
    "orders = clicks * assumed_conversion_rate",
    { clicks: clicks.value, assumed_conversion_rate: request.assumed_conversion_rate },
  );

  const est_cpa_usd =
    orders.value <= 0
      ? computed(
          0,
          `${publisher.name} is projected to generate zero orders at these assumptions, so ` +
            `cost per acquisition is not computable here — see the guardrail below instead of ` +
            `an infinite or undefined CPA.`,
          "est_cpa_usd = budget_usd / orders (undefined when orders = 0)",
          { budget_usd: budget_usd.value, orders: orders.value },
        )
      : computed(
          roundCurrency(budget_usd.value / orders.value),
          `Spending ${usd(budget_usd.value)} to generate an estimated ` +
            `${orders.value.toLocaleString()} orders on ${publisher.name}.`,
          "est_cpa_usd = budget_usd / orders",
          { budget_usd: budget_usd.value, orders: orders.value },
        );

  const usedAdvertiserAov = request.advertiser_aov_usd != null;
  const basketValue = request.advertiser_aov_usd ?? publisher.avg_order_value_usd;
  const est_revenue_usd = computed(
    roundCurrency(orders.value * basketValue),
    usedAdvertiserAov
      ? `Revenue is orders multiplied by the advertiser's own stated average order value of ` +
        `${usd(basketValue)}.`
      : `No advertiser AOV was supplied, so revenue falls back to ${publisher.name}'s own ` +
        `catalog average order value of ${usd(basketValue)} — this is the catalog data ` +
        `doing real work in the absence of a first-party number.`,
    "est_revenue_usd = orders * basket_value",
    { orders: orders.value, basket_value: basketValue },
  );

  const est_roas =
    budget_usd.value <= 0
      ? computed(
          0,
          `No budget is allocated to ${publisher.name}, so return on ad spend is not ` +
            `applicable here.`,
          "est_roas = est_revenue_usd / budget_usd (undefined when budget = 0)",
          { est_revenue_usd: est_revenue_usd.value, budget_usd: budget_usd.value },
        )
      : computed(
          roundTo(est_revenue_usd.value / budget_usd.value, 2),
          `Every dollar spent on ${publisher.name} is projected to return ` +
            `${usd(roundTo(est_revenue_usd.value / budget_usd.value, 2))} in revenue.`,
          "est_roas = est_revenue_usd / budget_usd",
          { est_revenue_usd: est_revenue_usd.value, budget_usd: budget_usd.value },
        );

  return {
    publisher_id: publisher.id,
    publisher_name: publisher.name,
    weight: allocation.weight,
    model_rationale: allocation.rationale,
    budget_usd,
    cpm_usd,
    impressions,
    share_of_voice,
    clicks,
    orders,
    est_cpa_usd,
    est_revenue_usd,
    est_roas,
  };
}

function sumExplained(rows: AllocationRow[], pick: (row: AllocationRow) => number): number {
  return rows.reduce((sum, row) => sum + pick(row), 0);
}

function buildTotals(rows: AllocationRow[]): CampaignPlan["totals"] {
  const totalBudget = sumExplained(rows, (r) => r.budget_usd.value);
  const totalImpressions = sumExplained(rows, (r) => r.impressions.value);
  const totalClicks = sumExplained(rows, (r) => r.clicks.value);
  const totalOrders = sumExplained(rows, (r) => r.orders.value);
  const totalRevenue = sumExplained(rows, (r) => r.est_revenue_usd.value);

  const blended_cpa_usd =
    totalOrders <= 0
      ? computed(
          0,
          `The plan is projected to generate zero orders in total, so a blended cost per ` +
            `acquisition cannot be computed — see the guardrails below.`,
          "blended_cpa_usd = total_budget_usd / total_orders (undefined when total_orders = 0)",
          { total_budget_usd: totalBudget, total_orders: totalOrders },
        )
      : computed(
          roundCurrency(totalBudget / totalOrders),
          `Across all publishers, ${usd(totalBudget)} in spend is projected to produce ` +
            `${totalOrders.toLocaleString()} orders.`,
          "blended_cpa_usd = total_budget_usd / total_orders",
          { total_budget_usd: totalBudget, total_orders: totalOrders },
        );

  const blended_roas =
    totalBudget <= 0
      ? computed(
          0,
          `No budget is allocated across the plan, so blended return on ad spend is not ` +
            `applicable.`,
          "blended_roas = total_revenue_usd / total_budget_usd (undefined when total_budget = 0)",
          { total_revenue_usd: totalRevenue, total_budget_usd: totalBudget },
        )
      : computed(
          roundTo(totalRevenue / totalBudget, 2),
          `Across all publishers, every dollar spent is projected to return ` +
            `${usd(roundTo(totalRevenue / totalBudget, 2))} in revenue.`,
          "blended_roas = total_revenue_usd / total_budget_usd",
          { total_revenue_usd: totalRevenue, total_budget_usd: totalBudget },
        );

  return {
    budget_usd: computed(
      roundCurrency(totalBudget),
      "Sum of every publisher's allocated budget.",
      "total_budget_usd = sum(budget_usd)",
      { row_count: rows.length },
    ),
    impressions: computed(
      roundCount(totalImpressions),
      "Sum of every publisher's projected impressions.",
      "total_impressions = sum(impressions)",
      { row_count: rows.length },
    ),
    clicks: computed(
      roundCount(totalClicks),
      "Sum of every publisher's projected clicks.",
      "total_clicks = sum(clicks)",
      { row_count: rows.length },
    ),
    orders: computed(
      roundCount(totalOrders),
      "Sum of every publisher's projected orders.",
      "total_orders = sum(orders)",
      { row_count: rows.length },
    ),
    revenue_usd: computed(
      roundCurrency(totalRevenue),
      "Sum of every publisher's projected revenue.",
      "total_revenue_usd = sum(est_revenue_usd)",
      { row_count: rows.length },
    ),
    blended_cpa_usd,
    blended_roas,
  };
}

function bidStrategyTypeFor(objective: Objective): string {
  switch (objective) {
    case "awareness":
      return "Maximise reach, CPM-capped";
    case "consideration":
      return "Target CPC";
    case "conversion":
      return "Target CPA with a CPC ceiling";
  }
}

function buildBidStrategy(rows: AllocationRow[], request: PlanRequest): BidStrategy {
  const ctr = CTR_BY_OBJECTIVE[request.objective];
  const totalBudget = sumExplained(rows, (r) => r.budget_usd.value);

  // Budget-weighted so a publisher with a bigger share of spend has a bigger
  // say in the blended target — a $50 CPM publisher getting 5% of budget
  // shouldn't drag the whole plan's bid ceiling up.
  const weightedTargetCpc =
    totalBudget > 0
      ? sumExplained(rows, (r) => r.budget_usd.value * (r.cpm_usd.value / 1000 / ctr)) /
        totalBudget
      : 0;

  const targetCpc = roundTo(weightedTargetCpc, 2);
  const floor = roundTo(targetCpc * 0.7, 2);
  const ceiling = roundTo(targetCpc * 1.3, 2);

  const target_cpc_usd = computed(
    targetCpc,
    `Derived from each publisher's modelled CPM and the ${(ctr * 100).toFixed(2)}% CTR assumed ` +
      `for a ${request.objective} objective, weighted by how much budget each publisher gets.`,
    "target_cpc_usd = budget_weighted_avg(cpm_usd / 1000 / ctr)",
    { total_budget_usd: totalBudget, ctr },
  );

  const cpc_floor_usd = computed(
    floor,
    "Bidding below 70% of the target CPC under-delivers and typically loses the auction.",
    "cpc_floor_usd = target_cpc_usd * 0.7",
    { target_cpc_usd: targetCpc },
  );

  const cpc_ceiling_usd = computed(
    ceiling,
    "Bidding above 130% of the target CPC overpays relative to the modelled value of a click.",
    "cpc_ceiling_usd = target_cpc_usd * 1.3",
    { target_cpc_usd: targetCpc },
  );

  const type = fromModel(
    bidStrategyTypeFor(request.objective),
    `The bid strategy follows directly from the campaign objective: ${request.objective}.`,
  );

  const isAccelerated = request.flight_days < 14;
  const pacing = explained(
    isAccelerated ? "Accelerated" : "Even daily pacing",
    "computed",
    isAccelerated
      ? `A ${request.flight_days}-day flight is short enough that pacing evenly would risk ` +
        `under-spending if delivery is slow to ramp, so budget is front-loaded.`
      : `A ${request.flight_days}-day flight is long enough to pace evenly across the whole ` +
        `window without risking under-delivery.`,
    {
      formula: "pacing = 'Accelerated' if flight_days < 14 else 'Even daily pacing'",
      inputs: { flight_days: request.flight_days },
    },
  );

  return { type, target_cpc_usd, cpc_floor_usd, cpc_ceiling_usd, pacing };
}

function buildAssumptionKnobs(request: PlanRequest): AssumptionKnob[] {
  return [
    {
      key: "total_budget_usd",
      label: "Total budget",
      value: request.total_budget_usd,
      min: 500,
      max: 100000,
      step: 500,
      unit: "usd",
      rationale:
        "Drives every allocated budget, and therefore every downstream impression, click, " +
        "order, and revenue figure in the plan.",
    },
    {
      key: "flight_days",
      label: "Flight length",
      value: request.flight_days,
      min: 7,
      max: 90,
      step: 7,
      unit: "days",
      rationale:
        "Sets the daily budget, the share-of-voice window against each publisher's monthly " +
        "inventory, and whether pacing is accelerated or even.",
    },
    {
      key: "assumed_conversion_rate",
      label: "Assumed conversion rate",
      value: request.assumed_conversion_rate,
      min: 0.01,
      max: 0.2,
      step: 0.005,
      unit: "percent",
      rationale:
        "Converts projected clicks into projected orders, which drives estimated CPA, " +
        "revenue, and ROAS for every publisher.",
    },
  ];
}

export function buildPlan(request: PlanRequest, publishers: Publisher[]): CampaignPlan {
  const publisherById = new Map(publishers.map((p) => [p.id, p]));
  const medianAovUsd = medianAov(publishers);

  const resolvedAllocations = request.allocations.flatMap((allocation) => {
    const publisher = publisherById.get(allocation.publisher_id);
    return publisher ? [{ allocation, publisher }] : [];
  });

  const totalWeight = resolvedAllocations.reduce((sum, r) => sum + r.allocation.weight, 0);
  const budgets = allocateBudgetByLargestRemainder(
    resolvedAllocations.map((r) => r.allocation.weight),
    request.total_budget_usd,
  );

  const allocations = resolvedAllocations.map(({ allocation, publisher }, i) =>
    buildAllocationRow(allocation, publisher, budgets[i], totalWeight, request, medianAovUsd),
  );

  const totals = buildTotals(allocations);
  const bid_strategy = buildBidStrategy(allocations, request);
  const guardrails = evaluateGuardrails(allocations, request, publishers);
  const assumptions = buildAssumptionKnobs(request);

  return {
    request,
    objective: fromModel(
      request.objective,
      `The campaign's stated goal, which determines the click-through rate assumption and bid ` +
        `strategy used throughout this plan.`,
    ),
    flight_days: assumed(
      request.flight_days,
      "How long this plan's budget is spread across. Editable via the flight length knob.",
    ),
    daily_budget_usd: computed(
      roundCurrency(request.total_budget_usd / request.flight_days),
      `${usd(request.total_budget_usd)} spread evenly across ${request.flight_days} days.`,
      "daily_budget_usd = total_budget_usd / flight_days",
      { total_budget_usd: request.total_budget_usd, flight_days: request.flight_days },
    ),
    allocations,
    totals,
    bid_strategy,
    guardrails,
    assumptions,
  };
}
