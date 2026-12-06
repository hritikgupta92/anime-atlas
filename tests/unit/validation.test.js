import {describe,it,expect} from 'vitest';
import {validateRequest,citationSources} from '../../server/validation.js';
const points=[{id:21,payload:{title:'One Piece',sourceUrl:'https://myanimelist.net/anime/21/One_Piece',text:'Pirates'}}];
describe('request validation',()=>{
 it('defaults to dense and trims questions',()=>expect(validateRequest({question:' Naruto? '})).toEqual({question:'Naruto?',mode:'dense',history:[],franchise:''}));
 it.each([{}, {question:' '},{question:'a'.repeat(1001)},{question:'q',mode:'sql'},{question:'q',history:Array(7).fill('q')},{question:'q',history:[{}]},{question:'q',franchise:'bogus'}])('rejects malformed or unbounded input %j',input=>expect(()=>validateRequest(input)).toThrow());
 it('keeps bounded follow-up context and filter',()=>expect(validateRequest({question:'How many episodes?',history:['Original Naruto?'],franchise:'Naruto'}).history).toEqual(['Original Naruto?']));
});
describe('citations',()=>{
 it('selects only cited retrieved sources and deduplicates',()=>expect(citationSources('Pirates [21]. Luffy [21].',points)).toHaveLength(1));
 it('rejects hallucinated source IDs',()=>expect(()=>citationSources('Fact [999].',points)).toThrow('Invalid citation'));
 it('returns no sources for an abstention',()=>expect(citationSources('The catalog does not say.',points)).toEqual([]));
});
