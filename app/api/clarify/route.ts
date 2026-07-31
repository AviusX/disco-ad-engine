import { z } from "zod";
import { runClarify } from "@/lib/llm/run-clarify";

const body = z.object({ brief: z.string().min(1).max(2000) });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: "A brief is required." }, { status: 400 });
  }

  try {
    const outcome = await runClarify(parsed.data.brief);
    return Response.json(outcome);
  } catch (error) {
    console.error("clarify failed", error);
    // Triage is an optimisation and a scope gate, not a hard dependency. If it
    // fails outright, let the user through to planning rather than blocking
    // them on an infra error unrelated to their brief.
    return Response.json({ status: "ready" });
  }
}
