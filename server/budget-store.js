import {createBudget} from './budget.js';
import {createPostgresBudget} from './postgres-budget.js';
export function createBudgetStore(){
 if(process.env.DATABASE_URL)return createPostgresBudget();
 if(process.env.RENDER)throw new Error('Render requires DATABASE_URL for durable budget enforcement');
 return createBudget();
}
