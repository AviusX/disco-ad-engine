"use client";

/**
 * The stacked budget-split bar. Segment width comes from a static
 * `flexGrow` style (real layout, set once per render) — only the entrance
 * animation runs, and it animates `scaleX` from a `transform-origin: left`,
 * never the `flexGrow`/`width` itself, so the browser never has to
 * recompute layout on every animation frame.
 */
import { useState } from "react";
import { m } from "motion/react";
import type { AllocationRow } from "@/lib/domain/campaign";
import type { Explained } from "@/lib/domain/explained";
import { computed } from "@/lib/domain/explained";
import { Stat } from "@/components/explain";
import { useMotionSafe } from "@/components/motion/variants";
import { cn, formatUsd } from "@/lib/utils";

type AllocationBarProps = {
  allocations: AllocationRow[];
  totalBudget: number;
};

// A single-hue ramp rather than distinct colours. The four `source-*` colours
// are reserved for provenance and their legend sits directly above this bar, so
// reusing them here would make the same colour mean two different things within
// a few hundred pixels. Descending weight also reads as descending budget.
const SEGMENT_PALETTE = [
  "bg-accent",
  "bg-accent/75",
  "bg-accent/55",
  "bg-accent/40",
  "bg-accent/28",
  "bg-accent/20",
] as const;

function segmentColorClass(index: number): string {
  return SEGMENT_PALETTE[Math.min(index, SEGMENT_PALETTE.length - 1)];
}

function shareOf(row: AllocationRow, totalBudget: number): Explained<number> {
  const share = totalBudget > 0 ? row.budget_usd.value / totalBudget : 0;
  return computed(
    share,
    `${row.publisher_name} receives ${(share * 100).toFixed(1)}% of the ${formatUsd(totalBudget)} total budget.`,
    "share = budget_usd / total_budget_usd",
    { budget_usd: row.budget_usd.value, total_budget_usd: totalBudget },
  );
}

export function AllocationBar({ allocations, totalBudget }: AllocationBarProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const motionSafe = useMotionSafe();

  if (allocations.length === 0) {
    return <p className="text-sm text-faint">No budget has been allocated to any publisher yet.</p>;
  }

  function activate(id: string) {
    setActiveId(id);
  }

  function deactivate() {
    setActiveId(null);
  }

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Budget allocation by publisher"
        className="flex h-10 w-full overflow-hidden rounded-md border border-line-strong bg-raised"
      >
        {allocations.map((row, index) => {
          const share = shareOf(row, totalBudget);
          const isDimmed = activeId !== null && activeId !== row.publisher_id;

          return (
            <m.button
              key={row.publisher_id}
              type="button"
              style={{ flexGrow: Math.max(share.value, 0.001), transformOrigin: "left" }}
              className={cn(
                "h-full min-w-[3px] outline-none transition-opacity duration-200",
                "focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset",
                segmentColorClass(index),
                isDimmed ? "opacity-40" : "opacity-100",
              )}
              initial={motionSafe ? { scaleX: 0 } : false}
              animate={{ scaleX: 1 }}
              transition={{
                duration: 0.45,
                ease: [0.16, 1, 0.3, 1],
                delay: motionSafe ? index * 0.03 : 0,
              }}
              onMouseEnter={() => activate(row.publisher_id)}
              onMouseLeave={deactivate}
              onFocus={() => activate(row.publisher_id)}
              onBlur={deactivate}
              aria-label={`${row.publisher_name}: ${formatUsd(row.budget_usd.value)}, ${(share.value * 100).toFixed(1)}% of total budget`}
            />
          );
        })}
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 list-none">
        {allocations.map((row, index) => {
          const share = shareOf(row, totalBudget);
          const isActive = activeId === row.publisher_id;

          return (
            <li
              key={row.publisher_id}
              onMouseEnter={() => activate(row.publisher_id)}
              onMouseLeave={deactivate}
              className={cn(
                "flex items-center gap-2 rounded-sm px-1.5 py-1 transition-colors",
                isActive && "bg-overlay",
              )}
            >
              <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", segmentColorClass(index))} />
              <span className={cn("text-sm", isActive ? "text-ink" : "text-muted")}>{row.publisher_name}</span>
              <Stat value={row.budget_usd} format="usd" label={`Budget on ${row.publisher_name}`} size="sm" />
              <Stat value={share} format="percent" label={`Share of total budget for ${row.publisher_name}`} size="sm" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
