import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";
import OpenAI from "openai";
export function qdrantClient() {
  if (!process.env.QDRANT_HOST) throw new Error("Set QDRANT_HOST in .env");
  return new QdrantClient({ url: process.env.QDRANT_HOST, apiKey: process.env.QDRANT_API_KEY, timeout: 60000 });
}
export function openaiClient() {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60000, maxRetries: 2 });
}
