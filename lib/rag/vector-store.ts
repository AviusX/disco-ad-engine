import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ChunkKind, EmbeddedChunk, VectorIndex, VectorStore } from "@/lib/rag/types";

export function loadIndex(): VectorIndex {
  const path = join(process.cwd(), "data", "vectors.json");
  let raw: string;
  try {
    raw = readFileSync(path, "utf-8");
  } catch {
    throw new Error(`No vector index found at ${path}. Run \`bun run ingest\` first.`);
  }
  return JSON.parse(raw) as VectorIndex;
}

function groupByKind(chunks: EmbeddedChunk[]): Map<ChunkKind, EmbeddedChunk[]> {
  const byKind = new Map<ChunkKind, EmbeddedChunk[]>();
  for (const chunk of chunks) {
    const bucket = byKind.get(chunk.kind);
    if (bucket) bucket.push(chunk);
    else byKind.set(chunk.kind, [chunk]);
  }
  return byKind;
}

let instance: VectorStore | null = null;

/** Reads data/vectors.json exactly once per process. */
export function getVectorStore(): VectorStore {
  if (!instance) {
    const byKind = groupByKind(loadIndex().chunks);
    instance = {
      chunks: (kind) => byKind.get(kind) ?? [],
    };
  }
  return instance;
}
