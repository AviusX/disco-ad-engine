/**
 * Makes the colour language learnable at a glance. Colour is never the only
 * signal anywhere in this system — every dot in `Stat` and every `Pill` in
 * the popover/rail also carries `SOURCE_LABEL` as text — but a compact key
 * up front means a reader doesn't have to hover a dot to learn what it means
 * the first time.
 */
import type { Source } from "@/lib/domain/explained";
import { SOURCE_LABEL } from "@/lib/domain/explained";
import { cn } from "@/lib/utils";

const SOURCE_DOT_CLASS: Record<Source, string> = {
  catalog: "bg-source-catalog",
  computed: "bg-source-computed",
  model: "bg-source-model",
  assumption: "bg-source-assumption",
};

const SOURCES: Source[] = ["catalog", "computed", "model", "assumption"];

export function SourceLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5", className)}>
      {SOURCES.map((source) => (
        <li key={source} className="flex items-center gap-1.5 text-xs text-faint">
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", SOURCE_DOT_CLASS[source])} />
          <span>{SOURCE_LABEL[source]}</span>
        </li>
      ))}
    </ul>
  );
}
