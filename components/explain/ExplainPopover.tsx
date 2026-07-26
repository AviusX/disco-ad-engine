"use client";

/**
 * The hover/focus layer of the explainability system. Deliberately
 * dependency-free for positioning — this is a small, self-contained
 * floating panel, not a general-purpose overlay, so pulling in a
 * positioning library would be a worse trade than the ~30 lines below.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { m } from "motion/react";
import type { Explained, Source } from "@/lib/domain/explained";
import { SOURCE_LABEL } from "@/lib/domain/explained";
import { Pill } from "@/components/ui/Pill";
import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

export type ExplainPopoverProps = {
  id: string;
  label: string;
  value: Explained<number> | Explained<string>;
  formattedValue: string;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
};

type Placement = {
  top: number;
  left: number;
  side: "above" | "below";
};

const GAP = 8;
const VIEWPORT_MARGIN = 8;

/**
 * Anchors the popover to the trigger's viewport rect (not the offset parent),
 * flips above the trigger when there isn't room below, and clamps
 * horizontally so it can never render off-screen — the three things a
 * "simple" absolutely-positioned tooltip usually gets wrong near an edge.
 */
function computePlacement(anchor: DOMRect, popover: { width: number; height: number }): Placement {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const spaceBelow = viewportHeight - anchor.bottom;
  const spaceAbove = anchor.top;
  const fitsBelow = spaceBelow >= popover.height + GAP;
  const side: Placement["side"] = fitsBelow || spaceBelow >= spaceAbove ? "below" : "above";

  const top = side === "below" ? anchor.bottom + GAP : anchor.top - popover.height - GAP;

  const idealLeft = anchor.left + anchor.width / 2 - popover.width / 2;
  const maxLeft = viewportWidth - popover.width - VIEWPORT_MARGIN;
  const left = Math.max(VIEWPORT_MARGIN, Math.min(idealLeft, Math.max(VIEWPORT_MARGIN, maxLeft)));

  return { top: Math.max(VIEWPORT_MARGIN, top), left, side };
}

function formatInputValue(value: string | number): string {
  return typeof value === "number" ? value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : value;
}

function prettifyOperators(expression: string): string {
  return expression
    .replace(/\*/g, " × ")
    .replace(/\//g, " ÷ ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Substitutes real numbers into a symbolic formula string, e.g.
 * "total * weight / sumWeights" with { total: 5000, weight: 30,
 * sumWeights: 125 } becomes "5,000 × 30 ÷ 125". Formulas in this codebase
 * sometimes carry a leading "result = " assignment and a trailing
 * "(explanatory note)" — both are stripped before substitution rather than
 * fought with a full expression parser. `substitutedCount` tells the caller
 * whether anything meaningful actually happened, so a formula with no
 * matching inputs can fall back cleanly instead of rendering untouched.
 */
function substituteFormula(
  formula: string,
  inputs: Record<string, string | number>,
): { expression: string; substitutedCount: number } {
  const [withoutTrailingNote] = formula.split(/\s\(/);
  const equalsIndex = withoutTrailingNote.indexOf("=");
  const rhs = equalsIndex === -1 ? withoutTrailingNote : withoutTrailingNote.slice(equalsIndex + 1);

  let substitutedCount = 0;
  const substituted = rhs.replace(/[A-Za-z_][A-Za-z0-9_.]*/g, (token) => {
    if (token in inputs) {
      substitutedCount += 1;
      return formatInputValue(inputs[token]);
    }
    return token;
  });

  return { expression: prettifyOperators(substituted), substitutedCount };
}

/** Shared with InspectorRail, which shows the same formula/arithmetic for a pinned item. */
export function ExplainArithmetic({
  value,
  formattedValue,
}: {
  value: Explained<number> | Explained<string>;
  formattedValue: string;
}) {
  const { formula, inputs } = value;
  if (!formula || !inputs) return null;

  let arithmetic: string | null = null;
  try {
    const { expression, substitutedCount } = substituteFormula(formula, inputs);
    if (substitutedCount > 0 && expression.length > 0) {
      arithmetic = `${expression} = ${formattedValue}`;
    }
  } catch {
    arithmetic = null;
  }

  return (
    <div className="space-y-1.5">
      <p className="font-mono text-[11px] text-faint">{formula}</p>
      {arithmetic ? (
        <p className="tnum font-mono text-xs text-ink">{arithmetic}</p>
      ) : (
        <dl className="space-y-0.5">
          {Object.entries(inputs).map(([key, val]) => (
            <div key={key} className="flex items-baseline justify-between gap-3 text-xs">
              <dt className="text-faint">{key}</dt>
              <dd className="tnum font-mono text-ink">{formatInputValue(val)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function ExplainPopover({ id, label, value, formattedValue, anchorRef, onClose }: ExplainPopoverProps) {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const motionSafe = useMotionSafe();

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const popover = popoverRef.current;
    if (!anchor || !popover) return;

    function update() {
      if (!anchor || !popover) return;
      const anchorRect = anchor.getBoundingClientRect();
      const popoverRect = popover.getBoundingClientRect();
      setPlacement(computePlacement(anchorRect, { width: popoverRect.width, height: popoverRect.height }));
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const source: Source = value.source;
  const yOffset = placement?.side === "above" ? 4 : -4;

  return (
    <m.div
      ref={popoverRef}
      id={id}
      initial={motionSafe ? { opacity: 0, y: yOffset, scale: 0.98 } : { opacity: 0 }}
      animate={motionSafe ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1 }}
      exit={motionSafe ? { opacity: 0, y: yOffset, scale: 0.98 } : { opacity: 0 }}
      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: "fixed",
        top: placement?.top ?? -9999,
        left: placement?.left ?? -9999,
      }}
      className={cn(
        "z-50 w-72 rounded-md border border-line-strong bg-overlay p-3 shadow-lg",
        "space-y-2.5",
      )}
    >
      <Pill variant={source}>{SOURCE_LABEL[source]}</Pill>
      <p className="text-xs leading-snug text-ink">{value.rationale}</p>
      <ExplainArithmetic value={value} formattedValue={formattedValue} />
      <span className="sr-only">{label}</span>
    </m.div>
  );
}
