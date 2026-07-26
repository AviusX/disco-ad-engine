/**
 * Builds data/vectors.json from the catalog. Run with `bun run ingest`.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getCatalog } from "@/lib/data/catalog";
import { buildAllChunks } from "@/lib/rag/chunking";
import { createOpenAIEmbeddings } from "@/lib/rag/embeddings";
import type { EmbeddedChunk, VectorIndex } from "@/lib/rag/types";

const MODEL = "text-embedding-3-small";

function round6(v: number[]): number[] {
  return v.map((x) => Math.round(x * 1e6) / 1e6);
}

async function ingest(): Promise<void> {
  const start = Date.now();

  const catalog = getCatalog();
  const publishers = catalog.publishers();
  const personas = catalog.personas();
  console.log(`Loaded ${publishers.length} publishers and ${personas.length} personas.`);

  const chunks = buildAllChunks(publishers, personas);
  console.log(`Built ${chunks.length} chunks.`);

  const embeddings = createOpenAIEmbeddings();
  const vectors = await embeddings.embed(chunks.map((c) => c.text));
  const dimensions = vectors[0]?.length ?? 0;
  console.log(`Embedded ${vectors.length} chunks at ${dimensions} dimensions with ${MODEL}.`);

  const embeddedChunks: EmbeddedChunk[] = chunks.map((chunk, i) => ({
    ...chunk,
    vector: round6(vectors[i]),
  }));

  const index: VectorIndex = {
    model: MODEL,
    dimensions,
    builtAt: new Date().toISOString(),
    chunks: embeddedChunks,
  };

  const outPath = join(process.cwd(), "data", "vectors.json");
  writeFileSync(outPath, JSON.stringify(index, null, 2));

  const elapsedMs = Date.now() - start;
  console.log(`Wrote ${outPath} (${embeddedChunks.length} chunks) in ${elapsedMs}ms.`);
}

ingest().catch((err) => {
  console.error("Ingest failed:", err);
  process.exit(1);
});
