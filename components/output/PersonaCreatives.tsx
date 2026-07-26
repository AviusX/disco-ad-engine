"use client";

import { m } from "motion/react";
import type { Creative, SelectedPersona } from "@/lib/domain/campaign";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Disclosure } from "@/components/ui/Disclosure";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stat } from "@/components/explain";
import { CreativeRenderer } from "@/components/creative/CreativeRenderer";
import { getPersona } from "@/lib/catalog-client";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";

type PersonaCreativesProps = {
  personas: SelectedPersona[];
  creatives: Creative[];
};

export function PersonaCreatives({ personas, creatives }: PersonaCreativesProps) {
  const motionSafe = useMotionSafe();
  const selectionByPersonaId = new Map(personas.map((persona) => [persona.persona_id, persona]));

  return (
    <m.div layoutId="section-creatives">
      <Card className="space-y-5 p-6">
        <SectionHeading
          title="Creatives"
          count={creatives.length}
          description="One ad per matched persona, paired with why that audience and that copy were chosen."
        />

        {creatives.length === 0 ? (
          <p className="text-sm text-faint">No creatives were produced for this brief.</p>
        ) : (
          <m.ul
            variants={staggerContainer(0.08)}
            initial={motionSafe ? "hidden" : false}
            animate="visible"
            className="grid list-none gap-5 sm:grid-cols-2"
          >
            {creatives.map((creative) => (
              <CreativeCard
                key={creative.id}
                creative={creative}
                selection={selectionByPersonaId.get(creative.persona_id)}
              />
            ))}
          </m.ul>
        )}
      </Card>
    </m.div>
  );
}

function CreativeCard({
  creative,
  selection,
}: {
  creative: Creative;
  selection: SelectedPersona | undefined;
}) {
  const persona = getPersona(creative.persona_id);

  return (
    <m.li variants={fadeUp}>
      <Card className="flex h-full flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pill variant="accent">{persona?.name ?? creative.persona_id}</Pill>
            {persona ? <span className="tnum text-xs text-faint">{persona.age_range}</span> : null}
          </div>
          {selection ? (
            <Stat value={selection.confidence} format="number" label="Persona confidence" size="sm" />
          ) : null}
        </div>

        <CreativeRenderer creative={creative} />

        <Pill>{creative.tone_notes}</Pill>

        {selection ? <p className="text-sm leading-relaxed text-muted">{selection.why_plausible}</p> : null}

        <Disclosure title="Why this copy">
          <p className="leading-relaxed">{creative.reasoning}</p>
        </Disclosure>
      </Card>
    </m.li>
  );
}
