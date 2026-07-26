import { z } from "zod";
import { runClarify } from "@/lib/llm/run-clarify";

const body = z.object({ brief: z.string().min(1).max(2000) });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: "A brief is required." }, { status: 400 });
  }

  try {
    const questions = await runClarify(parsed.data.brief);
    return Response.json({ questions });
  } catch (error) {
    console.error("clarify failed", error);
    // Triage is an optimisation, not a gate. If it fails, the user should still
    // be able to plan, so we report "nothing to ask" rather than an error.
    return Response.json({ questions: null });
  }
}
