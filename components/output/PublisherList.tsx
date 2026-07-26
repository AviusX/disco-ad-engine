"use client";

import { m } from "motion/react";
import type { ExcludedPublisher, RecommendedPublisher } from "@/lib/domain/campaign";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Disclosure } from "@/components/ui/Disclosure";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stat } from "@/components/explain";
import { getPublisher } from "@/lib/catalog-client";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";
import { formatCompact, formatUsd } from "@/lib/utils";

type PublisherListProps = {
  recommended: RecommendedPublisher[];
  excluded: ExcludedPublisher[];
};

export function PublisherList({ recommended, excluded }: PublisherListProps) {
  const motionSafe = useMotionSafe();
  const ranked = [...recommended].sort((a, b) => a.rank - b.rank);

  return (
    <m.div layoutId="section-publishers">
      <Card className="space-y-5 p-6">
        <SectionHeading
          title="Publishers"
          count={ranked.length}
          description="Ordered by the model's strategic priority, weighing reach against order-value fit. The Match figure on each row is retrieval similarity — real evidence for why a publisher surfaced at all, but not what sets this order."
        />

        {ranked.length === 0 ? (
          <p className="text-sm text-faint">No publishers were recommended for this brief.</p>
        ) : (
          <m.ol
            variants={staggerContainer(0.06)}
            initial={motionSafe ? "hidden" : false}
            animate="visible"
            className="list-none space-y-3"
          >
            {ranked.map((publisher) => (
              <PublisherRow key={publisher.publisher_id} publisher={publisher} />
            ))}
          </m.ol>
        )}

        <Disclosure title={`Excluded publishers (${excluded.length})`}>
          {excluded.length === 0 ? (
            <p className="text-xs text-faint">Nothing in the catalog was excluded for this brief.</p>
          ) : (
            <ul className="list-none space-y-3">
              {excluded.map((item) => (
                <ExcludedRow key={item.publisher_id} excluded={item} />
              ))}
            </ul>
          )}
        </Disclosure>
      </Card>
    </m.div>
  );
}

function PublisherRow({ publisher }: { publisher: RecommendedPublisher }) {
  const catalog = getPublisher(publisher.publisher_id);

  return (
    <m.li variants={fadeUp} className="rounded-lg border border-line bg-raised p-4">
      <div className="flex items-start gap-4">
        <span className="tnum mt-0.5 w-5 shrink-0 text-right font-mono text-sm text-faint">{publisher.rank}</span>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{catalog?.name ?? publisher.publisher_id}</p>
              {catalog ? <p className="text-xs text-faint">{catalog.category}</p> : null}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[10px] uppercase tracking-[0.14em] text-faint">Match</p>
              <Stat
                value={publisher.fit_score}
                format="number"
                label="Match (retrieval similarity)"
                size="sm"
              />
            </div>
          </div>

          {catalog ? (
            <dl className="tnum grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted sm:grid-cols-4">
              <Fact label="AOV" value={formatUsd(catalog.avg_order_value_usd)} />
              <Fact label="Impr / mo" value={formatCompact(catalog.monthly_impressions)} />
              <Fact label="Age skew" value={catalog.audience.age_skew} />
              <Fact label="Income" value={catalog.audience.income_tier} />
            </dl>
          ) : null}

          {publisher.matched_signals.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {publisher.matched_signals.map((signal) => (
                <Pill key={signal} variant="accent">
                  {signal}
                </Pill>
              ))}
            </div>
          ) : null}

          <p className="text-sm leading-relaxed text-muted">{publisher.rationale}</p>
        </div>
      </div>
    </m.li>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[10px] uppercase tracking-wide text-faint">{label}</dt>
      <dd className="font-mono text-ink">{value}</dd>
    </div>
  );
}

function ExcludedRow({ excluded }: { excluded: ExcludedPublisher }) {
  const catalog = getPublisher(excluded.publisher_id);

  return (
    <li className="space-y-1 border-b border-line pb-3 last:border-0 last:pb-0">
      <p className="text-sm font-medium text-ink">{catalog?.name ?? excluded.publisher_id}</p>
      <p className="text-xs leading-relaxed text-muted">{excluded.reason}</p>
    </li>
  );
}
