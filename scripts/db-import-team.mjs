// Copies custom roles and pending invitations from .data/team.json into the database:
//   npm run db:import-team
// Read-only on the JSON file (it stays as a backup). Roles/invites already in the database (same id)
// are skipped, so it's safe to run more than once. Role ids are kept, so team members stay linked.
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

let data;
try {
  data = JSON.parse(await readFile(path.join(process.cwd(), ".data", "team.json"), "utf8"));
} catch (err) {
  if (err.code === "ENOENT") {
    console.log("No .data/team.json — nothing to import.");
    process.exit(0);
  }
  throw err;
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const users = new Set((await client.query("SELECT id FROM users")).rows.map((r) => r.id));
  const userOrNull = (id) => (users.has(id) ? id : null);
  let roles = 0;
  for (const r of data.roles ?? []) {
    const { rowCount } = await client.query(
      `INSERT INTO team_roles (id, name, description, permissions, active, created_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      [r.id, r.name, r.description ?? "", r.permissions ?? [], r.active !== false, userOrNull(r.createdBy), r.createdAt ?? new Date().toISOString(), r.updatedAt ?? null]
    );
    roles += rowCount;
  }
  let invites = 0;
  for (const i of data.invites ?? []) {
    const { rowCount } = await client.query(
      `INSERT INTO team_invites (id, email, first_name, last_name, role_id, invited_by, token_hash, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
      [i.id, i.email, i.firstName ?? "", i.lastName ?? "", String(i.roleId), userOrNull(i.invitedBy), i.tokenHash, new Date(i.expiresAt), i.createdAt ?? new Date().toISOString()]
    );
    invites += rowCount;
  }
  await client.query("COMMIT");
  console.log(`Imported ${roles} custom role(s) and ${invites} invitation(s) (of ${data.roles?.length ?? 0} and ${data.invites?.length ?? 0} in the file).`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, nothing was changed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
