import { createRetriever } from "../basic-rag/retrieveChunks.js";
import { COLLECTION } from "./config.js";
import { qdrantClient } from "./clients.js";
import { embedCached } from "./embeddings.js";
import { answerQuestion } from "./answer.js";

const question = process.argv.slice(2).join(" ") || "Who gives Ichigo his Soul Reaper powers in Bleach?";
const mode = process.env.RETRIEVAL_MODE || "hybrid";
if (!["dense", "bm25", "hybrid"].includes(mode)) throw new Error("Invalid RETRIEVAL_MODE");
const embedding = mode === "bm25" ? undefined : (await embedCached([question])).vectors[0];
// Filters are explicit API options. This CLI does not pretend to parse arbitrary constraints.
const points = await createRetriever(qdrantClient(), COLLECTION)(question, embedding, { mode, limit: 5 });
console.table(points.map(point => ({ id: point.id, title: point.payload.title, score: point.score })));
console.log(JSON.stringify(await answerQuestion(question, points), null, 2));
