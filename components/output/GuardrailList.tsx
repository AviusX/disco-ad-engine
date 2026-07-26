"use client";

/**
 * Danger -> warn -> info, always. Severity is never colour-only: every
 * entry pairs an icon shape with a text pill, so the meaning survives
 * grayscale or colour-blindness. Entries animate in/out with
 * AnimatePresence because they genuinely change as assumption sliders move
 * — a guardrail that disappears when you raise the budget is the whole
 * point of the live-recompute story.
 */
import { AnimatePresence, m } from "motion/react";
import type { Guardrail } from "@/lib/domain/campaign";
import { getPublisher } from "@/lib/catalog-client";
import { Pill } from "@/components/ui/Pill";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

type GuardrailListProps = {
  guardrails: Guardrail[];
};

const SEVERITY_ORDER: Record<Guardrail["severity"], number> = { danger: 0, warn: 1, info: 2 };
const SEVERITY_LABEL: Record<Guardrail["severity"], string> = { danger: "Danger", warn: "Warning", info: "Info" };
const SEVERITY_PILL_VARIANT: Record<Guardrail["severity"], "danger" | "warn" | "default"> = {
  danger: "danger",
  warn: "warn",
  info: "default",
};

function itemToneClass(severity: Guardrail["severity"]): string {
  switch (severity) {
    case "danger":
      return "border-danger/40 bg-danger/10";
    case "warn":
      return "border-warn/30 bg-warn/5";
    case "info":
      return "border-line bg-raised";
  }
}

function TriangleIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("h-4 w-4 shrink-0 fill-none stroke-[1.6]", className)}>
      <path d="M8 1.6 15 14.4H1L8 1.6Z" strokeLinejoin="round" />
      <path d="M8 6.2v3.6" strokeLinecap="round" />
      <circle cx="8" cy="11.8" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

function InfoIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("h-4 w-4 shrink-0 fill-none stroke-[1.6]", className)}>
      <circle cx="8" cy="8" r="6.4" />
      <path d="M8 7.2v4" strokeLinecap="round" />
      <circle cx="8" cy="4.7" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CheckIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn("h-4 w-4 shrink-0 fill-none stroke-[1.6]", className)}>
      <circle cx="8" cy="8" r="6.4" />
      <path d="M5 8.2 7.1 10.3 11.2 5.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SeverityIcon({ severity }: { severity: Guardrail["severity"] }) {
  if (severity === "danger") return <TriangleIcon className="stroke-danger" />;
  if (severity === "warn") return <TriangleIcon className="stroke-warn" />;
  return <InfoIcon className="stroke-faint" />;
}

export function GuardrailList({ guardrails }: GuardrailListProps) {
  const motionSafe = useMotionSafe();
  const isOnlyHealthy = guardrails.length === 1 && guardrails[0].code === "healthy";
  const sorted = [...guardrails].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const entryMotion = motionSafe
    ? { initial: { opacity: 0, y: -6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 6 } }
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };

  if (isOnlyHealthy) {
    const healthy = guardrails[0];
    return (
      <section aria-label="Guardrails" className="space-y-3">
        <SectionHeading title="Guardrails" />
        <AnimatePresence mode="wait">
          <m.div
            key="healthy"
            {...entryMotion}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-start gap-3 rounded-lg border border-source-computed/30 bg-source-computed/10 p-4"
          >
            <CheckIcon className="mt-0.5 stroke-source-computed" />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">All checks passed</p>
              <p className="text-sm leading-relaxed text-muted">{healthy.message}</p>
            </div>
          </m.div>
        </AnimatePresence>
      </section>
    );
  }

  return (
    <section aria-label="Guardrails" className="space-y-3">
      <SectionHeading title="Guardrails" count={guardrails.length} />

      {guardrails.length === 0 ? (
        <p className="text-sm text-faint">No guardrails apply to this plan.</p>
      ) : (
        <ul className="list-none space-y-2">
          <AnimatePresence initial={false}>
            {sorted.map((guardrail) => {
              const publisher = guardrail.publisher_id ? getPublisher(guardrail.publisher_id) : undefined;

              return (
                <m.li
                  key={`${guardrail.code}-${guardrail.publisher_id ?? "plan"}`}
                  layout
                  {...entryMotion}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className={cn("flex items-start gap-3 rounded-lg border p-3.5", itemToneClass(guardrail.severity))}
                >
                  <SeverityIcon severity={guardrail.severity} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill variant={SEVERITY_PILL_VARIANT[guardrail.severity]}>
                        {SEVERITY_LABEL[guardrail.severity]}
                      </Pill>
                      {publisher ? <span className="text-xs font-medium text-muted">{publisher.name}</span> : null}
                    </div>
                    <p
                      className={cn(
                        "text-sm leading-relaxed",
                        guardrail.severity === "danger" ? "font-medium text-ink" : "text-muted",
                      )}
                    >
                      {guardrail.message}
                    </p>
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
