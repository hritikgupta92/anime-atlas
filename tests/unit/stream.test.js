import {it,expect,vi,afterEach} from 'vitest';
import {streamChat} from '../../web/src/api.js';
afterEach(()=>vi.unstubAllGlobals());
function mockChunks(chunks){vi.stubGlobal('fetch',vi.fn(async()=>new Response(new ReadableStream({start(c){for(const x of chunks)c.enqueue(new TextEncoder().encode(x));c.close();}}))));}
it('parses events split across network chunks',async()=>{mockChunks(['{"type":"del','ta","text":"hello"}\n{"type":"done","sources":[]}\n']);const events=[];await streamChat({},e=>events.push(e));expect(events.map(e=>e.type)).toEqual(['delta','done']);});
it('rejects truncated streams instead of treating partial text as complete',async()=>{mockChunks(['{"type":"delta","text":"partial"}\n']);await expect(streamChat({},()=>{})).rejects.toThrow('before the answer finished');});
it('surfaces API rate-limit errors',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({error:'Wait a minute'}),{status:429})));await expect(streamChat({},()=>{})).rejects.toThrow('Wait a minute');});
