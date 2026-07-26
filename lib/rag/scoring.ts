/**
 * Pure scoring arithmetic. No I/O, no knowledge of publishers/personas —
 * just vectors, keyword sets, and numbers in and out.
 */

import type { Chunk } from "@/lib/rag/types";

export function dotProduct(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * Both vectors are already L2-normalised (at ingest, and by the embedding
 * provider for queries), so this dot product IS the cosine similarity — the
 * "raw value" the spec calls out is just `dotProduct(queryVec, chunkVec)`.
 * Cosine similarity lives in [-1, 1]; we map it into [0, 1] with a simple
 * affine transform so it composes additively with the [0, 1] lexical score.
 * In practice these embeddings sit around 0.1-0.6 raw, so the mapped score
 * rarely approaches the extremes — that's expected, not a bug.
 */
export function denseScore(queryVec: number[], chunkVec: number[]): number {
  const raw = dotProduct(queryVec, chunkVec);
  const mapped = (raw + 1) / 2;
  return Math.min(1, Math.max(0, mapped));
}

export function buildDocumentFrequency(chunks: Chunk[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const chunk of chunks) {
    for (const term of new Set(chunk.keywords)) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  return df;
}

export function idf(term: string, df: Map<string, number>, totalDocs: number): number {
  const docFreq = df.get(term) ?? 0;
  return Math.log(1 + totalDocs / (1 + docFreq));
}

/**
 * BM25-lite: IDF weighting without BM25's term-frequency saturation or
 * document-length normalisation. Both omissions are no-ops on this corpus —
 * every chunk is a short, hand-written sentence or two of roughly uniform
 * length, and each keyword appears at most once per chunk, so there is no
 * term-frequency signal to saturate and no length skew to correct for.
 */
export function lexicalScore(
  queryTerms: string[],
  chunkKeywords: Set<string> | string[],
  df: Map<string, number>,
  totalDocs: number,
): { score: number; matched: string[] } {
  const keywords = chunkKeywords instanceof Set ? chunkKeywords : new Set(chunkKeywords);
  const uniqueQueryTerms = [...new Set(queryTerms)];

  let totalWeight = 0;
  let matchedWeight = 0;
  const matched: string[] = [];

  for (const term of uniqueQueryTerms) {
    const weight = idf(term, df, totalDocs);
    totalWeight += weight;
    if (keywords.has(term)) {
      matchedWeight += weight;
      matched.push(term);
    }
  }

  const score = totalWeight === 0 ? 0 : matchedWeight / totalWeight;
  return { score, matched };
}
