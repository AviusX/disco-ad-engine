import "server-only";
import { getCatalog } from "@/lib/data/catalog";
import { createOpenAIEmbeddings } from "@/lib/rag/embeddings";
import { createRetriever } from "@/lib/rag/retriever";
import { getVectorStore } from "@/lib/rag/vector-store";
import type { Retriever } from "@/lib/rag/types";
import type { RunEvent } from "./events";
import { createArtifacts, type RunContext } from "./tools/tool";

/**
 * Composition root. This is the only place concrete implementations are chosen;
 * everything downstream sees interfaces. Swapping the in-memory index for a
 * hosted vector database is a change to this file and nothing else.
 */
let retriever: Retriever | null = null;

function getRetriever(): Retriever {
  // Held across requests so the embedded-query and document-frequency caches
  // stay warm for the life of the process.
  retriever ??= createRetriever(createOpenAIEmbeddings(), getVectorStore());
  return retriever;
}

export function createRunContext(emit: (event: RunEvent) => void = () => {}): RunContext {
  return {
    catalog: getCatalog(),
    retriever: getRetriever(),
    artifacts: createArtifacts(),
    emit,
  };
}
