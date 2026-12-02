// Copies accounts from .data/users.json into the users table:  npm run db:import-users
// Read-only on the JSON file (it stays as a backup). Accounts already in the database (same id
// or email) are skipped, so it's safe to run more than once. Password hashes are copied as they
// are, so everyone keeps their current password.
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const file = path.join(process.cwd(), ".data", "users.json");
let users;
try {
  users = JSON.parse(await readFile(file, "utf8"));
} catch (err) {
  if (err.code === "ENOENT") {
    console.log("No .data/users.json — nothing to import.");
    process.exit(0);
  }
  throw err;
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
let added = 0;
let skipped = 0;
try {
  await client.query("BEGIN");
  for (const u of users) {
    const { rowCount } = await client.query(
      `INSERT INTO users (id, first_name, last_name, phone, email, password_hash, address, customer_status,
         role, team_role_id, team_status, permissions, added_to_team_at, profile_completed_at, avatar,
         created_at, updated_at, last_login_at, password_changed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT DO NOTHING`,
      [
        u.id, u.firstName ?? "", u.lastName ?? "", u.phone ?? "", String(u.email).trim().toLowerCase(), u.passwordHash,
        u.address ?? null, u.customerStatus === "inactive" ? "inactive" : null,
        u.role === "admin" ? "admin" : null, u.role === "admin" ? (u.teamRoleId ?? null) : null,
        u.role === "admin" ? (u.teamStatus === "inactive" ? "inactive" : "active") : null,
        Array.isArray(u.permissions) ? u.permissions : null,
        u.addedToTeamAt ?? null, u.profileCompletedAt ?? null, u.avatar ?? null,
        u.createdAt ?? new Date().toISOString(), u.updatedAt ?? null, u.lastLoginAt ?? null, u.passwordChangedAt ?? null,
      ]
    );
    if (rowCount) added++;
    else skipped++;
  }
  await client.query("COMMIT");
  console.log(`Imported ${added} account(s); ${skipped} already in the database.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, nothing was changed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
