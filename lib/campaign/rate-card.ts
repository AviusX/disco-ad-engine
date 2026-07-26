/**
 * The catalog carries no CPM field, so display rates are modelled from the
 * two signals that actually move retail-media pricing: audience affluence
 * (income tier) and audience value (average order value). Pure and
 * isomorphic — no I/O, safe to re-run in the browser on every slider drag.
 */
import type { Explained } from "@/lib/domain/explained";
import { computed } from "@/lib/domain/explained";
import type { IncomeTier, Publisher } from "@/lib/domain/catalog";
import type { Objective } from "@/lib/domain/campaign";
import { usd } from "@/lib/domain/format";

export const BASE_CPM = 12;

export const INCOME_MULT: Record<IncomeTier, number> = {
  mid: 0.9,
  "mid-high": 1.1,
  high: 1.35,
};

const CPM_FLOOR = 6;
const CPM_CEILING = 30;

/**
 * Click-through rates for commerce/retail-media display, by objective.
 * These are assumptions, not catalog facts: awareness creative is priced for
 * reach and gets browsed past; conversion creative is targeted at
 * already-warm intent and clicks at roughly 3.5x the awareness rate.
 */
export const CTR_BY_OBJECTIVE: Record<Objective, number> = {
  awareness: 0.002,
  consideration: 0.004,
  conversion: 0.007,
};

export function medianAov(publishers: Publisher[]): number {
  if (publishers.length === 0) return 0;
  const sorted = [...publishers.map((p) => p.avg_order_value_usd)].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * sqrt() deliberately damps AOV outliers: a $198-AOV publisher would price
 * at ~7x a $28-AOV one under a linear model, which overstates how much
 * affluent-audience inventory actually costs relative to mass-market
 * inventory. The square root compresses that spread to a more defensible
 * ~2.6x while still rewarding higher-value audiences.
 */
export function estimateCpm(publisher: Publisher, medianAovUsd: number): Explained<number> {
  const incomeMult = INCOME_MULT[publisher.audience.income_tier];
  const raw = BASE_CPM * incomeMult * Math.sqrt(publisher.avg_order_value_usd / medianAovUsd);
  const value = Math.round(clamp(raw, CPM_FLOOR, CPM_CEILING) * 100) / 100;

  return computed(
    value,
    `No rate card was supplied for ${publisher.name}, so this is modelled from its ` +
      `${publisher.audience.income_tier} income audience and its $${publisher.avg_order_value_usd} ` +
      `average order value against the catalog median of ${usd(medianAovUsd)}. ` +
      `Treat it as an estimate, not a vendor quote.`,
    "clamp(BASE_CPM * INCOME_MULT[income_tier] * sqrt(aov / medianAov), 6, 30)",
    {
      BASE_CPM,
      income_tier: publisher.audience.income_tier,
      INCOME_MULT: incomeMult,
      aov: publisher.avg_order_value_usd,
      medianAov: medianAovUsd,
    },
  );
}
