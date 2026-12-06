import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRetriever } from "../basic-rag/retrieveChunks.js";
import { ensureBM25Index } from "../basic-rag/ensureBM25Index.js";
import { COLLECTION, CATALOG_PATH, MODEL } from "./config.js";
import { EMBEDDING_MODEL_NAME, VECTOR_DIMENSION } from "../basic-rag/config.js";
import { qdrantClient } from "./clients.js";
import { embedCached } from "./embeddings.js";
import { answerQuestion } from "./answer.js";
import { retrievalMetrics, matchesFilter, answerMetrics } from "./metrics.js";

const casesText = await readFile(new URL("../../evals/anime-cases.json", import.meta.url), "utf8");
const cases = JSON.parse(casesText);
const catalogText = await readFile(CATALOG_PATH, "utf8");
const catalog = JSON.parse(catalogText);
const ids = new Set(catalog.map(r => r.id));
for (const c of cases) for (const id of c.relevantIds) if (!ids.has(id)) throw new Error(`Missing eval source ${id}`);
const client = qdrantClient();
await ensureBM25Index(client, COLLECTION);
// Verify the live corpus matches the selected snapshot before reporting scores.
if ((await client.count(COLLECTION, { exact: true })).count !== catalog.length) throw new Error("Complete catalog ingestion first; live point count differs");
for (let i = 0; i < catalog.length; i += 256) {
  const expected = catalog.slice(i, i + 256);
  const stored = await client.retrieve(COLLECTION, { ids: expected.map(r => r.id), with_payload: true, with_vector: false });
  const hashes = new Map(stored.map(p => [p.id, p.payload.contentHash]));
  if (expected.some(r => hashes.get(r.id) !== r.payload.contentHash)) throw new Error("Live corpus differs from local snapshot; rerun ingestion");
}
const retrieval = createRetriever(client, COLLECTION);
const embedded = await embedCached(cases.map(c => c.question));
const rows = [];
const withAnswers = process.argv.includes("--answers");
for (const [i, fixture] of cases.entries()) {
  for (const mode of ["dense", "bm25", "hybrid"]) {
    const started = performance.now();
    const points = await retrieval(fixture.question, embedded.vectors[i], { mode, limit: 5, filter: fixture.filter });
    const row = { caseId: fixture.id, franchise: fixture.franchise, kind: fixture.kind, mode,
      question: fixture.question, retrievalMs: performance.now() - started,
      retrieved: points.map(p => ({ id: p.id, title: p.payload.title, score: p.score })),
      metrics: retrievalMetrics(points.map(p => p.id), fixture.relevantIds),
      filterCompliance: fixture.filter ? points.length > 0 && points.every(p => matchesFilter(p.payload, fixture.filter)) : null };
    if (withAnswers && mode === "hybrid") {
      const answerStart = performance.now();
      try {
        row.answer = await answerQuestion(fixture.question, points);
        row.answerMetrics = answerMetrics(row.answer, fixture, points);
      } catch (error) {
        row.answerError = error.message;
      }
      row.answerMs = performance.now() - answerStart;
    }
    rows.push(row);
  }
  console.log(`Evaluated ${i + 1}/${cases.length}: ${fixture.id}`);
}
const average = values => values.length ? values.reduce((a, b) => a + Number(b), 0) / values.length : null;
const summary = Object.fromEntries(["dense", "bm25", "hybrid"].map(mode => {
  const subset = rows.filter(r => r.mode === mode), scored = subset.filter(r => r.metrics);
  return [mode, { answerableQueries: scored.length, hitAt5: average(scored.map(r => r.metrics.hit)),
    mrrAt5: average(scored.map(r => r.metrics.reciprocalRank)),
    meanRetrievalMs: average(subset.map(r => r.retrievalMs)),
    filterCompliance: average(subset.filter(r => r.filterCompliance !== null).map(r => r.filterCompliance)) }];
}));
const generated = rows.filter(r => r.answerMetrics);
const answerSummary = withAnswers ? { attempted: cases.length, completed: generated.length,
  errors: rows.filter(r => r.answerError).length,
  expectedTermsPassRate: average(generated.filter(r => r.answerMetrics.expectedTermsPresent !== null).map(r => r.answerMetrics.expectedTermsPresent)),
  abstentionAccuracy: average(generated.map(r => r.answerMetrics.abstentionCorrect)),
  unanswerableAbstentionRate: average(generated.filter(r => r.kind === "unanswerable").map(r => r.answerMetrics.abstentionCorrect)),
  citationIdValidity: average(generated.map(r => r.answerMetrics.citationIdsValid)),
  citationConsistency: average(generated.map(r => r.answerMetrics.citationsConsistent)),
  expectedSourceCitationRate: average(generated.filter(r => r.answerMetrics.expectedSourceCited !== null).map(r => r.answerMetrics.expectedSourceCited)),
  inputTokens: generated.reduce((n, r) => n + (r.answer.usage.input_tokens ?? 0), 0),
  outputTokens: generated.reduce((n, r) => n + (r.answer.usage.output_tokens ?? 0), 0) } : null;
const report = { createdAt: new Date().toISOString(), collection: COLLECTION, corpusSize: catalog.length,
  corpusSha256: createHash("sha256").update(catalogText).digest("hex"),
  casesSha256: createHash("sha256").update(casesText).digest("hex"),
  embeddingModel: EMBEDDING_MODEL_NAME, dimensions: VECTOR_DIMENSION, answerModel: MODEL,
  candidateLimit: 20, rrfK: 60, embeddingTokens: embedded.tokens,
  limitations: ["Small developer-authored benchmark; not a held-out generalization claim.",
    "Known relevant record labels are not exhaustive relevance judgments.",
    "Answer term/citation checks are heuristics, not semantic grounding scores; inspect saved answers.",
    "Latency is one sequential remote run, excluding question embedding and not a load test.",
    "Filter cases supply structured filters; they do not evaluate natural-language filter extraction."],
  summary, answerSummary, rows };
const out = new URL("../../evals/results/", import.meta.url);
await mkdir(out, { recursive: true });
const filename = `${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
await writeFile(new URL(filename, out), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ summary, answerSummary, report: `evals/results/${filename}` }, null, 2));
if (answerSummary?.errors) process.exitCode = 1;
