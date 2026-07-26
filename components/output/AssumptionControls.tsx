"use client";

/**
 * One range input per knob, entirely data-driven — the min/max/step/unit
 * all come from the `AssumptionKnob` itself so this component never
 * hardcodes a plan-specific range.
 */
import type { AssumptionKnob } from "@/lib/domain/campaign";
import { assumed } from "@/lib/domain/explained";
import type { StatFormat } from "@/components/explain";
import { Stat } from "@/components/explain";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { cn, formatPercent, formatUsd } from "@/lib/utils";

type AssumptionControlsProps = {
  knobs: AssumptionKnob[];
  onChange: (key: AssumptionKnob["key"], value: number) => void;
};

function formatKnobValue(unit: AssumptionKnob["unit"], value: number): string {
  switch (unit) {
    case "usd":
      return formatUsd(value);
    case "days":
      return `${value} days`;
    case "percent":
      return formatPercent(value);
  }
}

function statFormatFor(unit: AssumptionKnob["unit"]): StatFormat {
  switch (unit) {
    case "usd":
      return "usd";
    case "days":
      return (value: number) => `${value} days`;
    case "percent":
      return "percent";
  }
}

export function AssumptionControls({ knobs, onChange }: AssumptionControlsProps) {
  return (
    <section className="space-y-5">
      <SectionHeading
        title="Assumptions"
        description="Move any of these and every figure above recalculates instantly — the arithmetic runs in your browser, not on a server."
      />

      {knobs.length === 0 ? (
        <p className="text-sm text-faint">This plan has no editable assumptions.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {knobs.map((knob) => (
            <AssumptionSlider key={knob.key} knob={knob} onChange={onChange} />
          ))}
        </div>
      )}
    </section>
  );
}

function AssumptionSlider({
  knob,
  onChange,
}: {
  knob: AssumptionKnob;
  onChange: (key: AssumptionKnob["key"], value: number) => void;
}) {
  const inputId = `assumption-${knob.key}`;
  // The knob's live value is itself an assumption — wrapping it lets the
  // slider's readout use the same Stat/popover treatment as every other
  // figure, instead of a bare number carved out as an exception.
  const displayValue = assumed(knob.value, knob.rationale);

  return (
    <div className="space-y-3 rounded-lg border border-line bg-raised p-4">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {knob.label}
        </label>
        <Stat value={displayValue} format={statFormatFor(knob.unit)} label={knob.label} size="md" />
      </div>

      <input
        id={inputId}
        type="range"
        min={knob.min}
        max={knob.max}
        step={knob.step}
        value={knob.value}
        aria-label={knob.label}
        aria-valuetext={formatKnobValue(knob.unit, knob.value)}
        onChange={(event) => onChange(knob.key, Number(event.target.value))}
        className={cn(
          "h-1.5 w-full cursor-pointer appearance-none rounded-full bg-overlay accent-accent",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        )}
      />

      <div className="tnum flex items-center justify-between text-[11px] text-faint">
        <span>{formatKnobValue(knob.unit, knob.min)}</span>
        <span>{formatKnobValue(knob.unit, knob.max)}</span>
      </div>

      <p className="text-xs leading-relaxed text-muted">{knob.rationale}</p>
    </div>
  );
}
