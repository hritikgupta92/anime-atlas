import 'dotenv/config';
import { createApp } from './app.js';
import {migrateBudgetFromEnvironment} from './migrate-budget.js';
// Never start accepting paid traffic if the configured migration fails.
try {await migrateBudgetFromEnvironment();}
catch (error) {
 const code=/^[A-Z0-9_]{1,60}$/.test(error.code||'')?error.code:'UNCLASSIFIED';
 console.error(`Budget migration failed (${error.budgetStage||'configuration'} / ${code}). API startup blocked.`);
 process.exit(1);
}
const port = Number(process.env.PORT || 3001);
createApp().listen(port, '0.0.0.0', () => console.log(`Anime Atlas API: http://localhost:${port}`));
