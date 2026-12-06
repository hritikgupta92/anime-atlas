import { readFile } from "node:fs/promises";

export async function loadDocuments(filePath) {
  const data = await readFile(filePath, "utf-8");
//   console.log(data);
  return data;
}
