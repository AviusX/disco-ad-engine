"use client";

/**
 * The structural half of "nothing is a black box": this component's `value`
 * prop only accepts `Explained<number>` or `Explained<string>`, never a bare
 * number or string. An engineer who wires up a raw figure gets a type error,
 * not a code-review comment — the guarantee is enforced by the compiler.
 */
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence } from "motion/react";
import type { Explained } from "@/lib/domain/explained";
import { cn, formatCompact, formatPercent, formatUsd } from "@/lib/utils";
import { useExplain } from "./ExplainProvider";
import { ExplainPopover } from "./ExplainPopover";

export type StatFormat = "usd" | "compact" | "percent" | "number" | "raw" | ((value: number) => string);

export type StatProps = {
  value: Explained<number> | Explained<string>;
  format?: StatFormat;
  label?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
};

const SIZE_CLASS: Record<NonNullable<StatProps["size"]>, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-xl",
  xl: "text-3xl",
};

const SOURCE_DOT_CLASS: Record<Explained<unknown>["source"], string> = {
  catalog: "bg-source-catalog",
  computed: "bg-source-computed",
  model: "bg-source-model",
  assumption: "bg-source-assumption",
};

const SOURCE_BORDER_CLASS: Record<Explained<unknown>["source"], string> = {
  catalog: "border-source-catalog/50",
  computed: "border-source-computed/50",
  model: "border-source-model/50",
  assumption: "border-source-assumption/50",
};

function formatStatValue(value: number | string, format?: StatFormat): string {
  if (typeof value === "string") return value;
  if (typeof format === "function") return format(value);
  switch (format) {
    case "usd":
      return formatUsd(value);
    case "compact":
      return formatCompact(value);
    case "percent":
      return formatPercent(value);
    case "raw":
      return String(value);
    case "number":
    default:
      return value.toLocaleString();
  }
}

export function Stat({ value, format, label, size = "md", className }: StatProps) {
  const { explainAll, pin } = useExplain();
  // Hover and focus are tracked separately so a mouse leaving the trigger
  // doesn't close a popover a keyboard user opened by tabbing to it.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reactId = useId();
  const popoverId = `explain-popover-${reactId}`;

  const formatted = formatStatValue(value.value, format);
  const accessibleLabel = label ?? "this value";
  const open = !explainAll && (hovered || focused);
  const describedBy = open || explainAll ? popoverId : undefined;

  function handleClick() {
    pin({
      id: reactId,
      label: accessibleLabel,
      value,
      display: formatted,
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setHovered(false);
      setFocused(false);
    }
  }

  return (
    <span className={cn("relative inline-flex flex-col items-start", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Explain: ${accessibleLabel}`}
        aria-expanded={open}
        aria-describedby={describedBy}
        onClick={handleClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={handleKeyDown}
        className={cn(
          "tnum inline-flex items-center gap-1.5 rounded-sm font-mono",
          "border-b border-dotted outline-none",
          "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
          "transition-colors hover:text-ink",
          SIZE_CLASS[size],
          SOURCE_BORDER_CLASS[value.source],
        )}
      >
        <span>{formatted}</span>
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", SOURCE_DOT_CLASS[value.source])}
        />
      </button>

      <AnimatePresence>
        {open && (
          <ExplainPopover
            id={popoverId}
            label={accessibleLabel}
            value={value}
            formattedValue={formatted}
            anchorRef={triggerRef}
            onClose={() => {
              setHovered(false);
              setFocused(false);
            }}
          />
        )}
      </AnimatePresence>

      {explainAll && (
        <p id={popoverId} className="mt-1 max-w-sm text-xs leading-snug text-muted">
          {value.rationale}
        </p>
      )}
    </span>
  );
}
