"use client";

/**
 * The campaign configuration panel — budget, targeting, bid strategy,
 * projected economics, and guardrails, all wired through `Stat` so every
 * figure carries its provenance.
 *
 * The centrepiece is live recomputation: `lib/campaign/planner.ts` is a
 * pure function with no `node:` imports, so it is safe to call directly in
 * this client component. Moving an assumption slider updates the
 * `PlanRequest` in state and re-runs the exact same planner that produced
 * the server-side plan — same code path, same arithmetic, so the result is
 * trustworthy without a network round trip or another model call.
 */
import { Fragment, useState } from "react";
import { m } from "motion/react";
import type {
  AllocationRow,
  AssumptionKnob,
  BidStrategy,
  CampaignPlan,
  PlanRequest,
} from "@/lib/domain/campaign";
import type { Explained } from "@/lib/domain/explained";
import { explained } from "@/lib/domain/explained";
import type { Publisher } from "@/lib/domain/catalog";
import { buildPlan } from "@/lib/campaign/planner";
import { getPublisher, publishers } from "@/lib/catalog-client";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { StatFormat } from "@/components/explain";
import { SourceLegend, Stat } from "@/components/explain";
import { AllocationBar } from "./AllocationBar";
import { AssumptionControls } from "./AssumptionControls";
import { GuardrailList } from "./GuardrailList";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";

type CampaignPanelProps = {
  plan: CampaignPlan;
};

type TargetingProfile = {
  ageRange: Explained<string>;
  genderSkew: Explained<string>;
  incomeTiers: Explained<string>;
  topGeos: Explained<string>;
};

function capitalize(value: string): string {
  return value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);
}

function parseAgeRange(ageSkew: string): [number, number] | null {
  const [lowRaw, highRaw] = ageSkew.split("-");
  const low = Number(lowRaw);
  const high = Number(highRaw);
  return Number.isFinite(low) && Number.isFinite(high) ? [low, high] : null;
}

/**
 * Synthesises a targeting summary from the catalog audiences of the
 * publishers this plan actually funds — deliberately not a separate model
 * judgment, so it is labelled and computed the same way as any other
 * derived figure.
 */
function synthesizeTargeting(allocations: AllocationRow[]): TargetingProfile | null {
  const rows = allocations
    .map((row) => ({ row, publisher: getPublisher(row.publisher_id) }))
    .filter((entry): entry is { row: AllocationRow; publisher: Publisher } => Boolean(entry.publisher));

  if (rows.length === 0) return null;

  const publisherNames = rows.map(({ publisher }) => publisher.name).join(", ");
  const totalBudget = rows.reduce((sum, { row }) => sum + row.budget_usd.value, 0);

  let minAge = Infinity;
  let maxAge = -Infinity;
  const ageInputs: Record<string, string> = {};
  for (const { publisher } of rows) {
    ageInputs[publisher.name] = publisher.audience.age_skew;
    const parsed = parseAgeRange(publisher.audience.age_skew);
    if (!parsed) continue;
    minAge = Math.min(minAge, parsed[0]);
    maxAge = Math.max(maxAge, parsed[1]);
  }
  const ageRangeValue = Number.isFinite(minAge) && Number.isFinite(maxAge) ? `${minAge}-${maxAge}` : "Unknown";

  let femaleWeighted = 0;
  let maleWeighted = 0;
  let otherWeighted = 0;
  const genderInputs: Record<string, string> = {};
  for (const { row, publisher } of rows) {
    const weight = totalBudget > 0 ? row.budget_usd.value / totalBudget : 1 / rows.length;
    femaleWeighted += publisher.audience.gender_split.female * weight;
    maleWeighted += publisher.audience.gender_split.male * weight;
    otherWeighted += publisher.audience.gender_split.other * weight;
    genderInputs[publisher.name] = `${Math.round(publisher.audience.gender_split.female * 100)}% female`;
  }
  const dominantShare = Math.max(femaleWeighted, maleWeighted, otherWeighted);
  const genderValue =
    dominantShare < 0.55
      ? "Balanced across genders"
      : dominantShare === femaleWeighted
        ? `Skews female (${Math.round(femaleWeighted * 100)}%)`
        : dominantShare === maleWeighted
          ? `Skews male (${Math.round(maleWeighted * 100)}%)`
          : `Skews other (${Math.round(otherWeighted * 100)}%)`;

  const incomeTierRank: Record<Publisher["audience"]["income_tier"], number> = { mid: 0, "mid-high": 1, high: 2 };
  const incomeTiers = Array.from(new Set(rows.map(({ publisher }) => publisher.audience.income_tier))).sort(
    (a, b) => incomeTierRank[a] - incomeTierRank[b],
  );

  const topGeos = Array.from(new Set(rows.flatMap(({ publisher }) => publisher.audience.top_geos))).sort();

  return {
    ageRange: explained(
      ageRangeValue,
      "computed",
      `Combined age range across the audiences of every publisher this plan funds: ${publisherNames}. ` +
        `Not a separate targeting decision — it falls directly out of which publishers were allocated budget.`,
      {
        formula: "min(publisher.audience.age_skew.low) – max(publisher.audience.age_skew.high)",
        inputs: ageInputs,
      },
    ),
    genderSkew: explained(
      genderValue,
      "computed",
      `Budget-weighted average of each funded publisher's gender split, so a publisher receiving more ` +
        `spend has proportionally more influence on the overall skew: ${publisherNames}.`,
      { formula: "budget_weighted_avg(publisher.audience.gender_split.female)", inputs: genderInputs },
    ),
    incomeTiers: explained(
      incomeTiers.join(", "),
      "computed",
      `Union of the income tiers of every publisher this plan funds — an advertiser reaching all of these ` +
        `tiers by virtue of the publisher mix, not a targeting rule set independently.`,
      {
        formula: "union(publisher.audience.income_tier)",
        inputs: Object.fromEntries(rows.map(({ publisher }) => [publisher.name, publisher.audience.income_tier])),
      },
    ),
    topGeos: explained(
      topGeos.join(", "),
      "computed",
      `Union of the top geographies of every publisher this plan funds.`,
      {
        formula: "union(publisher.audience.top_geos)",
        inputs: Object.fromEntries(
          rows.map(({ publisher }) => [publisher.name, publisher.audience.top_geos.join(" / ")]),
        ),
      },
    ),
  };
}

