export function buildContext(chunks) {
  return chunks
    .map((chunk) => {
      const { text, filePath, paragraphIndex } = chunk.payload;
      return `File ${filePath} - Paragraph ${paragraphIndex} - '${text}'`;
    })
    .join("\n\n");
}
