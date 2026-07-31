"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { m } from "motion/react";

import { Button } from "@/components/ui/Button";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";
import { EXAMPLE_BRIEFS } from "@/lib/example-briefs";
import { cn } from "@/lib/utils";

const MIN_ROWS = 3;
const MAX_HEIGHT_PX = 260;
const TYPE_DELAY_MIN_MS = 8;
const TYPE_DELAY_MAX_MS = 14;

type BriefSceneProps = {
  onSubmit: (brief: string) => void;
  isSubmitting: boolean;
  /** Repopulates the field, e.g. when bouncing back after an out-of-scope rejection. */
  initialValue?: string;
  /** Shown inline when the previous submission was rejected as out of scope. */
  errorMessage?: string | null;
};

export function BriefScene({ onSubmit, isSubmitting, initialValue, errorMessage }: BriefSceneProps) {
  const motionSafe = useMotionSafe();
  const [brief, setBrief] = useState(initialValue ?? "");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // The banner reports a judgement about the text as it stood at submission
  // time; once the advertiser starts changing it that judgement is stale, so
  // editing dismisses it locally rather than waiting on a resubmit.
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const showBanner = Boolean(errorMessage) && !bannerDismissed;

  // Once the user has typed a single real keystroke, the pristine "empty
  // canvas" moment is over — later chip clicks swap the text in instantly
  // rather than replaying the typewriter over content they've touched.
  const hasUserTypedRef = useRef(false);
  // `typingToken` is bumped by every call to `stopTyping`. The in-flight
  // `setTimeout` chain checks its captured token against the current value
  // before scheduling its next frame, so an interrupted animation quietly
  // stops instead of continuing to write over newer state (including after
  // unmount, since the ref simply stops being read).
  const typingTokenRef = useRef(0);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [brief]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  function stopTyping() {
    typingTokenRef.current += 1;
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  }

  function typeExample(text: string) {
    stopTyping();
    setBannerDismissed(true);
    textareaRef.current?.focus();

    if (!motionSafe || hasUserTypedRef.current) {
      setBrief(text);
      return;
    }

    const token = typingTokenRef.current;
    let i = 0;
    const step = () => {
      if (typingTokenRef.current !== token) return;
      i += 1;
      setBrief(text.slice(0, i));
      if (i < text.length) {
        const delay =
          TYPE_DELAY_MIN_MS + Math.random() * (TYPE_DELAY_MAX_MS - TYPE_DELAY_MIN_MS);
        typingTimeoutRef.current = window.setTimeout(step, delay);
      } else {
        typingTimeoutRef.current = null;
      }
    };
    step();
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    hasUserTypedRef.current = true;
    setBannerDismissed(true);
    stopTyping();
    setBrief(event.target.value);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submit();
    }
  }

  function submit() {
    const trimmed = brief.trim();
    if (!trimmed || isSubmitting) return;
    onSubmit(trimmed);
  }

  const canSubmit = brief.trim().length > 0 && !isSubmitting;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-24">
      <div className="field hairline-grid pointer-events-none absolute inset-0" aria-hidden />

      <m.div
        variants={staggerContainer(0.09)}
        initial={motionSafe ? "hidden" : false}
        animate="visible"
        className="relative z-10 flex w-full max-w-2xl flex-col items-center gap-10 text-center"
      >
        <m.div variants={fadeUp} className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            What are you advertising?
          </h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
            Describe the business in a sentence or two. We&apos;ll recommend where to run it,
            who to target, and what the ads should say.
          </p>
        </m.div>

        {showBanner ? (
          <m.div
            variants={fadeUp}
            role="alert"
            className="flex w-full items-start gap-2.5 rounded-lg border border-danger/40 bg-danger/10 p-3.5 text-left"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="mt-0.5 h-4 w-4 shrink-0 fill-none stroke-danger stroke-[1.6]"
            >
              <path d="M8 1.6 15 14.4H1L8 1.6Z" strokeLinejoin="round" />
              <path d="M8 6.2v3.6" strokeLinecap="round" />
              <circle cx="8" cy="11.8" r="0.65" fill="currentColor" stroke="none" />
            </svg>
            <p className="text-sm leading-relaxed text-ink">{errorMessage}</p>
          </m.div>
        ) : null}

        <m.div variants={fadeUp} className="w-full space-y-3">
          <label htmlFor="brief-input" className="sr-only">
            Describe the business you&apos;re advertising
          </label>
          <div
            className={cn(
              "rounded-xl border border-line bg-surface text-left transition-colors",
              "focus-within:border-accent",
            )}
          >
            <textarea
              id="brief-input"
              ref={textareaRef}
              rows={MIN_ROWS}
              value={brief}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              placeholder="We sell…"
              className={cn(
                "w-full resize-none bg-transparent px-4 py-3.5 text-base text-ink outline-none",
                "placeholder:text-faint",
              )}
              style={{ maxHeight: MAX_HEIGHT_PX }}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-faint">
              <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px]">
                ⌘
              </kbd>{" "}
              <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </kbd>{" "}
              to submit
            </span>
            <Button onClick={submit} disabled={!canSubmit} loading={isSubmitting}>
              Plan campaign
            </Button>
          </div>
        </m.div>

        <m.div variants={fadeUp} className="flex w-full flex-col items-center gap-3">
          <span className="text-xs uppercase tracking-[0.14em] text-faint">
            Or try an example
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {EXAMPLE_BRIEFS.map((example) => (
              <button
                key={example.id}
                type="button"
                disabled={isSubmitting}
                onClick={() => typeExample(example.text)}
                className={cn(
                  "rounded-full border border-line px-3 py-1.5 text-xs text-muted transition-colors",
                  "hover:border-line-strong hover:text-ink",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                  "disabled:pointer-events-none disabled:opacity-40",
                )}
              >
                {example.label}
              </button>
            ))}
          </div>
        </m.div>
      </m.div>
    </div>
  );
}
