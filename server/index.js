import 'dotenv/config';
import { createApp } from './app.js';
import {migrateBudgetFromEnvironment} from './migrate-budget.js';
// Never start accepting paid traffic if the configured migration fails.
try {await migrateBudgetFromEnvironment();}
catch {console.error('Budget migration failed. API startup blocked; check database configuration.');process.exit(1);}
const port = Number(process.env.PORT || 3001);
createApp().listen(port, '0.0.0.0', () => console.log(`Anime Atlas API: http://localhost:${port}`));
