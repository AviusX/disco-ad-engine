import type {
  ChunkKind,
  EmbeddingProvider,
  RetrievalHit,
  Retriever,
  VectorStore,
} from "@/lib/rag/types";
import { extractKeywords } from "@/lib/rag/chunking";
import { buildDocumentFrequency, denseScore, lexicalScore } from "@/lib/rag/scoring";

/**
 * Dense and lexical each cover the other's failure mode on this corpus.
 * All 30 records are short, structurally identical e-commerce marketing
 * blurbs, so a vague brief lands near the same point in embedding space for
 * many of them and pure cosine similarity returns near-ties. Pure keyword
 * matching, meanwhile, fails whenever the advertiser's vocabulary drifts
 * from the catalog's (a query is free-form prose, the catalog is
 * controlled snake_case fields). 0.7/0.3 lets embeddings drive ranking in
 * the common case while keyword overlap still breaks ties and rewards
 * literal matches.
 */
const DENSE_WEIGHT = 0.7;
const LEXICAL_WEIGHT = 0.3;

export function createRetriever(embeddings: EmbeddingProvider, store: VectorStore): Retriever {
  const queryEmbeddingCache = new Map<string, number[]>();
  // Document frequencies depend only on the index, which is immutable at runtime.
  const dfCache = new Map<ChunkKind, Map<string, number>>();

  async function embedQuery(query: string): Promise<number[]> {
    const cached = queryEmbeddingCache.get(query);
    if (cached) return cached;
    const [vector] = await embeddings.embed([query]);
    queryEmbeddingCache.set(query, vector);
    return vector;
  }

  return {
    async search(query: string, kind: ChunkKind, k: number): Promise<RetrievalHit[]> {
      const chunks = store.chunks(kind);
      const queryVec = await embedQuery(query);
      const queryTerms = extractKeywords(query);

      let df = dfCache.get(kind);
      if (!df) {
        df = buildDocumentFrequency(chunks);
        dfCache.set(kind, df);
      }
      const totalDocs = chunks.length;

      const bestByParent = new Map<string, RetrievalHit>();

      for (const chunk of chunks) {
        const dense = denseScore(queryVec, chunk.vector);
        const { score: lexical, matched } = lexicalScore(queryTerms, chunk.keywords, df, totalDocs);
        const score = DENSE_WEIGHT * dense + LEXICAL_WEIGHT * lexical;

        const existing = bestByParent.get(chunk.parentId);
        if (!existing || score > existing.score) {
          bestByParent.set(chunk.parentId, {
            parentId: chunk.parentId,
            parentName: chunk.parentName,
            kind: chunk.kind,
            score,
            dense,
            lexical,
            matchedView: chunk.view,
            matchedTerms: matched,
          });
        }
      }

      return [...bestByParent.values()].sort((a, b) => b.score - a.score).slice(0, k);
    },
  };
}
