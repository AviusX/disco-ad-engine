"use client";

import { m } from "motion/react";
import type { ComponentProps } from "react";

import { useMotionSafe } from "@/components/motion/variants";
import { cn, formatPercent } from "@/lib/utils";

export type ScoreBarSegment = {
  /** Absolute 0–1 share of the track width. */
  value: number;
  label: string;
  /** Tailwind fill class using a design token, e.g. `bg-source-computed`. */
  className?: string;
};

type ScoreBarProps = Omit<ComponentProps<"div">, "children"> & {
  value: number;
  segments?: ScoreBarSegment[];
  animate?: boolean;
};

export function ScoreBar({
  value,
  segments,
  animate = false,
  className,
  ...props
}: ScoreBarProps) {
  const motionSafe = useMotionSafe();
  const clamped = Math.min(1, Math.max(0, value));
  const shouldAnimate = animate && motionSafe;

  return (
    <div className={cn("flex items-center gap-3", className)} {...props}>
      <div
        className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-raised"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        aria-label={
          segments?.map((s) => s.label).join(", ") || "Score"
        }
      >
        {segments && segments.length > 0 ? (
          <m.div
            className="flex h-full w-full origin-left"
            initial={shouldAnimate ? { scaleX: 0 } : false}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {segments.map((seg) => {
              const width = Math.min(1, Math.max(0, seg.value)) * 100;
              return (
                <div
                  key={seg.label}
                  title={seg.label}
                  className={cn("h-full", seg.className ?? "bg-accent")}
                  style={{ width: `${width}%` }}
                />
              );
            })}
          </m.div>
        ) : (
          <m.div
            className="h-full w-full origin-left rounded-full bg-accent"
            initial={shouldAnimate ? { scaleX: 0 } : false}
            animate={{ scaleX: clamped }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
        )}
      </div>
      <span className="tnum shrink-0 text-sm text-muted">
        {formatPercent(clamped)}
      </span>
    </div>
  );
}
