// Qdrant 1.20+ computes BM25 from stored payload text, including corpus stats.
export async function ensureBM25Index(client, collectionName = "people") {
  const { version } = await client.versionInfo();
  const [major, minor] = version.replace(/^v/, "").split(".").map(Number);
  if (!(major > 1 || (major === 1 && minor >= 20))) {
    throw new Error(`Native text BM25 requires Qdrant server >= 1.20; found ${version}. Upgrade your cluster or use RETRIEVAL_MODE=dense.`);
  }
  const collection = await client.getCollection(collectionName);
  const existing = collection.payload_schema?.text;
  const scoring = existing?.params?.scoring;
  if (existing?.data_type === "text" && (scoring === true || scoring?.type === "bm25")) return;
  if (existing && existing.data_type !== "text") {
    throw new Error("The text payload already has a non-text index. Review it before enabling BM25.");
  }
  await client.createPayloadIndex(collectionName, {
    field_name: "text",
    field_schema: {
      type: "text", tokenizer: "word", lowercase: true,
      ...existing?.params,
      scoring: true,
    },
    wait: true,
  });
}
