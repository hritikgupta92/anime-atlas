import {createBudgetStore} from '../server/budget-store.js';
const action=process.argv[2]||'status';
if(!['status','pause','resume'].includes(action))throw new Error('Use status, pause, or resume');
const budget=createBudgetStore();
try {
  if(action!=='status')await budget.setPaused(action==='pause');
  console.log(JSON.stringify(await budget.status(),null,2));
}finally{await budget.close();}
