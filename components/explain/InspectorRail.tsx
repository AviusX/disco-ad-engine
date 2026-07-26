"use client";

/**
 * The pinned-reasoning panel. It stays mounted with an empty state that
 * teaches the interaction, rather than appearing only once something is
 * pinned — that emptiness is the only thing that tells a first-time user
 * the click-to-pin gesture exists at all. Existing independently of any
 * single `Stat` is what makes the system usable on touch (no hover) and
 * lets two figures sit side by side for comparison, neither of which a
 * tooltip can do.
 */
import { AnimatePresence, m } from "motion/react";
import type { PinnedItem } from "./ExplainProvider";
import { useExplain } from "./ExplainProvider";
import { ExplainArithmetic } from "./ExplainPopover";
import { SOURCE_LABEL } from "@/lib/domain/explained";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

function InspectorEntry({ item, onRemove }: { item: PinnedItem; onRemove: (id: string) => void }) {
  return (
    <div className="space-y-2 border-b border-line px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-xs font-medium text-muted">{item.label}</p>
          <p className="tnum truncate font-mono text-lg text-ink">{item.display}</p>
        </div>
        <button
          type="button"
          aria-label={`Remove ${item.label} from inspector`}
          onClick={() => onRemove(item.id)}
          className="shrink-0 rounded-sm p-1 text-faint outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
        >
          ×
        </button>
      </div>
      <Pill variant={item.value.source}>{SOURCE_LABEL[item.value.source]}</Pill>
      <p className="text-xs leading-snug text-muted">{item.value.rationale}</p>
      <ExplainArithmetic value={item.value} formattedValue={item.display} />
    </div>
  );
}

export function InspectorRail() {
  const { pinned, unpin, clearPinned } = useExplain();
  const motionSafe = useMotionSafe();
  const hasPinned = pinned.length > 0;

  const entryMotion = motionSafe
    ? { initial: { opacity: 0, y: -8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, x: 24 } }
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };

  return (
    <aside
      aria-label="Pinned reasoning"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex max-h-[50vh] flex-col overflow-hidden",
        "rounded-t-lg border-t border-line-strong bg-surface shadow-lg",
        "lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:top-0 lg:h-full lg:max-h-none lg:w-80",
        "lg:rounded-none lg:rounded-l-lg lg:border-l lg:border-t-0",
      )}
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">Inspector</h2>
        {hasPinned && (
          <Button variant="ghost" size="sm" onClick={clearPinned}>
            Clear all
          </Button>
        )}
      </div>

      {hasPinned ? (
        <ul className="flex-1 list-none overflow-y-auto">
          <AnimatePresence initial={false}>
            {pinned.map((item) => (
              <m.li key={item.id} layout {...entryMotion} transition={{ duration: 0.18 }}>
                <InspectorEntry item={item} onRemove={unpin} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="flex-1 px-4 py-6">
          <p className="text-xs text-faint">Click any figure to pin its reasoning here.</p>
        </div>
      )}
    </aside>
  );
}
