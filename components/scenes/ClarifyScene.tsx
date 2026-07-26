"use client";

import { useState, type ChangeEvent } from "react";
import { m } from "motion/react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { fadeUp, staggerContainer, useMotionSafe } from "@/components/motion/variants";
import type { ClarificationAnswer, ClarificationQuestion } from "@/lib/domain/campaign";
import { cn } from "@/lib/utils";

/** Above this length the brief is collapsed to two lines by default. */
const BRIEF_TRUNCATE_THRESHOLD = 160;

type ClarifySceneProps = {
  questions: ClarificationQuestion[];
  brief: string;
  onSubmit: (answers: ClarificationAnswer[]) => void;
  onSkip: () => void;
  isSubmitting: boolean;
};

/** Answers are keyed by question id; a missing key means "unanswered". */
type AnswerMap = Record<string, string>;

export function ClarifyScene({
  questions,
  brief,
  onSubmit,
  onSkip,
  isSubmitting,
}: ClarifySceneProps) {
  const motionSafe = useMotionSafe();
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [briefExpanded, setBriefExpanded] = useState(false);

  function selectOption(questionId: string, option: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  }

  function setFreeText(questionId: string, value: string) {
    setAnswers((prev) => {
      // An empty free-text field means the question goes back to unanswered
      // rather than being "answered" with an empty string.
      if (value.trim() === "") {
        const next = { ...prev };
        delete next[questionId];
        return next;
      }
      return { ...prev, [questionId]: value };
    });
  }

  const answeredCount = questions.filter((q) => (answers[q.id] ?? "").trim() !== "").length;

  function handleSubmit() {
    const built: ClarificationAnswer[] = questions
      .filter((q) => (answers[q.id] ?? "").trim() !== "")
      .map((q) => ({
        question_id: q.id,
        question: q.question,
        answer: answers[q.id].trim(),
      }));
    onSubmit(built);
  }

  const briefNeedsTruncation = brief.length > BRIEF_TRUNCATE_THRESHOLD;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-6 py-24">
      <m.div
        variants={staggerContainer(0.08)}
        initial={motionSafe ? "hidden" : false}
        animate="visible"
        className="w-full max-w-2xl space-y-8"
      >
        <m.div variants={fadeUp} className="space-y-4 text-center">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              A few things would sharpen this
            </h1>
            <p className="text-sm text-muted">
              Answer what you can — everything here is optional.
            </p>
          </div>

          <Card className="px-4 py-3 text-left">
            <p className="mb-1 text-xs uppercase tracking-[0.14em] text-faint">Your brief</p>
            <p
              className={cn(
                "text-sm leading-relaxed text-muted",
                briefNeedsTruncation && !briefExpanded && "line-clamp-2",
              )}
            >
              {brief}
            </p>
            {briefNeedsTruncation ? (
              <button
                type="button"
                onClick={() => setBriefExpanded((v) => !v)}
                className="mt-1.5 text-xs text-faint underline decoration-dotted underline-offset-4 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                {briefExpanded ? "Show less" : "Show more"}
              </button>
            ) : null}
          </Card>
        </m.div>

        <m.div variants={staggerContainer(0.06)} className="space-y-4">
          {questions.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              value={answers[question.id]}
              onSelectOption={(option) => selectOption(question.id, option)}
              onFreeTextChange={(value) => setFreeText(question.id, value)}
            />
          ))}
        </m.div>

        <m.div
          variants={fadeUp}
          className="flex flex-col items-center gap-3 border-t border-line pt-6"
        >
          <span className="tnum text-xs text-faint">
            {answeredCount} of {questions.length} answered
          </span>
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={onSkip} disabled={isSubmitting}>
              Plan without answering
            </Button>
            <Button onClick={handleSubmit} loading={isSubmitting} disabled={isSubmitting}>
              Continue
            </Button>
          </div>
        </m.div>
      </m.div>
    </div>
  );
}

type QuestionCardProps = {
  question: ClarificationQuestion;
  value: string | undefined;
  onSelectOption: (option: string) => void;
  onFreeTextChange: (value: string) => void;
};

function QuestionCard({ question, value, onSelectOption, onFreeTextChange }: QuestionCardProps) {
  const selectedOption = question.options.includes(value ?? "") ? value : undefined;
  // The free-text field only ever shows content the user typed themselves —
  // once a pill is selected, `value` equals that option and this collapses
  // to "", visually clearing the field without a second piece of state.
  const freeTextValue = selectedOption ? "" : (value ?? "");

  function handleFreeTextChange(event: ChangeEvent<HTMLInputElement>) {
    onFreeTextChange(event.target.value);
  }

  return (
    <m.div variants={fadeUp}>
      <Card className="space-y-3 p-4">
        <div className="space-y-1">
          <h3 className="text-sm font-medium text-ink">{question.question}</h3>
          <p className="text-xs text-muted">{question.why_asked}</p>
        </div>

        <div
          role="radiogroup"
          aria-label={question.question}
          className="flex flex-wrap gap-2"
        >
          {question.options.map((option) => {
            const isChecked = selectedOption === option;
            return (
              <label
                key={option}
                className={cn(
                  "cursor-pointer select-none rounded-full border px-3 py-1.5 text-xs transition-colors",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-canvas",
                  isChecked
                    ? "border-accent bg-accent-dim text-accent"
                    : "border-line text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <input
                  type="radio"
                  name={`clarify-${question.id}`}
                  value={option}
                  checked={isChecked}
                  onChange={() => onSelectOption(option)}
                  className="sr-only"
                />
                {option}
              </label>
            );
          })}
        </div>

        <div>
          <label
            htmlFor={`clarify-freetext-${question.id}`}
            className="mb-1.5 block text-xs text-faint"
          >
            Or describe it yourself
          </label>
          <input
            id={`clarify-freetext-${question.id}`}
            type="text"
            value={freeTextValue}
            onChange={handleFreeTextChange}
            placeholder="Type your own answer…"
            className={cn(
              "w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors",
              "placeholder:text-faint focus:border-accent",
            )}
          />
        </div>
      </Card>
    </m.div>
  );
}
