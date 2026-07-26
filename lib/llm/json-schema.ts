import { z } from "zod";

type JsonSchema = Record<string, unknown>;

/**
 * OpenAI strict mode is stricter than plain JSON Schema: every object must set
 * `additionalProperties: false` and must list *all* of its properties as
 * required. Rather than relying on Zod emitting exactly that shape, we walk the
 * generated schema and enforce it. Optionality is expressed with `.nullable()`,
 * never `.optional()`.
 */
function enforceStrict(node: unknown): void {
  if (Array.isArray(node)) {
    node.forEach(enforceStrict);
    return;
  }
  if (node === null || typeof node !== "object") return;

  const schema = node as JsonSchema;

  if (schema.type === "object" && schema.properties && typeof schema.properties === "object") {
    schema.additionalProperties = false;
    schema.required = Object.keys(schema.properties as JsonSchema);
  }

  for (const value of Object.values(schema)) enforceStrict(value);
}

export function toStrictJsonSchema(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    io: "input",
  }) as JsonSchema;
  // $schema is rejected by the API.
  delete json.$schema;
  enforceStrict(json);
  return json;
}
