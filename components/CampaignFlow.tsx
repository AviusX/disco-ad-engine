"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import type {
  CampaignResult,
  ClarificationAnswer,
  ClarificationQuestion,
  ClarifyOutcome,
} from "@/lib/domain/campaign";
import { readEventStream, type RunEvent } from "@/lib/llm/events";
import { BriefScene } from "@/components/scenes/BriefScene";
import { ClarifyScene } from "@/components/scenes/ClarifyScene";
import { ThinkingScene } from "@/components/scenes/ThinkingScene";
import { ResultScene } from "@/components/scenes/ResultScene";
import { InspectorRail } from "@/components/explain";
import { Button } from "@/components/ui/Button";

type Stage = "brief" | "triaging" | "questions" | "running" | "result" | "failed";

const READING: RunEvent[] = [{ type: "phase", phase: "reading" }];

export function CampaignFlow() {
  const [stage, setStage] = useState<Stage>("brief");
  const [brief, setBrief] = useState("");
  const [questions, setQuestions] = useState<ClarificationQuestion[]>([]);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [result, setResult] = useState<CampaignResult | null>(null);
  const [failure, setFailure] = useState("");
  const [scopeError, setScopeError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  async function submitBrief(text: string) {
    setBrief(text);
    setScopeError(null);
    setStage("triaging");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/clarify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief: text }),
        signal: controller.signal,
      });
      const data: ClarifyOutcome = await response.json();

      if (data.status === "out_of_scope") {
        setScopeError(data.message);
        setStage("brief");
        return;
      }
      if (data.status === "clarify") {
        setQuestions(data.questions);
        setStage("questions");
        return;
      }
      await plan(text, []);
    } catch (error) {
      if (controller.signal.aborted) return;
      // Triage is an optimisation, not a gate: if it fails, plan anyway.
      console.warn("triage failed, planning without clarification", error);
      await plan(text, []);
    }
  }

  async function plan(text: string, answers: ClarificationAnswer[]) {
    setStage("running");
    setEvents(READING);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/campaign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief: text, answers }),
        signal: controller.signal,
      });
      if (!response.body) throw new Error("The server returned no event stream.");

      for await (const event of readEventStream(response.body)) {
        if (event.type === "done") {
          setResult(event.result);
          setStage("result");
          return;
        }
        if (event.type === "error") {
          setFailure(event.message);
          setStage("failed");
          return;
        }
        setEvents((current) => [...current, event]);
      }

      // The stream closed without a terminal event.
      setFailure("The planning run ended unexpectedly.");
      setStage("failed");
    } catch (error) {
      if (controller.signal.aborted) return;
      setFailure(error instanceof Error ? error.message : "The planning run failed.");
      setStage("failed");
    }
  }

  function restart() {
    abortRef.current?.abort();
    setStage("brief");
    setBrief("");
    setScopeError(null);
    setQuestions([]);
    setEvents([]);
    setResult(null);
    setFailure("");
  }

  return (
    <>
      <AnimatePresence mode="wait">
        <m.div
          key={stage === "triaging" ? "running" : stage}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          // The inspector rail is fixed to the right edge, so the results have to
          // reserve its width or the widest rows slide underneath it.
          className={stage === "result" ? "lg:pr-80" : undefined}
        >
          {stage === "brief" && (
            <BriefScene
              onSubmit={submitBrief}
              isSubmitting={false}
              initialValue={brief}
              errorMessage={scopeError}
            />
          )}

          {stage === "triaging" && <ThinkingScene events={READING} brief={brief} />}

          {stage === "questions" && (
            <ClarifyScene
              questions={questions}
              brief={brief}
              onSubmit={(answers) => plan(brief, answers)}
              onSkip={() => plan(brief, [])}
              isSubmitting={false}
            />
          )}

          {stage === "running" && <ThinkingScene events={events} brief={brief} />}

          {stage === "result" && result && (
            <ResultScene result={result} brief={brief} onRestart={restart} />
          )}

          {stage === "failed" && <Failure message={failure} onRetry={restart} />}
        </m.div>
      </AnimatePresence>

      {stage === "result" && <InspectorRail />}
    </>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="mb-3 text-xs uppercase tracking-[0.18em] text-danger">Run failed</p>
      <p className="mb-8 text-balance leading-relaxed text-muted">{message}</p>
      <Button onClick={onRetry}>Start over</Button>
    </div>
  );
}
