import { QdrantClient } from "@qdrant/js-client-rest";
import { randomUUID } from "node:crypto";
import "dotenv/config";
import { VECTOR_DIMENSION } from "./config.js";

// Initialize the Qdrant client
const client = new QdrantClient({
  url: process.env.QDRANT_HOST, // Replace with your Qdrant server URL
  apiKey: process.env.QDRANT_API_KEY, // Optional: Add your API key if authentication is enabled
});

export async function storageEmbeddings(filePath, chunks, embeddings) {
  const { exists } = await client.collectionExists("people");
  if (!exists) {
    await client.createCollection("people", {
      vectors: { size: VECTOR_DIMENSION, distance: "Cosine" },
    });
  }

  const points = chunks.map((chunk, index) => ({
    id: randomUUID(),
    vector: embeddings[index],
    payload: { text: chunk, filePath: filePath, paragraphIndex: index + 1 },
  }));

  await client.upsert("people", {points});
}
