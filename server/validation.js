export class InputError extends Error {}
export class CitationError extends Error {}
export const modes = ['dense', 'bm25', 'hybrid'];
export const franchises = ['One Piece', 'Bleach', 'Dragon Ball', 'Naruto'];
export function validateRequest(body) {
  if (!body || typeof body.question !== 'string' || !body.question.trim() || body.question.length > 1000)
    throw new InputError('Enter a question between 1 and 1,000 characters.');
  const mode = body.mode ?? 'dense';
  if (!modes.includes(mode)) throw new InputError('Choose dense, bm25, or hybrid search.');
  const history = body.history ?? [];
  if (!Array.isArray(history) || history.length > 6 || history.some(q => typeof q !== 'string' || !q.trim() || q.length > 1000))
    throw new InputError('Conversation history must contain at most six questions.');
  if (body.franchise && !franchises.includes(body.franchise)) throw new InputError('Choose a supported franchise.');
  return {question: body.question.trim(), mode, history, franchise: body.franchise || ''};
}
export function citationSources(answer, points) {
  const ids = [...answer.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1]));
  const allowed = new Set(points.map(p => Number(p.id)));
  if (ids.some(id => !allowed.has(id))) throw new CitationError('Invalid citation');
  return points.filter(p => ids.includes(Number(p.id))).map(publicPoint);
}
export function publicPoint(point) {
  const p = point.payload || {};
  const url = typeof p.sourceUrl === 'string' && /^https:\/\/myanimelist\.net\/anime\//.test(p.sourceUrl) ? p.sourceUrl : undefined;
  return {id: point.id, title: p.title || 'Untitled record', url, text: (p.text || '').slice(0, 1200), score: point.score};
}
