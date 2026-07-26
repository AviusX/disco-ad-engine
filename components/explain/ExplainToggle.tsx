"use client";

/**
 * The demo centrepiece and the accessible fallback: flipping this expands
 * every `Stat`'s rationale inline, so the whole output reads as an
 * annotated document without requiring hover, focus, or a pointer at all.
 */
import { useId } from "react";
import { m } from "motion/react";
import { useExplain } from "./ExplainProvider";
import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

export function ExplainToggle({ className }: { className?: string }) {
  const { explainAll, toggleExplainAll } = useExplain();
  const motionSafe = useMotionSafe();
  const reactId = useId();
  const labelId = `explain-toggle-label-${reactId}`;
  const hintId = `explain-toggle-hint-${reactId}`;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <button
        type="button"
        role="switch"
        aria-checked={explainAll}
        aria-labelledby={labelId}
        aria-describedby={hintId}
        onClick={toggleExplainAll}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full border border-line-strong transition-colors",
          "outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
          explainAll ? "bg-accent" : "bg-raised",
        )}
      >
        <m.span
          aria-hidden="true"
          className="absolute top-1 left-1 h-4 w-4 rounded-full bg-ink"
          animate={{ x: explainAll ? 20 : 0 }}
          transition={motionSafe ? { duration: 0.15, ease: [0.16, 1, 0.3, 1] } : { duration: 0 }}
        />
      </button>
      <div className="space-y-0.5">
        <p id={labelId} className="text-sm font-medium text-ink">
          Explain everything
        </p>
        <p id={hintId} className="text-xs text-faint">
          Expand every figure&rsquo;s reasoning inline, no hovering required.
        </p>
      </div>
    </div>
  );
}
