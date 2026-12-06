import { readFile } from "node:fs/promises";
import { CATALOG_PATH, COLLECTION } from "./config.js";
import { VECTOR_DIMENSION } from "../basic-rag/config.js";
import { qdrantClient } from "./clients.js";
import { ensureBM25Index } from "../basic-rag/ensureBM25Index.js";
import { embedCached } from "./embeddings.js";

const records = JSON.parse(await readFile(CATALOG_PATH, "utf8"));
const limitArg = process.argv.find(arg => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : records.length;
if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit must be a positive integer");
const selected = records.slice(0, limit);
const client = qdrantClient();
if (!(await client.collectionExists(COLLECTION)).exists) {
  await client.createCollection(COLLECTION, { vectors: { size: VECTOR_DIMENSION, distance: "Cosine" } });
}
const info = await client.getCollection(COLLECTION);
if (info.config.params.vectors?.size !== VECTOR_DIMENSION || info.config.params.vectors?.distance !== "Cosine") {
  throw new Error("Collection vector settings do not match; use a different ANIME_COLLECTION");
}
await ensureBM25Index(client, COLLECTION);
for (const [field, type] of Object.entries({ year: "integer", episodes: "integer", score: "float", type: "keyword", genres: "keyword", franchise: "keyword" })) {
  if (!info.payload_schema?.[field]) {
    await client.createPayloadIndex(COLLECTION, { field_name: field, field_schema: type, wait: true });
  }
}
let totalTokens = 0, cacheHits = 0;
for (let start = 0; start < selected.length; start += 32) {
  const batch = selected.slice(start, start + 32);
  const embedded = await embedCached(batch.map(record => record.payload.text));
  totalTokens += embedded.tokens;
  cacheHits += embedded.cacheHits;
  await client.upsert(COLLECTION, {
    wait: true,
    points: batch.map((record, i) => ({ ...record, vector: embedded.vectors[i] })),
  });
  console.log(`Indexed ${Math.min(start + 32, selected.length)}/${selected.length}`);
}
console.log(JSON.stringify({ collection: COLLECTION, submitted: selected.length,
  stored: (await client.count(COLLECTION, { exact: true })).count, embeddingTokens: totalTokens, cacheHits }));
