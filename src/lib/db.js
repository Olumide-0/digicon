// PostgreSQL connection (server only). Reads DATABASE_URL from the environment (.env.local in
// development). One shared pool per server process; kept on globalThis so `next dev` hot reloads
// don't open a new pool each time.
import { Pool } from "pg";

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. Add it to .env.local, e.g. postgresql://user:password@localhost:5432/digicon");
  return new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
}

function pool() {
  globalThis.__digiconPool ??= createPool();
  return globalThis.__digiconPool;
}

// query("SELECT … WHERE id = $1", [id]) -> rows
export async function query(text, params = []) {
  const { rows } = await pool().query(text, params);
  return rows;
}

// First row or null.
export async function queryOne(text, params = []) {
  return (await query(text, params))[0] ?? null;
}

// Runs fn(client) inside BEGIN/COMMIT; rolls back if it throws.
export async function transaction(fn) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Postgres error code for "duplicate value in a UNIQUE column".
export const UNIQUE_VIOLATION = "23505";
