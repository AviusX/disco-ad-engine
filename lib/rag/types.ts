/**
 * Retrieval contracts. Everything downstream depends on these interfaces rather
 * than on OpenAI or on an in-memory array, which is what makes swapping in a
 * real vector database a single-file change.
 */

export type ChunkKind = "publisher" | "persona";

/** One semantic view of one catalog record. See lib/rag/chunking.ts. */
export type Chunk = {
  /** "pub_007:identity" */
  id: string;
  /** "pub_007" — the record this view belongs to. */
  parentId: string;
  parentName: string;
  kind: ChunkKind;
  view: string;
  text: string;
  /** Pre-extracted lexical terms, so scoring does no tokenising at query time. */
  keywords: string[];
};

/** A chunk plus its L2-normalised embedding. */
export type EmbeddedChunk = Chunk & { vector: number[] };

export type VectorIndex = {
  model: string;
  dimensions: number;
  builtAt: string;
  chunks: EmbeddedChunk[];
};

export interface EmbeddingProvider {
  /** Returns one vector per input, in order. Vectors are L2-normalised. */
  embed(texts: string[]): Promise<number[][]>;
}

export interface VectorStore {
  chunks(kind: ChunkKind): EmbeddedChunk[];
}

export type RetrievalHit = {
  parentId: string;
  parentName: string;
  kind: ChunkKind;
  /** Blended 0-1 score used for ranking. */
  score: number;
  /** Embedding similarity component, 0-1. */
  dense: number;
  /** Term-overlap component, 0-1. */
  lexical: number;
  /** Which semantic view of the record matched best. */
  matchedView: string;
  /** Catalog terms the query hit literally — good UI evidence. */
  matchedTerms: string[];
};

export interface Retriever {
  search(query: string, kind: ChunkKind, k: number): Promise<RetrievalHit[]>;
}
