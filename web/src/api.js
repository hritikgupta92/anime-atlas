const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export async function getJSON(url, options = {}) {
  let response;
  try {response = await fetch(base + url, options);} catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the app server. Check your connection and try again.');
  }
  let result;
  try {result = await response.json();} catch {
    throw new Error('The app server returned an unexpected response. Please try again.');
  }
  if (!response.ok) throw new Error(result.error || 'Request failed. Please try again.');
  return result;
}
export async function streamChat(body, onEvent, signal) {
  const response = await fetch(base + '/api/chat', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal});
  if (!response.ok) {const result = await response.json(); throw new Error(result.error || 'Request failed.');}
  if (!response.body) throw new Error('Streaming is unavailable in this browser.');
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = '', finished = false;
  function consume(line) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === 'error') throw new Error(event.message);
    if (event.type === 'done') finished = true;
    onEvent(event);
  }
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      pending += decoder.decode(value, {stream: true});
      const lines = pending.split('\n'); pending = lines.pop(); lines.forEach(consume);
    }
    pending += decoder.decode(); if (pending.trim()) consume(pending);
    if (!finished) throw new Error('The connection ended before the answer finished. Please retry.');
  } finally {await reader.cancel().catch(() => {}); reader.releaseLock();}
}
