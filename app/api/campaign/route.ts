import { z } from "zod";
import { encodeEvent, SSE_HEADERS, type RunEvent } from "@/lib/llm/events";
import { runCampaign } from "@/lib/llm/run-campaign";

const body = z.object({
  brief: z.string().min(1).max(2000),
  answers: z
    .array(z.object({ question_id: z.string(), question: z.string(), answer: z.string() }))
    .default([]),
});

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: "A brief is required." }, { status: 400 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: RunEvent) => {
        if (open) controller.enqueue(encodeEvent(event));
      };

      try {
        const result = await runCampaign(parsed.data, send);
        send({ type: "done", result });
      } catch (error) {
        console.error("campaign run failed", error);
        send({
          type: "error",
          message: error instanceof Error ? error.message : "The planning run failed.",
        });
      } finally {
        open = false;
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
