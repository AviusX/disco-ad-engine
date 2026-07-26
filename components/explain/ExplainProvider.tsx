"use client";

/**
 * Owns the two pieces of state that make explainability interactive rather
 * than static: which figures are pinned to the Inspector rail, and whether
 * every rationale is forced open at once ("explain everything"). Both are
 * read by components that may live far apart in the tree (a `Stat` deep in
 * a table, the rail in the page shell), which is the whole reason this is
 * context rather than prop-drilled state.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { Explained } from "@/lib/domain/explained";

export type PinnedItem = {
  id: string;
  label: string;
  value: Explained<number> | Explained<string>;
  /** The exact string `Stat` rendered, so the rail matches what the user pinned. */
  display: string;
};

type ExplainContextValue = {
  pinned: PinnedItem[];
  pin: (item: PinnedItem) => void;
  unpin: (id: string) => void;
  clearPinned: () => void;
  explainAll: boolean;
  setExplainAll: (value: boolean) => void;
  toggleExplainAll: () => void;
};

const ExplainContext = createContext<ExplainContextValue | null>(null);

export function ExplainProvider({ children }: { children: ReactNode }) {
  const [pinned, setPinned] = useState<PinnedItem[]>([]);
  const [explainAll, setExplainAll] = useState(false);

  const value = useMemo<ExplainContextValue>(() => {
    function pin(item: PinnedItem) {
      setPinned((prev) => {
        const existingIndex = prev.findIndex((p) => p.id === item.id);
        if (existingIndex === -1) return [...prev, item];
        // Re-pinning is an update, not a duplicate — the underlying figure may
        // have changed (e.g. an assumption slider moved) since it was pinned.
        const next = [...prev];
        next[existingIndex] = item;
        return next;
      });
    }

    function unpin(id: string) {
      setPinned((prev) => prev.filter((p) => p.id !== id));
    }

    function clearPinned() {
      setPinned([]);
    }

    function toggleExplainAll() {
      setExplainAll((prev) => !prev);
    }

    return { pinned, pin, unpin, clearPinned, explainAll, setExplainAll, toggleExplainAll };
  }, [pinned, explainAll]);

  return <ExplainContext.Provider value={value}>{children}</ExplainContext.Provider>;
}

export function useExplain(): ExplainContextValue {
  const ctx = useContext(ExplainContext);
  if (!ctx) {
    throw new Error("useExplain() must be called within an <ExplainProvider>.");
  }
  return ctx;
}
