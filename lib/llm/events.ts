import type { CampaignResult, ClarificationQuestion } from "@/lib/domain/campaign";
import type { ChunkKind } from "@/lib/rag/types";

export type Phase = "reading" | "retrieving" | "matching" | "planning" | "writing";

export type EvidenceItem = {
  id: string;
  name: string;
  score: number;
  dense: number;
  lexical: number;
  matchedTerms: string[];
};

/**
 * Everything the client learns about a run. These are real signals emitted as
 * the agent works, not a scripted progress animation.
 */
export type RunEvent =
  | { type: "phase"; phase: Phase }
  | { type: "tool"; name: string; status: "start" | "done"; detail?: string }
  | { type: "evidence"; kind: ChunkKind; query: string; items: EvidenceItem[] }
  | { type: "clarify"; questions: ClarificationQuestion[] }
  | { type: "done"; result: CampaignResult }
  | { type: "error"; message: string };

const encoder = new TextEncoder();

/** Server-Sent Events framing. Next's docs cover raw streams but not SSE itself. */
export function encodeEvent(event: RunEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  // Disables proxy buffering (nginx), which would otherwise hold the stream.
  "X-Accel-Buffering": "no",
} as const;

/** Parses the `data:` lines of an SSE body into typed events. Used by the client. */
export async function* readEventStream(body: ReadableStream<Uint8Array>): AsyncGenerator<RunEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (line) yield JSON.parse(line.slice(6)) as RunEvent;
      boundary = buffer.indexOf("\n\n");
    }
  }
}
