import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { EMBEDDING_MODEL_NAME, VECTOR_DIMENSION } from "../basic-rag/config.js";
import { CACHE_DIR } from "./config.js";
import { openaiClient } from "./clients.js";

export async function embedCached(texts) {
  await mkdir(CACHE_DIR, { recursive: true });
  const vectors = [], missing = [];
  for (const [i, text] of texts.entries()) {
    const key = createHash("sha256").update(JSON.stringify([EMBEDDING_MODEL_NAME, VECTOR_DIMENSION, text])).digest("hex");
    const path = new URL(`${key}.json`, CACHE_DIR);
    try {
      const value = JSON.parse(await readFile(path, "utf8"));
      if (value.length !== VECTOR_DIMENSION || !value.every(Number.isFinite)) throw new Error("Invalid cached embedding");
      vectors[i] = value;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      missing.push({ i, text, path });
    }
  }
  let tokens = 0;
  for (let start = 0; start < missing.length; start += 32) {
    const batch = missing.slice(start, start + 32);
    const response = await openaiClient().embeddings.create({
      model: EMBEDDING_MODEL_NAME, dimensions: VECTOR_DIMENSION,
      input: batch.map(item => item.text), encoding_format: "float",
    });
    tokens += response.usage.total_tokens;
    if (response.data.length !== batch.length) throw new Error("Incomplete embedding response");
    for (const item of response.data) {
      const target = batch[item.index];
      if (!target || item.embedding.length !== VECTOR_DIMENSION) throw new Error("Unexpected embedding shape");
      vectors[target.i] = item.embedding;
      const temporary = new URL(`${target.path.href}.tmp`);
      await writeFile(temporary, JSON.stringify(item.embedding));
      await rename(temporary, target.path);
    }
  }
  return { vectors, tokens, cacheHits: texts.length - missing.length };
}
