import {it,expect,vi,afterEach} from 'vitest';
import {budgetTables,createBudgetPool} from '../../server/budget-database.js';
import {migrateBudget} from '../../server/migrate-budget.js';
import {createPostgresBudget} from '../../server/postgres-budget.js';

afterEach(()=>vi.unstubAllEnvs());
const charges=[{day:'2026-12-06',model:'gpt-5-nano',amount:'12500'}];
function fixture({occupied=false,verify=charges,receipt=[],originalPause=[],paused=false}={}) {
 const sourceQuery=vi.fn(async(sql)=>{
  if(sql.includes('SUM(amount)::text'))return {rows:charges};
  if(sql.includes('WHERE key=$1'))return {rows:originalPause};
  if(sql.includes("WHERE key='paused'"))return {rows:[{value:paused}]};
  if(sql.startsWith('SELECT key,value'))return {rows:[{key:'paused',value:true}]};
  return {rows:[]};
 });
 const targetQuery=vi.fn(async(sql)=>{
  if(sql.startsWith('SELECT fingerprint'))return {rows:receipt};
  if(sql.startsWith('SELECT EXISTS'))return {rows:[{occupied}]};
  if(sql.includes('SUM(amount)::text'))return {rows:verify};
  return {rows:[]};
 });
 const source={query:sourceQuery,release:vi.fn()},target={query:targetQuery,release:vi.fn()};
 return {source,target,options:{sourcePool:{connect:async()=>source},targetPool:{connect:async()=>target}}};
}
it('copies reservations under a lock, preserves original pause and verifies before commit',async()=>{
 const {source,target,options}=fixture({paused:true});
 await expect(migrateBudget(options)).resolves.toEqual({alreadyImported:false,groups:1});
 expect(source.query).toHaveBeenCalledWith(expect.stringContaining("SET value=true"));
 expect(source.query).toHaveBeenLastCalledWith('COMMIT');
 expect(target.query).toHaveBeenCalledWith(expect.stringContaining('atlas_budget_charges" VALUES'),['2026-12-06','gpt-5-nano','12500']);
 expect(target.query).toHaveBeenCalledWith(expect.stringContaining('atlas_budget_controls" VALUES'),['paused',true]);
 expect(target.query).toHaveBeenLastCalledWith('COMMIT');
 expect(source.release).toHaveBeenCalledOnce();expect(target.release).toHaveBeenCalledOnce();
});
it('retries an imported snapshot without inserting a second copy',async()=>{
 const first=fixture();await migrateBudget(first.options);
 const fingerprint=first.target.query.mock.calls.find(([sql])=>sql.includes('atlas_budget_migrations" VALUES'))[1][1];
 const retry=fixture({receipt:[{fingerprint}],originalPause:[{value:false}]});
 await expect(migrateBudget(retry.options)).resolves.toEqual({alreadyImported:true});
 expect(retry.target.query.mock.calls.some(([sql])=>sql.startsWith('INSERT'))).toBe(false);
});
it('refuses to overwrite a nonempty ledger and leaves the source paused',async()=>{
 const {source,target,options}=fixture({occupied:true});
 await expect(migrateBudget(options)).rejects.toThrow('not empty');
 expect(source.query).toHaveBeenLastCalledWith('COMMIT');expect(target.query).toHaveBeenLastCalledWith('ROLLBACK');
 expect(target.query.mock.calls.some(([sql])=>sql.startsWith('INSERT'))).toBe(false);
});
it('rolls back an import when reservation totals fail verification',async()=>{
 const {target,options}=fixture({verify:[]});await expect(migrateBudget(options)).rejects.toThrow('verification failed');
 expect(target.query).toHaveBeenLastCalledWith('ROLLBACK');
 expect(target.query.mock.calls.some(([sql])=>sql.includes('atlas_budget_migrations" VALUES'))).toBe(false);
});
it('rejects changed source snapshots on a subsequent import',async()=>{
 const {target,options}=fixture({receipt:[{fingerprint:'different'}]});await expect(migrateBudget(options)).rejects.toThrow('source changed');expect(target.query).toHaveBeenLastCalledWith('ROLLBACK');
});
it('rejects unsafe schema identifiers before using a database connection',()=>{
 expect(()=>budgetTables('public; DROP SCHEMA public')).toThrow('Invalid');
 const pool={connect:vi.fn()};expect(()=>createPostgresBudget({pool,schema:'bad"schema'})).toThrow('Invalid');expect(pool.connect).not.toHaveBeenCalled();
});
it('always verifies TLS for Supabase even if a copied URL disables it',async()=>{
 const pool=createBudgetPool('postgresql://postgres.project:fake@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=no-verify');
 expect(pool.options.ssl).toEqual({rejectUnauthorized:true});expect(pool.options.connectionString).not.toContain('sslmode');await pool.end();
});
