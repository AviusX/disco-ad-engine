"use client";

/**
 * The extensibility seam: `creative.render` is a discriminated union, so a
 * future visual-creative pass only ever needs to add data, never touch a
 * component that reads it.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Creative, CreativeRender } from "@/lib/domain/campaign";

type HtmlRender = Extract<CreativeRender, { format: "html" }>;

function AdFrame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-overlay">
      <div className="border-b border-line px-4 py-1.5">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-faint">Ad preview</span>
      </div>
      {children}
    </div>
  );
}

function TextCreative({ creative }: { creative: Creative }) {
  return (
    <AdFrame>
      <div className="space-y-3 px-5 py-6">
        <p className="text-lg leading-snug font-semibold tracking-tight text-ink">{creative.headline}</p>
        <p className="text-sm leading-relaxed text-muted">{creative.body}</p>
        <span className="inline-flex items-center rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-canvas">
          {creative.cta}
        </span>
      </div>
    </AdFrame>
  );
}

function HtmlCreative({ headline, render }: { headline: string; render: HtmlRender }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setScale(Math.min(1, width / render.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [render.width]);

  const srcDoc = `<!doctype html><html><head><meta charset="utf-8" /><style>${render.css}</style></head><body>${render.html}</body></html>`;

  return (
    <AdFrame>
      <div ref={containerRef} style={{ height: render.height * scale }}>
        {/*
         * This markup is written by the model, not by us. `srcDoc` keeps it out
         * of the same document, and a sandbox that grants `allow-same-origin`
         * but omits `allow-scripts` lets the frame lay out its own CSS while
         * making script execution, top-navigation and storage access
         * impossible — `dangerouslySetInnerHTML` would offer none of that.
         */}
        <iframe
          title={`${headline || "Creative"} preview`}
          srcDoc={srcDoc}
          sandbox="allow-same-origin"
          width={render.width}
          height={render.height}
          style={{ transform: `scale(${scale})`, transformOrigin: "top left", border: "none" }}
        />
      </div>
    </AdFrame>
  );
}

export function CreativeRenderer({ creative }: { creative: Creative }) {
  switch (creative.render.format) {
    case "html":
      return <HtmlCreative headline={creative.headline} render={creative.render} />;
    case "text":
    default:
      return <TextCreative creative={creative} />;
  }
}