import pg from 'pg';

export const BUDGET_LOCK = 674924120;

export function budgetTables(schema = process.env.BUDGET_DB_SCHEMA || 'public') {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw new Error('Invalid BUDGET_DB_SCHEMA');
  const prefix = `"${schema}".`;
  return {schema, charges: `${prefix}"atlas_budget_charges"`, controls: `${prefix}"atlas_budget_controls"`, migrations: `${prefix}"atlas_budget_migrations"`};
}

export function createBudgetPool(connectionString = process.env.DATABASE_URL, ca = process.env.DATABASE_SSL_CA) {
  const url = new URL(connectionString);
  const supabase = url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co');
  let ssl;
  if (supabase || ca) {
    // URL SSL parameters override pg's ssl object. Remove them so verification
    // cannot accidentally be disabled by a copied connection string.
    for (const key of ['sslmode','ssl','sslrootcert','sslcert','sslkey','uselibpqcompat']) url.searchParams.delete(key);
    ssl = {rejectUnauthorized: true, ...(ca ? {ca: ca.replace(/\\n/g, '\n')} : {})};
  }
  const pool = new pg.Pool({connectionString: url.toString(), ...(ssl ? {ssl} : {}), max: 4, connectionTimeoutMillis: 10000, query_timeout: 15000});
  // An idle connection can disappear when a free database pauses. Active
  // reservations still fail closed; avoid crashing on an idle-pool error.
  pool.on('error', () => console.error('Budget database idle connection unavailable'));
  return pool;
}

export async function initializeBudgetDatabase(client, tables) {
  await client.query(`CREATE SCHEMA IF NOT EXISTS "${tables.schema}"`);
  if (tables.schema !== 'public') await client.query(`REVOKE ALL ON SCHEMA "${tables.schema}" FROM PUBLIC`);
  await client.query(`CREATE TABLE IF NOT EXISTS ${tables.charges} (day TEXT NOT NULL, model TEXT NOT NULL, amount BIGINT NOT NULL CHECK(amount>0));
    CREATE TABLE IF NOT EXISTS ${tables.controls} (key TEXT PRIMARY KEY, value BOOLEAN NOT NULL);
    CREATE TABLE IF NOT EXISTS ${tables.migrations} (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL);`);
  // No browser-facing policies. Only the owning backend database role accesses
  // these tables, even if someone later enables the Supabase Data API.
  for (const table of [tables.charges, tables.controls, tables.migrations]) {
    await client.query(`REVOKE ALL ON TABLE ${table} FROM PUBLIC`);
    await client.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
  }
}
