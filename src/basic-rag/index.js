import { loadDocuments } from "./loadDocuments.js";
import { chunkDocument } from "./chunkDocument.js";
import { createEmbeddings } from "./createEmbeddings.js";
import { storageEmbeddings } from "./storeEmbeddings.js";

const filePath = "src/docs/shikamaru.txt";

const data = await loadDocuments(filePath);
const chunks = chunkDocument(data);
const embeddings = await createEmbeddings(chunks);
// console.log(embeddings)

await storageEmbeddings(filePath,chunks,embeddings);

//till here indexing pipeline is done

