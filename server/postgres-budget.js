import pg from 'pg';
import {BudgetError,upperCost} from './budget.js';
export function createPostgresBudget({connectionString=process.env.DATABASE_URL,pool=new pg.Pool({connectionString,max:4,connectionTimeoutMillis:5000,query_timeout:8000}),now=()=>new Date()}={}) {
 const limit=(name,fallback)=>{const n=Number(process.env[name]??fallback);if(!Number.isFinite(n)||n<0)throw new Error(`Invalid ${name}`);return Math.floor(n*1e6);};
 const limits={daily:limit('DAILY_BUDGET_USD',.5),total:limit('TOTAL_BUDGET_USD',8),strong:limit('STRONG_BUDGET_USD',1)};
 let ready;
 async function transaction(action){
  ready??=pool.query('CREATE TABLE IF NOT EXISTS atlas_budget_charges (day TEXT NOT NULL, model TEXT NOT NULL, amount BIGINT NOT NULL CHECK(amount>0)); CREATE TABLE IF NOT EXISTS atlas_budget_controls (key TEXT PRIMARY KEY,value BOOLEAN NOT NULL);').catch(e=>{ready=undefined;throw e;});
  await ready;const c=await pool.connect();
  try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(674924120)');const value=await action(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 }
 async function state(c){const day=now().toISOString().slice(0,10);const r=await c.query("SELECT COALESCE(SUM(amount),0) total, COALESCE(SUM(CASE WHEN day=$1 THEN amount ELSE 0 END),0) daily, COALESCE(SUM(CASE WHEN model='gpt-5-mini' THEN amount ELSE 0 END),0) strong FROM atlas_budget_charges",[day]);const p=await c.query("SELECT value FROM atlas_budget_controls WHERE key='paused'");return {day,used:Object.fromEntries(Object.entries(r.rows[0]).map(([k,v])=>[k,Number(v)])),paused:process.env.PAID_REQUESTS_ENABLED==='false'||p.rows[0]?.value===true};}
 return {
  async charge(request){return transaction(async c=>{const {day,used,paused}=await state(c);if(paused)throw new BudgetError('Live AI is paused. Saved evaluations remain available.','paused');const amount=upperCost(request);
   if(used.total+amount>limits.total)throw new BudgetError('The portfolio demo’s total AI allowance is exhausted. Saved evaluations remain available.','total_exhausted');
   if(used.daily+amount>limits.daily)throw new BudgetError('Today’s live AI allowance is exhausted. It resets at 00:00 UTC; saved evaluations remain available.','daily_exhausted');
   if(request.model==='gpt-5-mini'&&used.strong+amount>limits.strong)throw new BudgetError('The advanced-model allowance is exhausted.','strong_exhausted');
   await c.query('INSERT INTO atlas_budget_charges VALUES ($1,$2,$3)',[day,request.model,amount]);return amount;
  });},
  async setPaused(value){if(typeof value!=='boolean')throw new Error('Pause state must be boolean');return transaction(c=>c.query("INSERT INTO atlas_budget_controls VALUES ('paused',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[value]));},
  async status(){return transaction(async c=>{const {day,used,paused}=await state(c);return {currency:'USD',accounting:'Conservative reservations, not actual billed usage',day,paused,limits:Object.fromEntries(Object.entries(limits).map(([k,v])=>[k,v/1e6])),reserved:Object.fromEntries(Object.entries(used).map(([k,v])=>[k,v/1e6]))};});},
  close:()=>pool.end(),
 };
}