function KpiTile({
  label,
  value,
  format,
  size = "lg",
}: {
  label: string;
  value: Explained<number> | Explained<string>;
  format?: StatFormat;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  return (
    <div className="space-y-1.5 rounded-lg border border-line bg-raised p-4">
      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-faint">{label}</p>
      <Stat value={value} format={format} label={label} size={size} />
    </div>
  );
}

function AllocationTable({ allocations }: { allocations: AllocationRow[] }) {
  if (allocations.length === 0) {
    return <p className="text-sm text-faint">No publishers have been allocated budget in this plan.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[780px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line bg-overlay text-left text-[10px] uppercase tracking-wide text-faint">
            <th scope="col" className="px-4 py-2.5 font-medium">
              Publisher
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              Budget
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              CPM
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              Impressions
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              Share of voice
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              Est. CPA
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              ROAS
            </th>
          </tr>
        </thead>
        <tbody>
          {allocations.map((row) => (
            <Fragment key={row.publisher_id}>
              <tr className="border-b border-line/60">
                <td className="px-4 py-3 font-medium text-ink">{row.publisher_name}</td>
                <td className="px-4 py-3">
                  <Stat value={row.budget_usd} format="usd" label={`Budget on ${row.publisher_name}`} size="sm" />
                </td>
                <td className="px-4 py-3">
                  <Stat value={row.cpm_usd} format="usd" label={`CPM on ${row.publisher_name}`} size="sm" />
                </td>
                <td className="px-4 py-3">
                  <Stat
                    value={row.impressions}
                    format="compact"
                    label={`Impressions on ${row.publisher_name}`}
                    size="sm"
                  />
                </td>
                <td className="px-4 py-3">
                  <Stat
                    value={row.share_of_voice}
                    format="percent"
                    label={`Share of voice on ${row.publisher_name}`}
                    size="sm"
                  />
                </td>
                <td className="px-4 py-3">
                  <Stat
                    value={row.est_cpa_usd}
                    format="usd"
                    label={`Estimated CPA on ${row.publisher_name}`}
                    size="sm"
                  />
                </td>
                <td className="px-4 py-3">
                  <Stat
                    value={row.est_roas}
                    format={(value) => `${value.toFixed(2)}x`}
                    label={`Estimated ROAS on ${row.publisher_name}`}
                    size="sm"
                  />
                </td>
              </tr>
              <tr className="border-b border-line last:border-0">
                <td colSpan={7} className="px-4 pb-3 pt-0 text-xs leading-relaxed text-muted">
                  {row.model_rationale}
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TotalsRow({ totals }: { totals: CampaignPlan["totals"] }) {
  return (
    <div className="space-y-3 rounded-lg border border-line-strong bg-overlay p-4">
      <SectionHeading title="Totals" description="Summed across every allocated publisher." />
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-7">
        <Stat value={totals.budget_usd} format="usd" label="Total budget" size="md" />
        <Stat value={totals.impressions} format="compact" label="Total impressions" size="md" />
        <Stat value={totals.clicks} format="compact" label="Total clicks" size="md" />
        <Stat value={totals.orders} format="number" label="Total orders" size="md" />
        <Stat value={totals.revenue_usd} format="usd" label="Total revenue" size="md" />
        <Stat value={totals.blended_cpa_usd} format="usd" label="Blended CPA" size="md" />
        <Stat value={totals.blended_roas} format={(value) => `${value.toFixed(2)}x`} label="Blended ROAS" size="md" />
      </div>
    </div>
  );
}

function BidStrategyBlock({ bidStrategy }: { bidStrategy: BidStrategy }) {
  return (
    <div className="space-y-3">
      <SectionHeading title="Bid strategy" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <KpiTile label="Type" value={bidStrategy.type} size="md" />
        <KpiTile label="Target CPC" value={bidStrategy.target_cpc_usd} format="usd" size="md" />
        <KpiTile label="CPC floor" value={bidStrategy.cpc_floor_usd} format="usd" size="md" />
        <KpiTile label="CPC ceiling" value={bidStrategy.cpc_ceiling_usd} format="usd" size="md" />
        <KpiTile label="Pacing" value={bidStrategy.pacing} size="md" />
      </div>
    </div>
  );
}

function TargetingSummary({ targeting }: { targeting: TargetingProfile | null }) {
  return (
    <div className="space-y-3">
      <SectionHeading
        title="Targeting"
        description="Derived from the audiences of the publishers this plan actually funds, not a separate targeting decision."
      />
      {targeting === null ? (
        <p className="text-sm text-faint">No publishers are funded yet, so no targeting profile can be derived.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <KpiTile label="Age range" value={targeting.ageRange} size="md" />
          <KpiTile label="Gender skew" value={targeting.genderSkew} size="md" />
          <KpiTile label="Income tiers" value={targeting.incomeTiers} size="md" />
          <KpiTile label="Top geographies" value={targeting.topGeos} size="md" />
        </div>
      )}
    </div>
  );
}

export function CampaignPanel({ plan: originalPlan }: CampaignPanelProps) {
  const [request, setRequest] = useState<PlanRequest>(originalPlan.request);
  const motionSafe = useMotionSafe();

  // Safe because buildPlan is pure and isomorphic (no node:* imports, no
  // filesystem, publishers passed in as plain data): calling it here runs
  // the identical arithmetic that produced `originalPlan` on the server, so
  // the derived plan below is exactly as trustworthy — just instant.
  const plan = buildPlan(request, publishers);
  const targeting = synthesizeTargeting(plan.allocations);

  const isModified =
    request.total_budget_usd !== originalPlan.request.total_budget_usd ||
    request.flight_days !== originalPlan.request.flight_days ||
    request.assumed_conversion_rate !== originalPlan.request.assumed_conversion_rate;

  function handleKnobChange(key: AssumptionKnob["key"], value: number) {
    setRequest((prev) => ({ ...prev, [key]: value }));
  }

  function handleReset() {
    setRequest(originalPlan.request);
  }

  const headerStats: { label: string; value: Explained<number> | Explained<string>; format?: StatFormat }[] = [
    { label: "Objective", value: { ...plan.objective, value: capitalize(plan.objective.value) } },
    { label: "Flight length", value: plan.flight_days, format: (value) => `${value} days` },
    { label: "Daily budget", value: plan.daily_budget_usd, format: "usd" },
    { label: "Total budget", value: plan.totals.budget_usd, format: "usd" },
  ];

  return (
    <m.div layoutId="section-campaign">
      <Card className="space-y-8 p-6">
        <SectionHeading
          title="Campaign plan"
          description="Every value below is computed, not invented — hover, focus, or click any figure to see exactly how."
          actions={<SourceLegend />}
        />

        <m.div
          variants={staggerContainer(0.06)}
          initial={motionSafe ? "hidden" : false}
          animate="visible"
          className="space-y-8"
        >
          <m.section variants={fadeUp} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {headerStats.map((stat) => (
              <KpiTile key={stat.label} label={stat.label} value={stat.value} format={stat.format} size="lg" />
            ))}
          </m.section>

          <m.section variants={fadeUp} className="space-y-3">
            <SectionHeading title="Budget allocation" />
            <AllocationBar allocations={plan.allocations} totalBudget={plan.totals.budget_usd.value} />
          </m.section>

          <m.section variants={fadeUp} className="space-y-3">
            <SectionHeading title="Publishers" count={plan.allocations.length} />
            <AllocationTable allocations={plan.allocations} />
          </m.section>

          <m.div variants={fadeUp}>
            <TotalsRow totals={plan.totals} />
          </m.div>

          <m.div variants={fadeUp}>
            <BidStrategyBlock bidStrategy={plan.bid_strategy} />
          </m.div>

          <m.div variants={fadeUp}>
            <TargetingSummary targeting={targeting} />
          </m.div>

          <m.div variants={fadeUp}>
            <GuardrailList guardrails={plan.guardrails} />
          </m.div>

          <m.div variants={fadeUp}>
            <AssumptionControls knobs={plan.assumptions} onChange={handleKnobChange} />
          </m.div>

          <m.div
            variants={fadeUp}
            className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="max-w-md text-xs leading-relaxed text-faint">
              These sliders recalculate the whole plan instantly and locally — the same deterministic planner that
              produced this plan on the server runs again in your browser, with zero network calls and no model
              involved.
            </p>
            <Button variant="subtle" size="sm" onClick={handleReset} disabled={!isModified}>
              Reset to the model&rsquo;s plan
            </Button>
          </m.div>
        </m.div>
      </Card>
    </m.div>
  );
}
