"use client";

import { useEffect, useState } from "react";
import { animate, m, useMotionValue, useMotionValueEvent } from "motion/react";
import type { ChunkKind } from "@/lib/rag/types";
import type { EvidenceItem, Phase, RunEvent } from "@/lib/llm/events";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { ScoreBar } from "@/components/ui/ScoreBar";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

type PhaseStatus = "done" | "active" | "pending";

type ToolActivity = {
  name: string;
  detail?: string;
  status: "start" | "done";
};

type TimelineState = {
  phases: { phase: Phase; status: PhaseStatus }[];
  toolActivity: ToolActivity[];
  evidence: Record<ChunkKind, EvidenceItem[]>;
  errorMessage: string | null;
  isDone: boolean;
};

const PHASE_ORDER: Phase[] = ["reading", "retrieving", "matching", "planning", "writing"];

/**
 * "retrieving" and "matching" never arrive as their own `phase` events — the
 * server only emits `phase` for reading/planning/writing. We infer them from
 * which search tool is running, since that's the real signal the agent's
 * activity gives us for those two steps.
 */
const PHASE_TOOL: Partial<Record<Phase, string>> = {
  retrieving: "search_publishers",
  matching: "search_personas",
  planning: "build_campaign_plan",
};

const PHASE_COPY: Record<Phase, { label: string; idle: string }> = {
  reading: { label: "Reading the brief", idle: "Parsing what you told us about the business." },
  retrieving: { label: "Retrieving publishers", idle: "Searching the placement catalog." },
  matching: { label: "Matching personas", idle: "Searching the shopper persona library." },
  planning: { label: "Planning the budget", idle: "Computing allocation, CPM and ROAS." },
  writing: { label: "Writing the campaign", idle: "Drafting creative copy and rationale." },
};

// Mirrors the 0.7 dense / 0.3 lexical blend in lib/rag/retriever.ts, so the
// two segments below sum exactly to the item's own blended score.
const DENSE_WEIGHT = 0.7;
const LEXICAL_WEIGHT = 0.3;

function deriveTimeline(events: RunEvent[]): TimelineState {
  const reached = new Set<Phase>();
  const toolActivity: ToolActivity[] = [];
  const evidence: Record<ChunkKind, EvidenceItem[]> = { publisher: [], persona: [] };
  const evidenceIndex: Record<ChunkKind, Map<string, number>> = {
    publisher: new Map(),
    persona: new Map(),
  };
  let errorMessage: string | null = null;
  let isDone = false;

  for (const event of events) {
    if (event.type === "phase") {
      reached.add(event.phase);
    } else if (event.type === "tool") {
      if (event.status === "start") {
        toolActivity.push({ name: event.name, detail: event.detail, status: "start" });
      } else {
        for (let i = toolActivity.length - 1; i >= 0; i--) {
          if (toolActivity[i].name === event.name && toolActivity[i].status === "start") {
            toolActivity[i] = { ...toolActivity[i], status: "done" };
            break;
          }
        }
      }
      if (event.name === "search_publishers") reached.add("retrieving");
      if (event.name === "search_personas") reached.add("matching");
      if (event.name === "build_campaign_plan") reached.add("planning");
    } else if (event.type === "evidence") {
      const list = evidence[event.kind];
      const index = evidenceIndex[event.kind];
      for (const item of event.items) {
        const existingAt = index.get(item.id);
        if (existingAt === undefined) {
          index.set(item.id, list.length);
          list.push(item);
        } else {
          list[existingAt] = item;
        }
      }
    } else if (event.type === "error") {
      errorMessage = event.message;
    } else if (event.type === "done") {
      isDone = true;
      reached.add("writing");
    }
  }

  let currentIndex = -1;
  PHASE_ORDER.forEach((phase, i) => {
    if (reached.has(phase)) currentIndex = i;
  });
  if (isDone) currentIndex = PHASE_ORDER.length;

  const phases = PHASE_ORDER.map((phase, i) => ({
    phase,
    status: (i < currentIndex ? "done" : i === currentIndex ? "active" : "pending") as PhaseStatus,
  }));

  return { phases, toolActivity, evidence, errorMessage, isDone };
}

function latestActivityFor(toolActivity: ToolActivity[], toolName: string | undefined): ToolActivity | undefined {
  if (!toolName) return undefined;
  for (let i = toolActivity.length - 1; i >= 0; i--) {
    if (toolActivity[i].name === toolName) return toolActivity[i];
  }
  return undefined;
}

