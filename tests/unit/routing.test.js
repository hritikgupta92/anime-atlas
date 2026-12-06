import {it,expect} from 'vitest';
import {chooseRoute,metadataAnswer} from '../../server/routing.js';
const points=[{id:20,payload:{title:'Naruto',episodes:220}},{id:269,payload:{title:'Bleach',episodes:366}}];
it('uses mini only for explicitly supported multi-record comparisons',()=>{expect(chooseRoute('Compare Naruto and Bleach',points).model).toBe('gpt-5-mini');expect(chooseRoute('Compare Naruto and unknown anime',points).model).toBe('gpt-5-nano');expect(chooseRoute('Tell me a complex detailed Naruto story',points).tier).toBe('economy');});
it('does not turn multi-part questions or ambiguous titles into a metadata answer',()=>{expect(metadataAnswer('How many episodes does Naruto have and why?',points)).toBe(null);expect(metadataAnswer('How many episodes does Naruto have?',[...points,points[0]])).toBe(null);});
