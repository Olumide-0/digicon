// Copies "Contact us" messages from .data/messages.json into the database:  npm run db:import-messages
// Read-only on the JSON file (it stays as a backup). Messages already in the database (same id) are
// skipped, so it's safe to run more than once.
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

let messages;
try {
  messages = JSON.parse(await readFile(path.join(process.cwd(), ".data", "messages.json"), "utf8"));
} catch (err) {
  if (err.code === "ENOENT") {
    console.log("No .data/messages.json — nothing to import.");
    process.exit(0);
  }
  throw err;
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  let added = 0;
  for (const m of messages) {
    const { rowCount } = await client.query(
      "INSERT INTO contact_messages (id, name, email, message, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING",
      [m.id, m.name ?? "", m.email ?? "", m.message ?? "", m.createdAt ?? new Date().toISOString()]
    );
    added += rowCount;
  }
  await client.query("COMMIT");
  console.log(`Imported ${added} message(s); ${messages.length - added} already in the database.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, nothing was changed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
