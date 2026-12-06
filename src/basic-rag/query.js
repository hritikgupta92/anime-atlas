import { buildContext } from "./buildContext.js";
import { createEmbeddings } from "./createEmbeddings.js"
import { retrieveChunks } from "./retrieveChunks.js";
import { generateResponse } from "./generateResponse.js";

const query = process.argv.slice(2).join(" ") || "Shikamaru Jutsu's";
const mode = process.env.RETRIEVAL_MODE || "hybrid";

const [embedding] = mode === "bm25" ? [] : await createEmbeddings([query]);

const relevantChunks = await retrieveChunks(query, embedding, { mode });
console.table(relevantChunks.map((chunk) => ({
  source: chunk.payload.filePath,
  paragraph: chunk.payload.paragraphIndex,
  score: chunk.score,
  mode,
})));

// console.log("Retrieved chunks:",relevantChunks);

const context=buildContext(relevantChunks);
// console.log("Context:",context);

const response=await generateResponse(query,context);
console.log("Response:",response.output_text);

 
