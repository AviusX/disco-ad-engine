/** The one file allowed to know we call OpenAI for embeddings. */

import OpenAI from "openai";
import type { EmbeddingProvider } from "@/lib/rag/types";

const MODEL = "text-embedding-3-small";
const MAX_BATCH_SIZE = 96;

export function l2Normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  if (norm === 0) return v;
  return v.map((x) => x / norm);
}

export function createOpenAIEmbeddings(apiKey?: string): EmbeddingProvider {
  const key = apiKey ?? process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error(
      "OPENAI_API_KEY is not set. Pass an API key to createOpenAIEmbeddings or set it in the environment.",
    );
  }
  const client = new OpenAI({ apiKey: key });

  return {
    async embed(texts: string[]): Promise<number[][]> {
      const vectors: number[][] = new Array(texts.length);

      for (let start = 0; start < texts.length; start += MAX_BATCH_SIZE) {
        const batch = texts.slice(start, start + MAX_BATCH_SIZE);
        const response = await client.embeddings.create({ model: MODEL, input: batch });
        for (const item of response.data) {
          vectors[start + item.index] = l2Normalize(item.embedding);
        }
      }

      return vectors;
    },
  };
}
