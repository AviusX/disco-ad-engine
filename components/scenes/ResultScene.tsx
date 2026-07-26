"use client";

import { m } from "motion/react";
import type { CampaignResult } from "@/lib/domain/campaign";
import { CampaignPanel } from "@/components/output/CampaignPanel";
import { PersonaCreatives } from "@/components/output/PersonaCreatives";
import { PublisherList } from "@/components/output/PublisherList";
import { ExplainToggle } from "@/components/explain";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";

type ResultSceneProps = {
  result: CampaignResult;
  brief: string;
  onRestart: () => void;
};

export function ResultScene({ result, brief, onRestart }: ResultSceneProps) {
  const motionSafe = useMotionSafe();
  const { brief_interpretation: interpretation } = result;

  return (
    <m.div
      variants={motionSafe ? staggerContainer(0.08) : undefined}
      initial="hidden"
      animate="visible"
      className="mx-auto w-full max-w-6xl px-6 pb-32 pt-12 sm:px-8"
    >
      <m.header variants={motionSafe ? fadeUp : undefined} className="mb-14">
        <div className="mb-8 flex items-center justify-between gap-6 border-b border-line pb-5">
          <p className="text-xs uppercase tracking-[0.18em] text-faint">Draft campaign</p>
          <div className="flex shrink-0 items-center gap-4">
            <ExplainToggle />
            <Button variant="ghost" size="sm" onClick={onRestart}>
              New brief
            </Button>
          </div>
        </div>

        <h1 className="mb-6 max-w-3xl text-balance text-2xl font-medium leading-snug text-ink sm:text-3xl">
          {interpretation.summary}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Pill variant="accent">{interpretation.inferred_category}</Pill>
          <Pill>{interpretation.inferred_price_tier} tier</Pill>
          <Pill variant="model" dot>
            {interpretation.confidence.value}% confident
          </Pill>
          <span className="text-xs text-faint">{result.brand.tone}</span>
        </div>

        <p className="mt-5 max-w-3xl border-l border-line pl-4 text-sm leading-relaxed text-muted">
          <span className="text-faint">Your brief: </span>
          {brief}
        </p>
      </m.header>

      <m.section variants={motionSafe ? fadeUp : undefined} className="mb-16">
        <SectionHeading
          title="Recommended publishers"
          count={result.recommended_publishers.length}
          description="Where the ads should run, ranked by strategic priority."
        />
        <PublisherList
          recommended={result.recommended_publishers}
          excluded={result.excluded_publishers}
        />
      </m.section>

      <m.section variants={motionSafe ? fadeUp : undefined} className="mb-16">
        <SectionHeading
          title="Creative variants"
          count={result.creatives.length}
          description="One ad per shopper persona, with the reasoning behind each."
        />
        <PersonaCreatives personas={result.personas} creatives={result.creatives} />
      </m.section>

      <m.section variants={motionSafe ? fadeUp : undefined}>
        <SectionHeading
          title="Campaign configuration"
          description="Every figure is computed, not generated. Move an assumption and it all recalculates."
        />
        <CampaignPanel plan={result.plan} />
      </m.section>
    </m.div>
  );
}
