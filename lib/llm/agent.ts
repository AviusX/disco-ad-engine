import "server-only";
import type { ResponseInput } from "openai/resources/responses/responses";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
import { getOpenAI } from "./client";
import { toResponsesTool, type AnyTool, type RunContext } from "./tools/tool";

export type AgentConfig = {
  model: string;
  instructions: string;
  input: ResponseInput;
  tools: AnyTool[];
  reasoningEffort?: "low" | "medium" | "high";
  /** Safety valve against a tool-call loop. */
  maxTurns?: number;
  /** When set, the model's message is constrained to this JSON Schema. */
  textFormat?: { name: string; schema: Record<string, unknown> };
};

export type AgentOutcome = {
  outputText: string;
  /** Full transcript, so a caller can run a follow-up turn against it. */
  transcript: ResponseInput;
  toolCallCount: number;
};

/**
 * The whole agent loop. It knows nothing about publishers, personas or budgets
 * — only how to run a conversation, hand function calls to the registry, and
 * feed the results back. That ignorance is deliberate: every capability lives
 * behind the `Tool` interface, so adding one never touches this file.
 */
export async function runAgent(config: AgentConfig, ctx: RunContext): Promise<AgentOutcome> {
  const client = getOpenAI();
  const byName = new Map(config.tools.map((t) => [t.name, t]));
  const transcript: ResponseInput = [...config.input];
  let toolCallCount = 0;

  for (let turn = 0; turn < (config.maxTurns ?? 6); turn++) {
    const response = await client.responses.create({
      model: config.model,
      instructions: config.instructions,
      input: transcript,
      tools: config.tools.length ? config.tools.map(toResponsesTool) : undefined,
      reasoning: config.reasoningEffort ? { effort: config.reasoningEffort } : undefined,
      text: config.textFormat
        ? {
            format: {
              type: "json_schema",
              name: config.textFormat.name,
              strict: true,
              schema: config.textFormat.schema,
            },
          }
        : undefined,
      stream: false,
    });

    const calls = response.output.filter((item) => item.type === "function_call");
    if (calls.length === 0) {
      return { outputText: response.output_text, transcript, toolCallCount };
    }

    // Reasoning and tool-call items must be replayed in order or the next
    // request is rejected. The SDK helper normalises output items into valid
    // input items; filtering the array down to messages would drop the
    // reasoning the model needs to continue.
    transcript.push(...toResponseInputItems(response.output));

    for (const call of calls) {
      toolCallCount++;
      transcript.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify(await invoke(byName.get(call.name), call.arguments, ctx)),
      });
    }
  }

  return { outputText: "", transcript, toolCallCount };
}

/**
 * Failures are returned to the model rather than thrown, so a malformed
 * argument becomes something it can correct on the next turn instead of a
 * dead run.
 */
async function invoke(
  tool: AnyTool | undefined,
  rawArguments: string,
  ctx: RunContext,
): Promise<unknown> {
  if (!tool) return { error: "Unknown tool." };

  try {
    const parsed = tool.input.parse(JSON.parse(rawArguments));
    return await tool.execute(parsed as never, ctx);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Tool execution failed." };
  }
}
