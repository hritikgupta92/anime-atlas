export const modes = ['dense', 'bm25', 'hybrid'];
export const labels = {dense: 'Dense', bm25: 'BM25', hybrid: 'Hybrid'};
export const franchises = ['One Piece', 'Bleach', 'Dragon Ball', 'Naruto'];
export function franchiseHits(report, franchise, mode) {
  const rows = report.rows.filter(r => r.franchise === franchise && r.mode === mode && typeof r.metrics?.hit === 'number');
  return {hits: rows.reduce((sum, r) => sum + r.metrics.hit, 0), total: rows.length};
}
export function answerCheck(report, key) {
  const rows = report.rows.filter(r => typeof r.answerMetrics?.[key] === 'boolean');
  return {hits: rows.filter(r => r.answerMetrics[key]).length, total: rows.length};
}
