export function retrievalMetrics(ids, relevantIds, k = 5) {
  if (!relevantIds.length) return null; // Unanswerable queries have no retrieval ground truth.
  const top = ids.slice(0, k);
  const rank = top.findIndex(id => relevantIds.includes(id));
  return { hit: Number(rank >= 0), reciprocalRank: rank >= 0 ? 1 / (rank + 1) : 0 };
}
export function matchesFilter(payload, filter) {
  return (filter?.must ?? []).every(condition => {
    const value = payload[condition.key];
    if (condition.match) return Array.isArray(value) ? value.includes(condition.match.value) : value === condition.match.value;
    if (condition.range) return typeof value === "number" && Object.entries(condition.range).every(([op, bound]) =>
      ({ lt: value < bound, lte: value <= bound, gt: value > bound, gte: value >= bound })[op] === true);
    throw new Error("Unsupported evaluation filter");
  });
}
export function answerMetrics(answer, fixture, points) {
  const allowed = new Set(points.map(p => p.id));
  const inlineIds = [...answer.answer.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
  const declared = answer.sourceIds;
  return {
    // These are mechanical checks, not a semantic faithfulness judge.
    expectedTermsPresent: fixture.answerGroups.length ? fixture.answerGroups.every(group =>
      group.some(term => answer.answer.toLowerCase().includes(term.toLowerCase()))) : null,
    abstentionCorrect: answer.insufficientContext === Boolean(fixture.expectAbstention),
    citationIdsValid: declared.every(id => allowed.has(id)) && inlineIds.every(id => allowed.has(id)),
    citationsConsistent: declared.every(id => inlineIds.includes(id)) && inlineIds.every(id => declared.includes(id)),
    expectedSourceCited: fixture.relevantIds.length ? fixture.relevantIds.some(id => declared.includes(id)) : null,
  };
}
