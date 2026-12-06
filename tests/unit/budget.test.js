import {it,expect,afterEach} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBudget,upperCost} from '../../server/budget.js';
const req={model:'gpt-5-nano',input:'Hi',max_output_tokens:100};
let cleanup=[];afterEach(()=>{cleanup.forEach(f=>f());cleanup=[];delete process.env.PAID_REQUESTS_ENABLED;});
it('persists reservations across connections and blocks overspending',()=>{const dir=mkdtempSync(join(tmpdir(),'anime-budget-'));const path=join(dir,'ledger.sqlite');const cost=upperCost(req);const a=createBudget({path,total:cost,daily:cost});a.charge(req);a.close();const b=createBudget({path,total:cost,daily:cost});expect(()=>b.charge(req)).toThrow('exhausted');b.close();rmSync(dir,{recursive:true});});
it('resets daily allowance at UTC midnight but retains total usage',()=>{let date=new Date('2026-12-06T12:00:00Z');const cost=upperCost(req);const b=createBudget({path:':memory:',daily:cost,total:cost*2,now:()=>date});cleanup.push(()=>b.close());b.charge(req);expect(()=>b.charge(req)).toThrow();date=new Date('2026-12-07T00:00:00Z');b.charge(req);date=new Date('2026-12-08');expect(()=>b.charge(req)).toThrow();});
it('caps the stronger tier independently and rejects unknown model pricing',()=>{const b=createBudget({path:':memory:',strong:0});cleanup.push(()=>b.close());expect(()=>b.charge({...req,model:'gpt-5-mini'})).toThrow('advanced-model');expect(()=>b.charge({...req,model:'unknown'})).toThrow('approved');expect(()=>b.charge(req)).not.toThrow();});
it('kill switch blocks all new paid reservations',()=>{const b=createBudget({path:':memory:'});cleanup.push(()=>b.close());process.env.PAID_REQUESTS_ENABLED='false';expect(()=>b.charge(req)).toThrow('paused');});
it('distinguishes daily and cumulative exhaustion without suggesting a false daily reset',()=>{
 const cost=upperCost(req);const daily=createBudget({path:':memory:',daily:0});const total=createBudget({path:':memory:',total:0});cleanup.push(()=>daily.close(),()=>total.close());
 expect(()=>daily.charge(req)).toThrow(expect.objectContaining({code:'daily_exhausted'}));expect(()=>total.charge(req)).toThrow(expect.objectContaining({code:'total_exhausted'}));
});
it('owner pause is durable and visible to another connection without restarting',()=>{
 const dir=mkdtempSync(join(tmpdir(),'anime-pause-')),path=join(dir,'ledger.sqlite');const a=createBudget({path}),b=createBudget({path});
 try{a.setPaused(true);expect(()=>b.charge(req)).toThrow('paused');expect(b.status().paused).toBe(true);a.close();const reopened=createBudget({path});expect(reopened.status().paused).toBe(true);reopened.setPaused(false);expect(()=>b.charge(req)).not.toThrow();reopened.close();}finally{b.close();rmSync(dir,{recursive:true});}
});
it('reports actual remaining reservation allowances for each scope',()=>{
 const cost=upperCost(req),b=createBudget({path:':memory:',daily:cost*2,total:cost*3,strong:0});cleanup.push(()=>b.close());b.charge(req);expect(b.status().remaining.daily).toBeCloseTo(cost/1e6);expect(b.status().remaining.total).toBeCloseTo(cost*2/1e6);
});
