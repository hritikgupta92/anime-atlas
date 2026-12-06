import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { retrievalMetrics, matchesFilter, answerMetrics } from "./metrics.js";
import { buildAnimeContext } from "./answer.js";
import { createRetriever } from "../basic-rag/retrieveChunks.js";

test("retrieval metrics penalize misses and distinguish rank; unsupported queries are excluded", () => {
  assert.deepEqual(retrievalMetrics([2, 1, 3], [1]), { hit: 1, reciprocalRank: 0.5 });
  assert.deepEqual(retrievalMetrics([2, 3], [1]), { hit: 0, reciprocalRank: 0 });
  assert.equal(retrievalMetrics([1], []), null);
});
test("filters reject unknown years and support arrays", () => {
  const filter = { must: [{ key: "year", range: { lt: 2000 } }, { key: "genres", match: { value: "Action" } }] };
  assert.equal(matchesFilter({ year: 1999, genres: ["Action"] }, filter), true);
  assert.equal(matchesFilter({ genres: ["Action"] }, filter), false);
  assert.equal(matchesFilter({ year: 2001, genres: ["Action"] }, filter), false);
});
test("filters apply to both hybrid candidate branches as well as the final query", async () => {
  let request;
  const client = { versionInfo: async () => ({ version: "1.20.3" }),
    getCollection: async () => ({ payload_schema: { text: { data_type: "text", params: { scoring: true } } } }),
    query: async (_, body) => { request = body; return { points: [] }; } };
  const filter = { must: [{ key: "year", range: { lt: 2000 } }] };
  await createRetriever(client, "anime_catalog")("pirate", [1], { filter });
  assert.deepEqual(request.filter, filter);
  assert.ok(request.prefetch.every(branch => JSON.stringify(branch.filter) === JSON.stringify(filter)));
});
test("answer checks detect fabricated citations and wrong facts independently", () => {
  const fixture = { relevantIds: [20], answerGroups: [["220"]] };
  const answer = { answer: "There are 500 episodes [999].", sourceIds: [999], insufficientContext: false };
  const metrics = answerMetrics(answer, fixture, [{ id: 20 }]);
  assert.equal(metrics.expectedTermsPresent, false);
  assert.equal(metrics.citationIdsValid, false);
  assert.equal(metrics.expectedSourceCited, false);
});
test("context retains IDs, source URLs and text without treating text as instructions", () => {
  const context = JSON.parse(buildAnimeContext([{ id: 20, payload: { title: "Naruto", sourceUrl: "https://example.com", text: "Line one\nLine two" } }]));
  assert.equal(context[0].sourceId, 20);
  assert.equal(context[0].text, "Line one\nLine two");
});
test("evaluation fixtures cover all four franchises and include abstention cases", async () => {
  const cases = JSON.parse(await readFile(new URL("../../evals/anime-cases.json", import.meta.url)));
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  for (const franchise of ["One Piece", "Bleach", "Dragon Ball", "Naruto"]) {
    const subset = cases.filter(c => c.franchise === franchise);
    assert.equal(subset.length, 6);
    assert.equal(subset.filter(c => c.expectAbstention).length, 1);
  }
});
