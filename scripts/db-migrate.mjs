// Creates/updates the database tables:  npm run db:migrate
// Runs every db/migrations/*.sql file that hasn't run yet, in name order, each inside a
// transaction, and records it in the schema_migrations table. Safe to run again and again.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run this through npm (npm run db:migrate) so .env.local is loaded.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let ran = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`✓ ${file}`);
      ran++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`✗ ${file}: ${err.message}`);
      process.exitCode = 1;
      break;
    }
  }
  if (!ran && !process.exitCode) console.log("Database is up to date.");
} finally {
  await client.end();
}
