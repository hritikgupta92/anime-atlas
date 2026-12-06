import test from "node:test";
import assert from "node:assert/strict";
import { createRetriever } from "./retrieveChunks.js";
import { ensureBM25Index } from "./ensureBM25Index.js";

function fakeClient({ version = "1.20.0", schema = {} } = {}) {
  const calls = [];
  const client = {
    versionInfo: async () => ({ version }),
    getCollection: async () => ({ payload_schema: schema }),
    createPayloadIndex: async (...args) => calls.push(["index", ...args]),
    query: async (...args) => {
      calls.push(["query", ...args]);
      return { points: [{ id: "a", score: 0.03, payload: { text: "Shadow possession" } }] };
    },
  };
  return { client, calls };
}

test("hybrid creates a scoring index once and fuses both candidate lists on Qdrant", async () => {
  const { client, calls } = fakeClient();
  const retrieve = createRetriever(client);
  const points = await retrieve("shadow", [0.1, 0.2]);
  await retrieve("jutsu", [0.3, 0.4]);
  assert.equal(points[0].payload.text, "Shadow possession");
  assert.equal(calls.filter(([kind]) => kind === "index").length, 1);
  assert.equal(calls[0][2].field_schema.scoring, true);
  assert.equal(calls[0][2].wait, true);
  assert.deepEqual(calls[1][2], {
    prefetch: [
      { query: [0.1, 0.2], limit: 20 },
      { query: { text: "shadow" }, using: "text", limit: 20 },
    ],
    query: { rrf: { k: 60 } }, with_payload: true, limit: 3,
  });
});

test("dense baseline works without BM25 setup on older servers", async () => {
  const { client, calls } = fakeClient({ version: "1.15.0" });
  await createRetriever(client)("shadow", [1], { mode: "dense" });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][2], { query: [1], with_payload: true, limit: 3 });
});

test("BM25 baseline needs no embedding and reuses an existing scoring index", async () => {
  const { client, calls } = fakeClient({ schema: { text: {
    data_type: "text", params: { type: "text", scoring: true },
  } } });
  await createRetriever(client)("Shikamaru's jutsu?", undefined, { mode: "bm25" });
  assert.deepEqual(calls, [["query", "people", {
    query: { text: "Shikamaru's jutsu?" }, using: "text", with_payload: true, limit: 3,
  }]]);
});

test("unsupported servers fail before creating an index or querying", async () => {
  const { client, calls } = fakeClient({ version: "1.19.0" });
  await assert.rejects(ensureBM25Index(client), /requires Qdrant server >= 1.20/);
  assert.equal(calls.length, 0);
});

test("enabling scoring preserves existing text tokenization settings", async () => {
  const { client, calls } = fakeClient({ schema: { text: {
    data_type: "text", params: { type: "text", tokenizer: "whitespace", lowercase: false },
  } } });
  await ensureBM25Index(client);
  assert.equal(calls[0][2].field_schema.tokenizer, "whitespace");
  assert.equal(calls[0][2].field_schema.lowercase, false);
  assert.equal(calls[0][2].field_schema.scoring, true);
});

test("empty and invalid requests do not reach Qdrant", async () => {
  const { client, calls } = fakeClient();
  const retrieve = createRetriever(client);
  assert.deepEqual(await retrieve("  ", [1]), []);
  await assert.rejects(retrieve("shadow", [1], { mode: "invalid" }), /mode must/);
  await assert.rejects(retrieve("shadow", undefined), /question embedding/);
  await assert.rejects(retrieve("shadow", [1], { candidateLimit: 1 }), /candidateLimit/);
  assert.equal(calls.length, 0);
});
