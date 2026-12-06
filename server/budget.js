import 'dotenv/config';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
// Standard USD / million tokens. No cache discount is assumed.
export const rates = {'gpt-5-nano':[0.05,0.40], 'gpt-5-mini':[0.25,2.00], 'text-embedding-3-small':[0.02,0]};
export class BudgetError extends Error {
  constructor(message, code = 'budget_unavailable') { super(message); this.name = 'BudgetError'; this.code = code; }
}
export function upperCost(request) {
  const price=rates[request.model]; if(!price) throw new BudgetError('Model has no approved budget rate.');
  // UTF-8 bytes deliberately overestimate text tokens; reserve extra framing overhead.
  const input=Buffer.byteLength(JSON.stringify(request),'utf8')+2048;
  return Math.ceil((input*price[0]+(request.max_output_tokens||0)*price[1])*1.25); // microdollars
}
function dollars(name,fallback){const value=Number(process.env[name]??fallback);if(!Number.isFinite(value)||value<0)throw new Error(`Invalid ${name}`);return Math.floor(value*1e6);}
export function createBudget({path=process.env.BUDGET_DB_PATH||'data/runtime/budget.sqlite',daily=dollars('DAILY_BUDGET_USD',.5),total=dollars('TOTAL_BUDGET_USD',8),strong=dollars('STRONG_BUDGET_USD',1),now=()=>new Date()}={}) {
  if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});
  for (const limit of [daily,total,strong]) if(!Number.isSafeInteger(limit)||limit<0)throw new Error('Budget limits must be nonnegative integer microdollars');
  const db=new DatabaseSync(path);db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS charges (day TEXT NOT NULL, model TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0)); CREATE TABLE IF NOT EXISTS controls (key TEXT PRIMARY KEY, value INTEGER NOT NULL);');
  function paused(){return process.env.PAID_REQUESTS_ENABLED==='false'||db.prepare("SELECT value FROM controls WHERE key='paused'").get()?.value===1;}
  function sums(day){return db.prepare('SELECT COALESCE(SUM(amount),0) total, COALESCE(SUM(CASE WHEN day=? THEN amount ELSE 0 END),0) daily, COALESCE(SUM(CASE WHEN model=? THEN amount ELSE 0 END),0) strong FROM charges').get(day,'gpt-5-mini');}

  function charge(request){
    if(paused())throw new BudgetError('Live AI is paused. Saved evaluations remain available.', 'paused');
    const amount=upperCost(request),day=now().toISOString().slice(0,10);
    db.exec('BEGIN IMMEDIATE');
    try {
      if(paused())throw new BudgetError('Live AI is paused. Saved evaluations remain available.', 'paused');
      const used=sums(day);
      if(used.total+amount>total)throw new BudgetError('The portfolio demo’s total AI allowance is exhausted. Saved evaluations remain available.', 'total_exhausted');
      if(used.daily+amount>daily)throw new BudgetError('Today’s live AI allowance is exhausted. It resets at 00:00 UTC; saved evaluations remain available.', 'daily_exhausted');
      if(request.model==='gpt-5-mini'&&used.strong+amount>strong)throw new BudgetError('The advanced-model allowance is exhausted.', 'strong_exhausted');
      db.prepare('INSERT INTO charges VALUES (?,?,?)').run(day,request.model,amount);db.exec('COMMIT');
      return amount;
    } catch(e){db.exec('ROLLBACK');throw e;}
  }
  return {
    charge,
    setPaused(value){if(typeof value!=='boolean')throw new Error('Pause state must be boolean');db.prepare("INSERT INTO controls VALUES ('paused',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(Number(value));},
    status(){
      const day=now().toISOString().slice(0,10),used=sums(day);
      const limits={daily:daily/1e6,total:total/1e6,strong:strong/1e6};
      const reserved=Object.fromEntries(Object.entries(used).map(([k,v])=>[k,v/1e6]));
      return {currency:'USD',accounting:'Conservative reservations, not actual billed usage',day,paused:paused(),limits,reserved,
        remaining:Object.fromEntries(Object.keys(limits).map(k=>[k,Math.max(0,limits[k]-reserved[k])]))};
    },
    close:()=>db.close(),
  };
}
