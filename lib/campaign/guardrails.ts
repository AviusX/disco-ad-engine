/**
 * The honesty checks. These exist so the plan never quietly hands an
 * advertiser a number that will not survive contact with reality — every
 * guardrail names the publisher and the actual figures involved. Pure, no
 * I/O, safe to re-run in the browser alongside the planner.
 */
import type { AllocationRow, Guardrail, PlanRequest } from "@/lib/domain/campaign";
import type { Publisher } from "@/lib/domain/catalog";

const SOV_WARN_THRESHOLD = 0.15;
const GROSS_MARGIN = 0.4;
const THIN_VOLUME_ORDERS = 50;

function basketValueFor(row: AllocationRow, request: PlanRequest, publishers: Publisher[]): number {
  const publisher = publishers.find((p) => p.id === row.publisher_id);
  return request.advertiser_aov_usd ?? publisher?.avg_order_value_usd ?? 0;
}

function checkShareOfVoice(row: AllocationRow): Guardrail | null {
  const sov = row.share_of_voice.value;
  if (sov <= SOV_WARN_THRESHOLD) return null;

  const pct = Math.round(sov * 100);
  return {
    severity: "warn",
    code: "sov_exceeded",
    publisher_id: row.publisher_id,
    message:
      `This plan would consume ${pct}% of ${row.publisher_name}'s monthly inventory. ` +
      `Above roughly 15% you should expect frequency fatigue and rising effective costs.`,
  };
}

function checkUnitEconomics(
  row: AllocationRow,
  request: PlanRequest,
  publishers: Publisher[],
): Guardrail | null {
  const orders = row.orders.value;
  if (orders <= 0) return null; // no_conversions covers this case instead

  const basketValue = basketValueFor(row, request, publishers);
  const viableCpaCeiling = basketValue * GROSS_MARGIN;
  const cpa = row.est_cpa_usd.value;
  if (cpa <= viableCpaCeiling) return null;

  const severity = cpa > viableCpaCeiling * 1.5 ? "danger" : "warn";
  return {
    severity,
    code: "cpa_above_margin",
    publisher_id: row.publisher_id,
    message:
      `Estimated CPA of $${cpa.toFixed(0)} on ${row.publisher_name} exceeds the ` +
      `$${viableCpaCeiling.toFixed(0)} you can afford at a 40% margin on its ` +
      `$${basketValue.toFixed(0)} average order value. This publisher is likely to lose ` +
      `money at these assumptions.`,
  };
}

function checkThinVolume(row: AllocationRow): Guardrail | null {
  const orders = row.orders.value;
  if (orders <= 0 || orders >= THIN_VOLUME_ORDERS) return null;

  return {
    severity: "info",
    code: "thin_volume",
    publisher_id: row.publisher_id,
    message:
      `${row.publisher_name} is projected to generate only ${Math.round(orders)} orders over ` +
      `the whole flight. Below about ${THIN_VOLUME_ORDERS} orders, results are too thin to read ` +
      `with any statistical confidence.`,
  };
}

function checkZeroConversions(row: AllocationRow): Guardrail | null {
  if (row.orders.value > 0) return null;

  return {
    severity: "danger",
    code: "no_conversions",
    publisher_id: row.publisher_id,
    message:
      `${row.publisher_name} is projected to produce zero orders at these assumptions. ` +
      `Its budget, click volume, or conversion rate is too low to register a single sale ` +
      `over the flight.`,
  };
}

export function evaluateGuardrails(
  rows: AllocationRow[],
  request: PlanRequest,
  publishers: Publisher[],
): Guardrail[] {
  const guardrails: Guardrail[] = [];

  for (const row of rows) {
    const sov = checkShareOfVoice(row);
    if (sov) guardrails.push(sov);

    const zero = checkZeroConversions(row);
    if (zero) {
      guardrails.push(zero);
    } else {
      const economics = checkUnitEconomics(row, request, publishers);
      if (economics) guardrails.push(economics);

      const thin = checkThinVolume(row);
      if (thin) guardrails.push(thin);
    }
  }

  if (guardrails.length === 0) {
    const totalBudget = rows.reduce((sum, r) => sum + r.budget_usd.value, 0);
    const totalRevenue = rows.reduce((sum, r) => sum + r.est_revenue_usd.value, 0);
    const blendedRoas = totalBudget > 0 ? totalRevenue / totalBudget : 0;

    guardrails.push({
      severity: "info",
      code: "healthy",
      publisher_id: null,
      message:
        `This plan clears every unit-economics and inventory check, with a blended ROAS of ` +
        `${blendedRoas.toFixed(2)}x across the flight.`,
    });
  }

  return guardrails;
}
