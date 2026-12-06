import {it,expect,vi} from 'vitest';
import {createRagService} from '../../server/rag.js';
const point={id:21,payload:{title:'One Piece',text:'Luffy wants to be Pirate King.',sourceUrl:'https://myanimelist.net/anime/21/One_Piece'}};
function fixture(){const create=vi.fn(async options=>{if(!options.stream)return {status:'completed',output_text:'What does Luffy want in One Piece?'};return (async function*(){yield {type:'response.output_text.delta',delta:'He wants to be Pirate King [21].'};yield {type:'response.completed'};})();});const openai={responses:{create},embeddings:{create:vi.fn(async()=>({data:[{embedding:[.1,.2]}]}))}};const retrieve=vi.fn(async()=>[point]);return {openai,retrieve,service:createRagService({openai,retrieve,budget:{charge:vi.fn()},catalog:[]})};}
it('rewrites follow-ups before embedding and retrieving',async()=>{const f=fixture(),events=[];for await(const e of f.service.chat({question:'What is his goal?',history:['Tell me about Luffy in One Piece'],mode:'dense',franchise:'One Piece'},new AbortController().signal))events.push(e);expect(f.openai.embeddings.create.mock.calls[0][0].input).toBe('What does Luffy want in One Piece?');expect(f.retrieve.mock.calls[0][2].filter.must[0].match.value).toBe('One Piece');expect(events.at(-1).sources[0].id).toBe(21);});
it('does not request embeddings in BM25 mode',async()=>{const f=fixture();for await(const e of f.service.chat({question:'Luffy?',history:[],mode:'bm25'},new AbortController().signal)){}expect(f.openai.embeddings.create).not.toHaveBeenCalled();});
it('skips generation when retrieval has no matches',async()=>{const f=fixture();f.retrieve.mockResolvedValue([]);const events=[];for await(const e of f.service.chat({question:'q',history:[],mode:'bm25'},new AbortController().signal))events.push(e);expect(f.openai.responses.create).not.toHaveBeenCalled();expect(events.at(-1)).toMatchObject({type:'done',sources:[]});});
it('shares one embedding across comparison modes',async()=>{const f=fixture();const r=await f.service.compare({question:'q',history:[]},new AbortController().signal);expect(f.openai.embeddings.create).toHaveBeenCalledTimes(1);expect(r.results.map(r=>r.mode)).toEqual(['dense','bm25','hybrid']);});
it('retries a fabricated citation once and replaces the draft only after validation',async()=>{
 const f=fixture();f.openai.responses.create.mockImplementation(async options=>options.stream?(async function*(){yield {type:'response.output_text.delta',delta:'Pirate King [22].'};yield {type:'response.completed'};})():{status:'completed',output_text:'Pirate King [21].'});
 const events=[];for await(const e of f.service.chat({question:'q',history:[],mode:'bm25'},new AbortController().signal))events.push(e);
 expect(f.openai.responses.create).toHaveBeenCalledTimes(2);
 expect(f.openai.responses.create.mock.calls[0][0].instructions).toContain('ONLY allowed citations for this request are: [21]');
 expect(events.find(e=>e.type==='replace').text).toBe('Pirate King [21].');expect(events.at(-1).sources[0].id).toBe(21);
});
it('does not mark a second invalid citation complete or retry indefinitely',async()=>{
 const f=fixture();f.openai.responses.create.mockImplementation(async options=>options.stream?(async function*(){yield {type:'response.output_text.delta',delta:'Pirate King [22].'};yield {type:'response.completed'};})():{status:'completed',output_text:'Pirate King [999].'});
 const events=[];await expect((async()=>{for await(const e of f.service.chat({question:'q',history:[],mode:'bm25'},new AbortController().signal))events.push(e);})()).rejects.toThrow('Invalid citation');
 expect(f.openai.responses.create).toHaveBeenCalledTimes(2);expect(events.some(e=>e.type==='done'||e.type==='replace')).toBe(false);
});
it('blocks a cloud call when budget reservation fails',async()=>{
 const {BudgetError}=await import('../../server/budget.js');const f=fixture();const service=createRagService({openai:f.openai,retrieve:f.retrieve,catalog:[],budget:{charge:()=>{throw new BudgetError('exhausted');}}});
 await expect((async()=>{for await(const e of service.chat({question:'q',history:[],mode:'dense'},new AbortController().signal)){} })()).rejects.toThrow('exhausted');expect(f.openai.embeddings.create).not.toHaveBeenCalled();
});
it('answers exact metadata without embeddings, generation, or budget charges',async()=>{
 const f=fixture(),charge=vi.fn();const service=createRagService({openai:f.openai,retrieve:f.retrieve,catalog:[{id:20,payload:{title:'Naruto',episodes:220}}],budget:{charge}});const events=[];
 for await(const e of service.chat({question:'How many episodes does original Naruto have?',history:[],mode:'dense'},new AbortController().signal))events.push(e);
 expect(events.at(-1).model).toBe(null);expect(events.find(e=>e.type==='delta').text).toContain('220');expect(charge).not.toHaveBeenCalled();expect(f.openai.responses.create).not.toHaveBeenCalled();expect(f.openai.embeddings.create).not.toHaveBeenCalled();
});
it('routes supported comparisons to mini and falls back to nano when its allowance is exhausted',async()=>{
 const {BudgetError}=await import('../../server/budget.js');const f=fixture();f.retrieve.mockResolvedValue([point,{id:269,payload:{title:'Bleach',text:'Soul Reapers'}}]);const charge=vi.fn(req=>{if(req.model==='gpt-5-mini')throw new BudgetError('advanced cap','strong_exhausted');});
 const s=createRagService({openai:f.openai,retrieve:f.retrieve,catalog:[],budget:{charge}}),events=[];
 for await(const e of s.chat({question:'Compare One Piece and Bleach',history:[],mode:'bm25'},new AbortController().signal))events.push(e);
 expect(charge.mock.calls.map(c=>c[0].model)).toEqual(['gpt-5-mini','gpt-5-nano']);expect(events.find(e=>e.type==='route').tier).toBe('economy');
});
it('does not downgrade or call a model when the overall budget is exhausted',async()=>{
 const {BudgetError}=await import('../../server/budget.js');const f=fixture();f.retrieve.mockResolvedValue([point,{id:269,payload:{title:'Bleach',text:'Soul Reapers'}}]);const charge=vi.fn(()=>{throw new BudgetError('total exhausted','total_exhausted');});const s=createRagService({openai:f.openai,retrieve:f.retrieve,catalog:[],budget:{charge}});
 await expect((async()=>{for await(const e of s.chat({question:'Compare One Piece and Bleach',history:[],mode:'bm25'},new AbortController().signal)){} })()).rejects.toThrow('total exhausted');expect(charge).toHaveBeenCalledTimes(1);expect(f.openai.responses.create).not.toHaveBeenCalled();
});
