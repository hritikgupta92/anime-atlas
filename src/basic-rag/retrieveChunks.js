import { QdrantClient } from "@qdrant/js-client-rest";
import "dotenv/config";
import { ensureBM25Index } from "./ensureBM25Index.js";

// Injectable client allows tests without network calls.
export function createRetriever(qdrant, collectionName = "people") {
  let indexReady;
  return async function retrieveChunks(queryText, embedding, {
    mode = "hybrid", limit = 3, candidateLimit = 20, filter,
  } = {}) {
    if (!["dense", "bm25", "hybrid"].includes(mode)) {
      throw new Error("mode must be dense, bm25, or hybrid");
    }
    if (typeof queryText !== "string" || !queryText.trim()) return [];
    if (!Number.isInteger(limit) || limit < 1 ||
        !Number.isInteger(candidateLimit) || candidateLimit < limit) {
      throw new Error("Use positive integer limits with candidateLimit >= limit");
    }
    if (mode !== "bm25" && (!Array.isArray(embedding) || embedding.length === 0)) {
      throw new Error("Dense and hybrid retrieval require a question embedding");
    }
    if (mode !== "dense") {
      indexReady ??= ensureBM25Index(qdrant, collectionName).catch((error) => {
        indexReady = undefined;
        throw error;
      });
      await indexReady;
    }
    const filterOption = filter ? { filter } : {};
    const dense = { query: embedding, ...filterOption }; // Existing unnamed dense vector.
    const bm25 = { query: { text: queryText }, using: "text", ...filterOption };
    const request = mode === "hybrid" ? {
      prefetch: [
        { ...dense, limit: candidateLimit },
        { ...bm25, limit: candidateLimit },
      ],
      // Qdrant RRF sums 1 / (60 + rank), with ranks starting at 0.
      // Raw BM25 and cosine scores are not directly comparable.
      query: { rrf: { k: 60 } },
    } : mode === "dense" ? dense : bm25;
    const result = await qdrant.query(collectionName, {
      ...request, ...filterOption, with_payload: true, limit,
    });
    return result.points;
  };
}

let defaultRetriever;
export async function retrieveChunks(queryText, embedding, options) {
  defaultRetriever ??= createRetriever(new QdrantClient({
    url: process.env.QDRANT_HOST,
    apiKey: process.env.QDRANT_API_KEY,
  }));
  return defaultRetriever(queryText, embedding, options);
}
