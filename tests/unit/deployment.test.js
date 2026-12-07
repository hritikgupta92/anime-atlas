import {it,expect,vi,afterEach} from 'vitest';
import request from 'supertest';
import {createApp} from '../../server/app.js';
import {createBudgetStore} from '../../server/budget-store.js';
import {createPostgresBudget} from '../../server/postgres-budget.js';
afterEach(()=>vi.unstubAllEnvs());
it('allows only the configured browser origin in production',async()=>{
 vi.stubEnv('NODE_ENV','production');vi.stubEnv('ALLOWED_ORIGINS','https://anime-atlas-ritik.vercel.app');
 const app=createApp({service:{}});
 const allowed=await request(app).options('/api/chat').set('Origin','https://anime-atlas-ritik.vercel.app');expect(allowed.status).toBe(204);expect(allowed.headers['access-control-allow-origin']).toBe('https://anime-atlas-ritik.vercel.app');
 const denied=await request(app).get('/api/evaluations').set('Origin','https://untrusted.example');expect(denied.status).toBe(403);expect(denied.headers['access-control-allow-origin']).toBeUndefined();
});
it('refuses ephemeral SQLite on Render without a shared database',()=>{vi.stubEnv('RENDER','true');vi.stubEnv('DATABASE_URL','');expect(()=>createBudgetStore()).toThrow('requires DATABASE_URL');});
it('permits browser preflight for evaluations with cache-bypass headers',async()=>{
 vi.stubEnv('NODE_ENV','production');vi.stubEnv('ALLOWED_ORIGINS','https://anime-atlas-ritik.vercel.app');
 const app=createApp({service:{}});
 const response=await request(app).options('/api/evaluations')
  .set('Origin','https://anime-atlas-ritik.vercel.app')
  .set('Access-Control-Request-Method','GET')
  .set('Access-Control-Request-Headers','cache-control,pragma,priority');
 expect(response.status).toBe(204);
 expect(response.headers['access-control-allow-origin']).toBe('https://anime-atlas-ritik.vercel.app');
 const allowed=response.headers['access-control-allow-headers'].toLowerCase().split(',').map(s=>s.trim());
 for(const header of ['cache-control','pragma','priority'])expect(allowed).toContain(header);
 const report=await request(app).get('/api/evaluations')
  .set('Origin','https://anime-atlas-ritik.vercel.app').set('Cache-Control','no-cache').set('Pragma','no-cache');
 expect(report.status).toBe(200);expect(report.headers['access-control-allow-origin']).toBe('https://anime-atlas-ritik.vercel.app');
});
it('fails closed when PostgreSQL cannot initialize',async()=>{
 const pool={connect:vi.fn().mockRejectedValue(new Error('Database unavailable')),end:vi.fn()};const budget=createPostgresBudget({pool});
 await expect(budget.charge({model:'gpt-5-nano',input:'hello',max_output_tokens:100})).rejects.toThrow('Database unavailable');expect(pool.connect).toHaveBeenCalledOnce();
});
it('rolls back an exhausted reservation before releasing its transaction connection',async()=>{
 const query=vi.fn(async sql=>{
 if(sql.startsWith('SELECT COALESCE'))return {rows:[{total:'8000000',daily:'0',strong:'0'}]};
 if(sql.startsWith('SELECT value'))return {rows:[]};return {rows:[]};
 });const c={query,release:vi.fn()},pool={query:vi.fn().mockResolvedValue({}),connect:vi.fn().mockResolvedValue(c),end:vi.fn()};
 const budget=createPostgresBudget({pool});await expect(budget.charge({model:'gpt-5-nano',input:'hello',max_output_tokens:100})).rejects.toMatchObject({code:'total_exhausted'});
 expect(query.mock.calls.some(([sql])=>sql.includes('pg_advisory_xact_lock'))).toBe(true);expect(query.mock.calls.some(([sql])=>sql.startsWith('INSERT'))).toBe(false);expect(query).toHaveBeenLastCalledWith('ROLLBACK');expect(c.release).toHaveBeenCalled();
});
