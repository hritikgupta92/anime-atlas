export const ECONOMY_MODEL='gpt-5-nano';
export const STRONG_MODEL='gpt-5-mini';
export function chooseRoute(question,points){
 const named=points.filter(p=>question.toLowerCase().includes(String(p.payload.title).toLowerCase()));
 if(/\b(compare|comparison|differences?|similarities|versus|vs)\b/i.test(question)&&new Set(named.map(p=>p.id)).size>=2)
   return {tier:'advanced',model:STRONG_MODEL,reason:'Comparison with multiple explicitly named retrieved records'};
 return {tier:'economy',model:ECONOMY_MODEL,reason:'Catalog question using retrieved context'};
}
export function metadataAnswer(question,records){
 // Narrow exact syntax avoids interpreting arbitrary prose as a database lookup.
 const match=question.match(/^(?:how many episodes (?:does|did) (.+?) have|what year did (.+?) (?:start|begin))\??$/i);
 if(!match)return null;
 const title=(match[1]||match[2]).replace(/^the /i,'').replace(/^original /i,'').replace(/ (?:TV )?series$/i,'').trim().toLowerCase();
 const candidates=records.filter(p=>[p.payload.title,p.payload.englishTitle].some(t=>typeof t==='string'&&t.toLowerCase()===title));
 if(candidates.length!==1)return null;
 const p=candidates[0],field=match[1]?'episodes':'year',value=p.payload[field];
 if(!Number.isInteger(value)||value<=0)return null;
 return {point:p,text:`The catalog lists ${p.payload.title} ${field==='episodes'?`with ${value} episodes`:`as starting in ${value}`} [${p.id}].`};
}
