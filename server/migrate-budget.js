import {createHash} from 'node:crypto';
import {budgetTables,createBudgetPool,initializeBudgetDatabase,BUDGET_LOCK} from './budget-database.js';

// Keep the old service blocked before importing. Retrying after a crash reuses
// the original pause state and the destination receipt instead of double charging.
export async function migrateBudget({sourcePool, targetPool, sourceSchema='public', targetSchema=process.env.BUDGET_DB_SCHEMA||'atlas_private', id='render-to-supabase-v1'}={}) {
  const source=budgetTables(sourceSchema), target=budgetTables(targetSchema);
  const s=await sourcePool.connect().catch(e=>{e.budgetStage='source-connect';throw e;});
  let snapshot;
  try {
    await s.query('BEGIN');
    await s.query(`SELECT pg_advisory_xact_lock(${BUDGET_LOCK})`);
    // Do not create missing source tables: a wrong source must fail closed.
    const original=await s.query(`SELECT value FROM ${source.controls} WHERE key=$1`, [`migration:${id}:was_paused`]);
    const prior=await s.query(`SELECT value FROM ${source.controls} WHERE key='paused'`);
    const paused=original.rows[0]?.value ?? prior.rows[0]?.value ?? false;
    await s.query(`INSERT INTO ${source.controls} VALUES ($1,$2) ON CONFLICT(key) DO NOTHING`, [`migration:${id}:was_paused`, paused]);
    await s.query(`INSERT INTO ${source.controls} VALUES ('paused',true) ON CONFLICT(key) DO UPDATE SET value=true`);
    const charges=await s.query(`SELECT day,model,SUM(amount)::text amount FROM ${source.charges} GROUP BY day,model ORDER BY day,model`);
    const controls=await s.query(`SELECT key,value FROM ${source.controls} ORDER BY key`);
    snapshot={charges:charges.rows,controls:controls.rows.filter(r=>!r.key.startsWith('migration:')).map(r=>r.key==='paused'?{...r,value:paused}:r)};
    if(!snapshot.controls.some(r=>r.key==='paused'))snapshot.controls.push({key:'paused',value:paused});
    await s.query('COMMIT');
  } catch(e) {e.budgetStage='source-snapshot';await s.query('ROLLBACK').catch(()=>{});throw e;} finally {s.release();}

  const fingerprint=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  const t=await targetPool.connect().catch(e=>{e.budgetStage='target-connect';throw e;});
  try {
    await t.query('BEGIN');
    await t.query(`SELECT pg_advisory_xact_lock(${BUDGET_LOCK})`);
    await initializeBudgetDatabase(t,target);
    const receipt=await t.query(`SELECT fingerprint FROM ${target.migrations} WHERE id=$1`,[id]);
    if(receipt.rows.length) {
      if(receipt.rows[0].fingerprint!==fingerprint)throw new Error('Budget migration source changed; manual reconciliation required');
      await t.query('COMMIT');return {alreadyImported:true};
    }
    const occupied=await t.query(`SELECT EXISTS(SELECT 1 FROM ${target.charges}) OR EXISTS(SELECT 1 FROM ${target.controls}) OR EXISTS(SELECT 1 FROM ${target.migrations}) occupied`);
    if(occupied.rows[0].occupied)throw new Error('Budget migration target is not empty; refusing to overwrite or reset usage');
    for(const row of snapshot.charges)await t.query(`INSERT INTO ${target.charges} VALUES ($1,$2,$3)`,[row.day,row.model,row.amount]);
    for(const row of snapshot.controls)await t.query(`INSERT INTO ${target.controls} VALUES ($1,$2)`,[row.key,row.value]);
    const verify=await t.query(`SELECT day,model,SUM(amount)::text amount FROM ${target.charges} GROUP BY day,model ORDER BY day,model`);
    if(JSON.stringify(verify.rows)!==JSON.stringify(snapshot.charges))throw new Error('Budget migration verification failed');
    await t.query(`INSERT INTO ${target.migrations} VALUES ($1,$2)`,[id,fingerprint]);
    await t.query('COMMIT');
    return {alreadyImported:false,groups:snapshot.charges.length};
  } catch(e) {e.budgetStage='target-import';await t.query('ROLLBACK').catch(()=>{});throw e;} finally {t.release();}
}

export async function migrateBudgetFromEnvironment() {
  const sourceUrl=process.env.BUDGET_MIGRATION_SOURCE_URL;
  if(!sourceUrl)return;
  const targetUrl=process.env.DATABASE_URL;
  if(!targetUrl||sourceUrl===targetUrl)throw new Error('Budget migration requires distinct source and target databases');
  const sourcePool=createBudgetPool(sourceUrl,''),targetPool=createBudgetPool(targetUrl);
  try {console.log('Budget migration:',await migrateBudget({sourcePool,targetPool}));}
  finally {await Promise.allSettled([sourcePool.end(),targetPool.end()]);}
}