function useCountUp(target: number, motionSafe: boolean): number {
  const motionValue = useMotionValue(0);
  const [display, setDisplay] = useState(0);

  useMotionValueEvent(motionValue, "change", (value) => setDisplay(value));

  useEffect(() => {
    if (!motionSafe) {
      motionValue.jump(target);
      return;
    }
    const controls = animate(motionValue, target, { duration: 0.7, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [target, motionSafe, motionValue]);

  return display;
}

function LiveDot({ motionSafe }: { motionSafe: boolean }) {
  if (!motionSafe) return <span className="size-1.5 rounded-full bg-accent" />;
  return (
    <m.span
      className="size-1.5 rounded-full bg-accent"
      animate={{ opacity: [1, 0.35, 1] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

function EvidenceChip({ item, motionSafe }: { item: EvidenceItem; motionSafe: boolean }) {
  const score = useCountUp(item.score, motionSafe);

  return (
    <m.li
      variants={fadeUp}
      className="w-44 shrink-0 rounded-lg border border-line bg-raised px-3 py-2.5 sm:w-52"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-ink">{item.name}</span>
        <span className="tnum shrink-0 font-mono text-xs text-accent">{score.toFixed(2)}</span>
      </div>
      <ScoreBar
        value={item.score}
        segments={[
          { value: DENSE_WEIGHT * item.dense, label: "Dense semantic match", className: "bg-accent" },
          { value: LEXICAL_WEIGHT * item.lexical, label: "Lexical keyword match", className: "bg-accent/40" },
        ]}
        animate
        className="mt-2"
      />
      {item.matchedTerms.length > 0 ? (
        <p className="mt-1.5 truncate text-[10px] text-faint">matched: {item.matchedTerms.join(", ")}</p>
      ) : null}
    </m.li>
  );
}

function EvidenceRow({ items, motionSafe }: { items: EvidenceItem[]; motionSafe: boolean }) {
  if (items.length === 0) return null;
  return (
    <m.ul
      variants={staggerContainer(0.05)}
      initial={motionSafe ? "hidden" : false}
      animate="visible"
      className="flex list-none gap-2.5 overflow-x-auto pb-1"
    >
      {items.map((item) => (
        <EvidenceChip key={item.id} item={item} motionSafe={motionSafe} />
      ))}
    </m.ul>
  );
}

function PhaseRow({
  phase,
  status,
  isLast,
  activity,
  evidenceItems,
  motionSafe,
}: {
  phase: Phase;
  status: PhaseStatus;
  isLast: boolean;
  activity: ToolActivity | undefined;
  evidenceItems: EvidenceItem[];
  motionSafe: boolean;
}) {
  const copy = PHASE_COPY[phase];
  const showEvidence = phase === "retrieving" || phase === "matching";

  return (
    <li className="relative pb-8 pl-8 last:pb-0">
      {!isLast ? (
        <span
          aria-hidden
          className={cn("absolute top-4 left-[7px] h-full w-px", status === "pending" ? "bg-line" : "bg-line-strong")}
        />
      ) : null}

      <span
        aria-hidden
        className={cn(
          "absolute top-1 left-0 flex size-3.5 items-center justify-center rounded-full border",
          status === "done" && "border-accent bg-accent-dim",
          status === "active" && "border-accent bg-canvas",
          status === "pending" && "border-line bg-canvas",
        )}
      >
        {status === "active" ? <LiveDot motionSafe={motionSafe} /> : null}
        {status === "done" ? <span className="size-1.5 rounded-full bg-accent" /> : null}
      </span>

      <div className="space-y-2.5">
        <p
          className={cn(
            "text-sm font-medium",
            status === "pending" ? "text-faint" : "text-ink",
            status === "active" && "text-ink",
          )}
        >
          {copy.label}
        </p>

        {status !== "pending" ? (
          <div className="space-y-3">
            {activity?.detail ? (
              <p className="max-w-lg font-mono text-xs leading-relaxed text-accent">&ldquo;{activity.detail}&rdquo;</p>
            ) : status === "active" ? (
              <p className="text-xs text-muted">{copy.idle}</p>
            ) : null}

            {showEvidence ? <EvidenceRow items={evidenceItems} motionSafe={motionSafe} /> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function OutputSkeleton({ layoutId, title }: { layoutId: string; title: string }) {
  return (
    <m.div layoutId={layoutId}>
      <Card className="space-y-4 p-6">
        <SectionHeading title={title} />
        <div className="space-y-2.5">
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </Card>
    </m.div>
  );
}

export function ThinkingScene({ events, brief }: { events: RunEvent[]; brief: string }) {
  const motionSafe = useMotionSafe();
  const timeline = deriveTimeline(events);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
      <header className="space-y-3">
        <p className="text-xs font-medium tracking-[0.14em] text-faint uppercase">Thinking</p>
        <p className="max-w-xl text-sm leading-relaxed text-muted">&ldquo;{brief}&rdquo;</p>
      </header>

      {timeline.errorMessage ? (
        <m.div
          initial={motionSafe ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-danger/40 bg-danger/5 p-4"
        >
          <p className="text-sm font-medium text-danger">The run couldn&rsquo;t finish</p>
          <p className="mt-1 text-sm text-muted">{timeline.errorMessage}</p>
        </m.div>
      ) : null}

      <ol className="list-none">
        {timeline.phases.map(({ phase, status }, i) => (
          <PhaseRow
            key={phase}
            phase={phase}
            status={status}
            isLast={i === timeline.phases.length - 1}
            activity={latestActivityFor(timeline.toolActivity, PHASE_TOOL[phase])}
            evidenceItems={timeline.evidence[phase === "matching" ? "persona" : "publisher"]}
            motionSafe={motionSafe}
          />
        ))}
      </ol>

      <div className="grid gap-4 sm:grid-cols-3">
        <OutputSkeleton layoutId="section-publishers" title="Publishers" />
        <OutputSkeleton layoutId="section-creatives" title="Creatives" />
        <OutputSkeleton layoutId="section-campaign" title="Campaign" />
      </div>
    </div>
  );
}
